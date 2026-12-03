using Laboratorio.Collaboration.Data;
using Microsoft.EntityFrameworkCore;

namespace Laboratorio.Collaboration.Services;

public sealed class RoomStorageCleanup(
    IDbContextFactory<RoomDbContext> factory,
    RoomDirectory directory,
    TimeProvider clock,
    IHostApplicationLifetime lifetime,
    ILogger<RoomStorageCleanup> logger)
{
    private readonly object _sync = new();
    private DateTimeOffset _next;
    private bool _running;

    internal void OnDatabaseActivity()
    {
        lock (_sync)
        {
            var now = clock.GetUtcNow();
            if (_running || now < _next || lifetime.ApplicationStopping.IsCancellationRequested) return;
            _running = true;
            _next = now.AddMinutes(15);
        }
        _ = SweepAsync(lifetime.ApplicationStopping);
    }

    private async Task SweepAsync(CancellationToken token)
    {
        try { await CleanBatchAsync(token); }
        catch (OperationCanceledException) when (token.IsCancellationRequested) { }
        catch (Exception error) { logger.LogWarning(error, "Não foi possível limpar salas temporárias."); }
        finally { lock (_sync) _running = false; }
    }

    internal async Task CleanBatchAsync(CancellationToken token)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        await using var context = await factory.CreateDbContextAsync(token);
        var rooms = await TemporaryRoomCleanup.EligibleRooms(context, now)
            .OrderBy(room => room.ExpiresAtUtc).ThenBy(room => room.RoomId)
            .Select(room => room.RoomId).Take(5).ToArrayAsync(token);
        foreach (var id in rooms)
        {
            using var use = directory.Existing(id);
            var room = use?.Room;
            if (room is not null && (!room.Load.IsCompleted || !room.Order.Wait(0))) continue;
            try
            {
                if (await TemporaryRoomCleanup.DeleteExpiredAsync(context, id, now, token) && room is not null)
                    await directory.RetireAsync(room, room.Persistence.TerminationReason ?? "expired");
            }
            finally { room?.Order.Release(); }
        }
        directory.EvictIdle();
    }
}
