using System.Text.Json;
using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Services;
using Microsoft.AspNetCore.SignalR;

namespace Laboratorio.Collaboration.Hubs;

public sealed partial class LaboratoryHub(RoomDirectory rooms, TemporaryRooms temporary,
    ChatService chat, CollaborationLimits limits) : Hub
{
    internal RoomContext Room { get; set; } = null!;
    private RoomStateStore store => Room.Store;
    private RoomPersistenceService persistence => Room.Persistence;

    public async Task<string[]> ApplyEnvironment(EnvironmentCommandDto command)
    {
        if (command?.Mode == "replace" && Room.Id != CollaborationProtocol.RoomId)
        {
            await temporary.RequireManagementAsync(Room.Id, command.ManagementCredential, Context.ConnectionAborted);
            command = command with { ManagementCredential = null };
        }
        try
        {
            var change = await persistence.ApplyEnvironmentAsync(Context.ConnectionId, command!);
            if (change is not null)
            {
                temporary.OnDatabaseActivity();
                try
                {
                    await Clients.Group(Room.Id).SendAsync("EnvironmentApplied", change);
                }
                catch
                {
                    persistence.ReconcileEnvironmentDelivery();
                    throw Failure("ambiguous", "Aguarde a reconciliação da aplicação do ambiente.");
                }
            }
            return change?.Entities.Select(entity => entity.Id).ToArray() ?? [];
        }
        catch (Exception error) when (error is RoomPersistenceException or InvalidOperationException)
        {
            var rejected = error is InvalidOperationException ||
                (error is RoomPersistenceException { RequiresReconciliation: false } && persistence.IsReady);
            throw Failure(error is InvalidOperationException domain ? RoomOperationFailure.Code(domain) :
                rejected ? "validation" : PersistenceCode((RoomPersistenceException)error),
                rejected ? $"Ambiente rejeitado. {error.Message}" : error.Message);
        }
    }
    public async Task<RoomSnapshotDto> JoinRoom(
        string displayName,
        int protocolVersion,
        IReadOnlyCollection<EntityDto>? initialEntities,
        IReadOnlyCollection<InitialCreationDto>? initialCreations)
    {
        CheckProtocol(protocolVersion);

        return await JoinAdmittedRoomAsync(CollaborationProtocol.RoomId, displayName, protocolVersion,
            initialEntities ?? [], initialCreations);
    }

    public Task<TemporaryRoomCreated> CreateTemporaryRoom(int protocolVersion, CreateTemporaryRoomRequest request)
    {
        CheckProtocol(protocolVersion);
        return temporary.CreateAsync(request, Context.ConnectionAborted);
    }

    public async Task<RoomSnapshotDto> JoinTemporaryRoom(int protocolVersion, JoinTemporaryRoomRequest request)
    {
        CheckProtocol(protocolVersion);
        var id = await temporary.ResolveAsync(request, Context.ConnectionAborted);
        return await JoinAdmittedRoomAsync(id, request.DisplayName, protocolVersion, []);
    }

    public async Task AuthorizeTemporaryRoomClosure(string managementCredential)
    {
        await temporary.RequireManagementAsync(Room.Id, managementCredential, Context.ConnectionAborted);
        var participant = store.MarkCreator(Context.ConnectionId);
        await Clients.Group(Room.Id).SendAsync("ParticipantUpdated", participant);
    }

    public async Task CloseTemporaryRoom(string roomId, string managementCredential)
    {
        if (roomId == CollaborationProtocol.RoomId)
            throw Failure("validation", "A sala pública é permanente.");
        using var use = rooms.ForConnection(Context.ConnectionId);
        if (use is not null && use.Room.Id != roomId)
            throw Failure("validation", "A conexão pertence a outra sala.");

        if (use is null)
        {
            if (await temporary.RequireManagementAsync(roomId, managementCredential, Context.ConnectionAborted, allowClosed: true))
                return;
            throw Failure("validation", "Entre na sala antes de encerrá-la.");
        }

        Room = use.Room;
        await Room.Order.WaitAsync(Context.ConnectionAborted);
        try
        {
            var closed = await temporary.RequireManagementAsync(roomId, managementCredential,
                Context.ConnectionAborted, allowClosed: true);
            if (!closed)
            {
                if (!rooms.IsAdmitted(Context.ConnectionId, Room))
                    throw Failure("validation", "A conexão não pertence mais à sala.");
                await persistence.CloseTemporaryAsync();
            }
            await rooms.RetireAsync(Room, "closed");
        }
        catch (RoomPersistenceException error)
        {
            throw Failure(PersistenceCode(error), error.Message);
        }
        catch (RoomUnavailableException error)
        {
            throw Failure(error.Reason, error.Message);
        }
        finally { Room.Order.Release(); }
    }

    private static void CheckProtocol(int protocolVersion)
    {
        if (protocolVersion != CollaborationProtocol.Version)
            throw Failure("protocol", "Versão de colaboração incompatível. Atualize a página para entrar na sala.");
    }

    // The public protocol always passes the permanent room ID.
    internal async Task<RoomSnapshotDto> JoinAdmittedRoomAsync(string roomId, string displayName,
        int protocolVersion, IReadOnlyCollection<EntityDto> initialEntities,
        IReadOnlyCollection<InitialCreationDto>? initialCreations = null)
    {
        using var use = rooms.Open(roomId);
        Room = use.Room;
        var cancellation = Context.ConnectionAborted;
        try
        {
            await Room.Load.WaitAsync(cancellation);
        }
        catch (RoomUnavailableException error)
        {
            throw Failure(error.Reason, error.Message);
        }
        catch (Exception error) when (error is not OperationCanceledException)
        {
            throw Failure("transient", "N?o foi poss?vel carregar a sala. Tente novamente.");
        }

        await Room.Order.WaitAsync(cancellation);
        try
        {
            cancellation.ThrowIfCancellationRequested();
            persistence.EnsureRoomAvailable();
            var added = rooms.Admit(Context.ConnectionId, Room);
            try
            {
                // Suspend the idle-chat deadline while a valid ingress is serialized with room lifecycle.
                chat.SetDeadline(Room.Id, persistence.AbsoluteChatDeadline);
                var snapshot = await persistence.JoinAsync(Context.ConnectionId, displayName, protocolVersion,
                    initialEntities, initialCreations);
                await Groups.AddToGroupAsync(Context.ConnectionId, Room.Id, cancellation);
                if (added)
                    await Clients.OthersInGroup(Room.Id).SendAsync("ParticipantJoined",
                        snapshot.Participants.Single(p => p.Id == Context.ConnectionId));
                chat.SetDeadline(Room.Id, persistence.ChatDeadline);
                limits.SetGlobalChat(Context.ConnectionId, limits.HasGlobalChat(Context.ConnectionId), true);
                return snapshot with
                {
                    Lighting = store.GetLighting(), Particles = store.GetParticles(),
                    TemporaryRoom = persistence.GetTemporaryInfo(), ParticipantCapacity = store.ParticipantCapacity
                };
            }
            catch
            {
                if (added)
                {
                    rooms.Forget(Context.ConnectionId, Room);
                    store.Leave(Context.ConnectionId);
                    await persistence.RecordDepartureAsync();
                    chat.SetDeadline(Room.Id, persistence.ChatDeadline);
                    await Groups.RemoveFromGroupAsync(Context.ConnectionId, Room.Id);
                }
                throw;
            }
        }
        catch (RoomPersistenceException exception)
        {
            throw Failure(PersistenceCode(exception), exception.Message);
        }
        catch (RoomUnavailableException error)
        {
            await rooms.RetireAsync(Room, error.Reason);
            throw Failure(error.Reason, error.Message);
        }
        catch (InvalidOperationException exception)
        {
            throw Failure(RoomOperationFailure.Code(exception), exception.Message);
        }
        finally { Room.Order.Release(); }
    }

    public async Task<RoomLightingDto> UpdateLighting(string? group, JsonElement? patch)
    {
        try
        {
            var (state, changed) = await persistence.UpdateLightingAsync(Context.ConnectionId, group, patch);
            if (changed)
            {
                temporary.OnDatabaseActivity();
                await Clients.Group(Room.Id).SendAsync("RoomLightingChanged", state);
            }
            return state;
        }
        catch (Exception error) when (error is RoomPersistenceException or InvalidOperationException)
        {
            throw Failure(error is RoomPersistenceException persistenceError
                ? PersistenceCode(persistenceError) : RoomOperationFailure.Code((InvalidOperationException)error), error.Message);
        }
    }

    public async Task<RoomParticlesDto> UpdateParticles(ParticleCommandDto command)
    {
        try
        {
            var (state, changed) = await persistence.UpdateParticlesAsync(Context.ConnectionId, command);
            if (changed)
            {
                temporary.OnDatabaseActivity();
                await Clients.Group(Room.Id).SendAsync("RoomParticlesChanged", state);
            }
            return state;
        }
        catch (Exception error) when (error is RoomPersistenceException or InvalidOperationException)
        {
            throw Failure(error is RoomPersistenceException persistenceError
                ? PersistenceCode(persistenceError) : RoomOperationFailure.Code((InvalidOperationException)error), error.Message);
        }
    }

    public async Task<LockResultDto> AcquireEditLock(string entityId)
    {
        var discardedPreview = false;
        var result = store.AcquireLock(Context.ConnectionId, entityId, _ => discardedPreview = true);
        if (result.Granted)
        {
            if (discardedPreview)
                await BroadcastConfirmedAsync(Clients.Group(Room.Id), store, entityId);
            var entityLock = store.GetLock(entityId)!;
            await Clients.Group(Room.Id).SendAsync("LockChanged", entityLock);
        }

        return result;
    }

    public async Task<bool> RenewEditLock(string entityId)
    {
        return store.RenewLock(Context.ConnectionId, entityId);
    }

    public async Task ReleaseEditLock(string entityId)
    {
        var discardedPreview = false;
        if (store.ReleaseLock(Context.ConnectionId, entityId, _ => discardedPreview = true))
        {
            if (discardedPreview)
                await BroadcastConfirmedAsync(Clients.OthersInGroup(Room.Id), store, entityId);
            await Clients.Group(Room.Id)
                .SendAsync("LockChanged", new EditLockDto(entityId, string.Empty, string.Empty));
        }
    }

    public async Task<EntityCreationResultDto> CreateEntity(EntityCreationDto command)
    {
        (bool created, EntityDto? stored) result;
        try
        {
            result = await persistence.CreateEntityAsync(Context.ConnectionId, command);
        }
        catch (RoomPersistenceException exception)
        {
            throw Failure(PersistenceCode(exception), exception.Message);
        }
        catch (InvalidOperationException exception)
        {
            var message = ModelCatalog.Find(command?.Entity?.Type) is not null
                ? $"Modelo rejeitado. {exception.Message}" : exception.Message;
            throw Failure(RoomOperationFailure.Code(exception), message);
        }

        if (result.stored is not null)
        {
            var receivers = result.created ? Clients.Group(Room.Id) : Clients.Caller;
            await receivers.SendAsync("EntityUpserted", result.stored);
        }
        if (result.created) temporary.OnDatabaseActivity();
        return new EntityCreationResultDto(result.created ? "created" :
            result.stored is null ? "alreadyDeleted" : "alreadyCreated");
    }

    public async Task UpdateEntity(EntityEditDto edit)
    {
        if (edit?.Before is null || edit.After is null)
            throw Failure("validation", "Edição rejeitada. Informe a base e a intenção de edição.");
        EntityDto stored;
        try
        {
            stored = await persistence.UpdateEntityAsync(Context.ConnectionId, edit.After, edit.Final, edit.Before);
        }
        catch (InvalidOperationException exception)
        {
            throw Failure(RoomOperationFailure.Code(exception), $"Edição rejeitada. {exception.Message}");
        }
        catch (RoomPersistenceException exception)
        {
            var authoritative = exception.RequiresReconciliation
                ? null
                : store.GetEntity(edit.After.Id);
            if (authoritative is not null)
            {
                await Clients.Group(Room.Id)
                    .SendAsync("EntityUpserted", authoritative);
            }

            var code = exception.RequiresReconciliation || !persistence.IsReady
                ? PersistenceCode(exception) : "validation";
            throw Failure(code, code == "validation"
                ? $"Edição rejeitada. {exception.Message}" : $"Edição pendente. {exception.Message}");
        }

        if (edit.Final)
            await Clients.Group(Room.Id).SendAsync("EntityUpserted", stored);
        else
            await Clients.OthersInGroup(Room.Id).SendAsync("EntityPreviewed", stored);
    }

    public async Task DeleteEntity(string entityId)
    {
        bool deleted;
        try
        {
            deleted = await persistence.DeleteEntityAsync(Context.ConnectionId, entityId);
        }
        catch (RoomPersistenceException exception)
        {
            var authoritative = exception.RequiresReconciliation ? null : store.GetEntity(entityId);
            if (authoritative is not null)
            {
                await Clients.Group(Room.Id)
                    .SendAsync("EntityUpserted", authoritative);
            }

            throw Failure(PersistenceCode(exception), exception.Message);
        }
        catch (InvalidOperationException exception)
        {
            throw Failure(RoomOperationFailure.Code(exception), exception.Message);
        }

        if (!deleted) throw Failure("validation", "O objeto não existe mais na sala.");

        temporary.OnDatabaseActivity();
        await Clients.Group(Room.Id).SendAsync("EntityDeleted", entityId);
        await Clients.Group(Room.Id)
            .SendAsync("LockChanged", new EditLockDto(entityId, string.Empty, string.Empty));
    }

    private static string PersistenceCode(RoomPersistenceException error) =>
        error.RequiresReconciliation ? "ambiguous" : "transient";

    private static HubException Failure(string code, string message) => new($"[ROOM:{code}] {message}");

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        chat.Disconnect(Context.ConnectionId);
        using var use = rooms.ForConnection(Context.ConnectionId);
        if (use is not null)
        {
            Room = use.Room;
            await Room.Order.WaitAsync();
            try
            {
                rooms.Forget(Context.ConnectionId, Room);
                await NotifyDepartureAsync();
            }
            finally { Room.Order.Release(); }
        }
        await base.OnDisconnectedAsync(exception);
    }

    private async Task NotifyDepartureAsync()
    {
        var discardedPreviews = new HashSet<string>(StringComparer.Ordinal);
        var departure = store.Leave(Context.ConnectionId, id => { discardedPreviews.Add(id); });
        var participant = departure.Participant;
        if (participant is not null)
        {
            await persistence.RecordDepartureAsync();
            chat.SetDeadline(Room.Id, persistence.ChatDeadline);
            await Clients.OthersInGroup(Room.Id)
                .SendAsync("ParticipantLeft", participant.Id);
        }
        foreach (var releasedLock in departure.ReleasedLocks)
        {
            if (discardedPreviews.Contains(releasedLock.EntityId))
                await BroadcastConfirmedAsync(
                    Clients.OthersInGroup(Room.Id), store, releasedLock.EntityId);
            await Clients.OthersInGroup(Room.Id)
                .SendAsync("LockChanged", new EditLockDto(
                    releasedLock.EntityId,
                    string.Empty,
                    string.Empty));
        }

    }

    internal static Task BroadcastConfirmedAsync(
        IClientProxy clients, RoomStateStore store, string entityId, CancellationToken cancellationToken = default)
    {
        var entity = store.GetEntity(entityId);
        return entity is null
            ? Task.CompletedTask
            : clients.SendAsync("EntityUpserted", entity, cancellationToken);
    }
}
