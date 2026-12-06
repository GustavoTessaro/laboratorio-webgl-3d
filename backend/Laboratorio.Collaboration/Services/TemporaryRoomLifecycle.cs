using Laboratorio.Collaboration.Data;
using Microsoft.EntityFrameworkCore;

namespace Laboratorio.Collaboration.Services;

public sealed partial class RoomPersistenceService
{
    private volatile bool _vacancyPending;
    internal DateTimeOffset? AbsoluteChatDeadline =>
        _expiresAtUtc is { } deadline ? new DateTimeOffset(deadline, TimeSpan.Zero) : null;
    internal DateTimeOffset? ChatDeadline
    {
        get
        {
            var absolute = _expiresAtUtc;
            var idle = store.HasParticipants ? null : _emptySinceUtc?.AddHours(2);
            var deadline = idle is not null && (absolute is null || idle < absolute) ? idle : absolute;
            return deadline is { } value ? new DateTimeOffset(value, TimeSpan.Zero) : null;
        }
    }
    internal string? TerminationReason
    {
        get
        {
            if (IsPublic) return null;
            var now = _clock.GetUtcNow().UtcDateTime;
            return _terminalReason ?? (_expiresAtUtc <= now ||
                (!store.HasParticipants && _emptySinceUtc <= now.AddHours(-2)) ? "expired" : null);
        }
    }

    internal void Seal(string reason)
    {
        if (!IsPublic) _terminalReason ??= reason;
    }

    private async Task PersistOccupiedAsync(string connectionId)
    {
        try
        {
            var now = _clock.GetUtcNow().UtcDateTime;
            await using var context = await contextFactory.CreateDbContextAsync(_stoppingToken);
            if (await context.Rooms.Where(room => room.RoomId == RoomId && room.Kind == RoomKind.Temporary &&
                room.ClosedAtUtc == null && room.ExpiresAtUtc > now &&
                (room.EmptySinceUtc == null || room.EmptySinceUtc > now.AddHours(-2)))
                .ExecuteUpdateAsync(update => update.SetProperty(room => room.EmptySinceUtc, (DateTime?)null), _stoppingToken) == 0)
                throw new RoomUnavailableException();
            _emptySinceUtc = null;
            _vacancyPending = false;
            EnsureRoomAvailable();
        }
        catch (RoomUnavailableException)
        {
            store.Leave(connectionId);
            throw;
        }
        catch (Exception error)
        {
            store.Leave(connectionId);
            throw CreatePersistenceException("Não foi possível confirmar o ingresso. Tente novamente.", error);
        }
    }

    internal async Task RecordDepartureAsync()
    {
        if (IsPublic || store.HasParticipants || TerminationReason is not null) return;
        var now = _clock.GetUtcNow().UtcDateTime;
        _emptySinceUtc = now;
        _vacancyPending = true;
        try
        {
            // Disconnect also runs during graceful host shutdown.
            using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            await using var context = await contextFactory.CreateDbContextAsync(deadline.Token);
            await context.Rooms.Where(room => room.RoomId == RoomId && room.Kind == RoomKind.Temporary && room.ClosedAtUtc == null)
                .ExecuteUpdateAsync(update => update.SetProperty(room => room.EmptySinceUtc, (DateTime?)now), deadline.Token);
            _vacancyPending = false;
        }
        catch (Exception error)
        {
            // The conservative recovery rule covers an unrecorded vacancy after restart.
            logger.LogWarning(error, "Não foi possível persistir o início da inatividade.");
        }
    }

    internal async Task CloseTemporaryAsync()
    {
        if (IsPublic) throw new InvalidOperationException("A sala pública é permanente.");
        if (_terminalReason == "closed") return;
        EnsureReady();
        var now = _clock.GetUtcNow().UtcDateTime;
        try
        {
            await using var context = await contextFactory.CreateDbContextAsync(_stoppingToken);
            if (await context.Rooms.Where(room => room.RoomId == RoomId && room.Kind == RoomKind.Temporary &&
                room.ClosedAtUtc == null && room.ExpiresAtUtc > now)
                .ExecuteUpdateAsync(update => update.SetProperty(room => room.ClosedAtUtc, (DateTime?)now), _stoppingToken) == 0)
                throw new RoomUnavailableException();
            Seal("closed");
        }
        catch (Exception error) when (error is not RoomUnavailableException)
        {
            MarkStateUncertain();
            throw CreatePersistenceException("A confirmação do encerramento está pendente.", error, requiresReconciliation: true);
        }
    }
}
