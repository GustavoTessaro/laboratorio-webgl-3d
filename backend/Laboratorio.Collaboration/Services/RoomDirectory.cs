using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Data;
using Laboratorio.Collaboration.Hubs;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Laboratorio.Collaboration.Services;

public sealed class RoomDirectory(
    RoomPersistenceProvider provider,
    IDbContextFactory<RoomDbContext> factory,
    ILogger<RoomPersistenceService> logger,
    IHubContext<LaboratoryHub> hub,
    TimeProvider clock,
    CollaborationCapacity capacity,
    IHostApplicationLifetime lifetime,
    TemporaryRoomOptions temporary, ChatService chat, CollaborationLimits limits) : IDisposable
{
    private readonly object _sync = new();
    private readonly Dictionary<string, RoomContext> _rooms = new(StringComparer.Ordinal);
    private readonly Dictionary<string, RoomContext> _admitted = new(StringComparer.Ordinal);
    private static readonly TimeSpan IdleTimeout = TimeSpan.FromMinutes(5);

    internal bool IsAdmitted(string connectionId)
    {
        lock (_sync) return _admitted.ContainsKey(connectionId);
    }

    internal bool IsAdmitted(string connectionId, RoomContext room)
    {
        lock (_sync) return _admitted.GetValueOrDefault(connectionId) == room;
    }

    internal ChatHistory SubscribeGlobal(string id, HubCallerContext caller, string name, ChatCursor? cursor)
    {
        lock (_sync)
        {
            var inScene = _admitted.ContainsKey(id);
            var alreadySubscribed = limits.HasGlobalChat(id);
            if (!limits.SetGlobalChat(id, true, inScene))
                throw ChatService.Failure("capacity", "O chat global atingiu o limite de conexões. Tente novamente.");
            try { return chat.Join(null, null, caller, name, cursor); }
            catch
            {
                if (!alreadySubscribed) limits.SetGlobalChat(id, false, inScene);
                throw;
            }
        }
    }

    internal void UnsubscribeGlobal(string id, Guid subscriptionId)
    {
        lock (_sync)
        {
            chat.Leave(null, id, ChatScope.Global, subscriptionId);
            limits.SetGlobalChat(id, false, _admitted.ContainsKey(id));
        }
    }

    internal RoomUse Open(string roomId)
    {
        if (!provider.IsReady)
            throw new HubException("[ROOM:transient] A persistência ainda está indisponível.");
        lock (_sync)
        {
            if (!_rooms.TryGetValue(roomId, out var room))
            {
                if (roomId != CollaborationProtocol.RoomId &&
                    _rooms.Values.Count(current => current.Id != CollaborationProtocol.RoomId) >= temporary.Rooms * 2)
                    throw new HubException("[ROOM:capacity] Aguarde a liberação de salas temporárias em memória.");
                var participants = roomId == CollaborationProtocol.RoomId
                    ? capacity.Participants : temporary.ParticipantsPerRoom;
                var store = new RoomStateStore(clock, participants, roomId);
                var order = new SemaphoreSlim(1);
                var persistence = new RoomPersistenceService(factory, store, logger, hubContext: hub,
                    providerAlreadyReady: true, clock: clock, invocationOrder: order);
                room = new RoomContext(store, persistence, order);
                _rooms.Add(roomId, room);
                // Run outside the directory lock, even when database tasks complete synchronously.
                room.Load = Task.Run(async () =>
                {
                    await persistence.StartAsync(lifetime.ApplicationStopping);
                    if (persistence.ExecuteTask is { } load) await load;
                });
            }
            return Pin(room);
        }
    }

    internal RoomUse? ForConnection(string connectionId)
    {
        lock (_sync)
            return _admitted.TryGetValue(connectionId, out var room) ? Pin(room) : null;
    }

    internal bool Admit(string connectionId, RoomContext room)
    {
        lock (_sync)
        {
            if (_admitted.TryGetValue(connectionId, out var existing))
            {
                if (existing != room)
                    throw new HubException("[ROOM:validation] A conexão já pertence a outra sala.");
                return false;
            }
            if (_admitted.Count >= capacity.Participants)
                throw new HubException("[ROOM:capacity] A colaboração atingiu o limite de participantes.");
            var reserve = Math.Clamp(capacity.PublicParticipantReserve, 0, capacity.Participants - 1);
            if (room.Id != CollaborationProtocol.RoomId &&
                _admitted.Values.Count(current => current.Id != CollaborationProtocol.RoomId) >= capacity.Participants - reserve)
                throw new HubException("[ROOM:capacity] As vagas para salas temporárias estão ocupadas.");
            _admitted.Add(connectionId, room);
            return true;
        }
    }

    internal void Forget(string connectionId, RoomContext room)
    {
        lock (_sync)
        {
            if (_admitted.GetValueOrDefault(connectionId) == room)
                _admitted.Remove(connectionId);
        }
    }

    internal void LeaveScene(string connectionId, RoomContext room)
    {
        lock (_sync)
        {
            if (_admitted.GetValueOrDefault(connectionId) != room) return;
            _admitted.Remove(connectionId);
            if (!limits.LeaveScene(connectionId))
                chat.Revoke(null, connectionId, "capacity");
        }
    }

    // The caller owns the room order gate.
    internal async Task RetireAsync(RoomContext room, string reason)
    {
        if (room.Id == CollaborationProtocol.RoomId || room.Retired) return;
        room.Retired = true;
        room.Persistence.Seal(reason);
        chat.Retire(room.Id, reason);
        string[] connections;
        lock (_sync)
            connections = _admitted.Where(entry => entry.Value == room).Select(entry => entry.Key).ToArray();
        try
        {
            await hub.Clients.Group(room.Id).SendAsync("TemporaryRoomEnded", new { roomId = room.Id, reason });
        }
        catch (Exception error)
        {
            logger.LogWarning(error, "Falha ao entregar o aviso de encerramento de uma sala.");
        }
        foreach (var connection in connections)
        {
            try { await hub.Groups.RemoveFromGroupAsync(connection, room.Id); }
            catch (Exception error) { logger.LogWarning(error, "Falha ao remover uma inscrição encerrada."); }
            LeaveScene(connection, room);
            room.Store.Leave(connection);
        }
    }

    internal string[] RoomIds()
    {
        lock (_sync) return _rooms.Keys.ToArray();
    }

    internal RoomUse? Existing(string id)
    {
        lock (_sync) return _rooms.TryGetValue(id, out var room) ? Pin(room, touch: false) : null;
    }

    internal void EvictIdle()
    {
        var threshold = clock.GetUtcNow() - IdleTimeout;
        RoomContext[] removed;
        lock (_sync)
        {
            removed = _rooms.Values.Where(room => room.Users == 0 && room.Load.IsCompleted &&
                !_admitted.ContainsValue(room) &&
                !room.Store.HasParticipants && room.Persistence.CanEvict &&
                (room.Retired || !room.Load.IsCompletedSuccessfully || room.LastUse <= threshold)).ToArray();
            foreach (var room in removed) _rooms.Remove(room.Id);
        }
        foreach (var room in removed) room.Persistence.Dispose();
    }

    private RoomUse Pin(RoomContext room, bool touch = true)
    {
        room.Users++;
        return new RoomUse(room, () =>
        {
            lock (_sync)
            {
                room.Users--;
                if (touch) room.LastUse = clock.GetUtcNow();
            }
        });
    }

    public void Dispose()
    {
        RoomContext[] rooms;
        lock (_sync)
        {
            rooms = _rooms.Values.ToArray();
            _rooms.Clear();
            _admitted.Clear();
        }
        foreach (var room in rooms) room.Persistence.Dispose();
    }
}

internal sealed class RoomContext(RoomStateStore store, RoomPersistenceService persistence, SemaphoreSlim order)
{
    internal string Id => store.RoomId;
    internal RoomStateStore Store => store;
    internal RoomPersistenceService Persistence => persistence;
    internal SemaphoreSlim Order => order;
    internal Task Load { get; set; } = Task.CompletedTask;
    internal int Users { get; set; }
    internal DateTimeOffset LastUse { get; set; }
    internal bool Retired { get; set; }
}

internal sealed class RoomUse(RoomContext room, Action release) : IDisposable
{
    private Action? _release = release;
    internal RoomContext Room { get; } = room;
    public void Dispose() => Interlocked.Exchange(ref _release, null)?.Invoke();
}

internal sealed class RoomUnavailableException(string reason = "expired")
    : InvalidOperationException(reason == "closed" ? "A sala temporária foi encerrada." : "A sala não existe ou expirou.")
{
    internal string Reason { get; } = reason;
}
