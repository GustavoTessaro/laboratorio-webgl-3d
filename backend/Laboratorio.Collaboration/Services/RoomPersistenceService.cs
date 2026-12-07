using System.Text.Json;
using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Data;
using Laboratorio.Collaboration.Hubs;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Laboratorio.Collaboration.Services;

public sealed partial class RoomPersistenceService(
    IDbContextFactory<RoomDbContext> contextFactory,
    RoomStateStore store,
    ILogger<RoomPersistenceService> logger,
    bool applyMigrationsOnStartup = true,
    TimeSpan? recoveryInterval = null,
    IHubContext<LaboratoryHub>? hubContext = null,
    bool providerAlreadyReady = false,
    TimeProvider? clock = null,
    SemaphoreSlim? invocationOrder = null) : BackgroundService
{
    private readonly TimeSpan _recoveryInterval = recoveryInterval ?? TimeSpan.FromSeconds(10);
    private readonly SemaphoreSlim _writeLock = new(1, 1);
    private readonly Dictionary<string, EntityDto> _persistedEntities = new(StringComparer.Ordinal);
    private readonly Dictionary<string, EntityDto> _pendingUpserts = new(StringComparer.Ordinal);
    private readonly HashSet<string> _pendingDeletes = new(StringComparer.Ordinal);
    private readonly HashSet<string> _pendingLockReleases = new(StringComparer.Ordinal);
    private readonly HashSet<string> _pendingEntityReconciliations = new(StringComparer.Ordinal);
    private readonly object _reconciliationSync = new();
    private CancellationToken _stoppingToken;
    private Task? _reconciliationTask;
    private volatile bool _isReady;

    public bool IsReady => _isReady;
    private string RoomId => store.RoomId;
    private bool IsPublic => RoomId == CollaborationProtocol.RoomId;
    private readonly TimeProvider _clock = clock ?? TimeProvider.System;
    private DateTime? _expiresAtUtc;
    private DateTime? _emptySinceUtc;
    private string? _roomName;
    private volatile string? _terminalReason;
    internal bool CanEvict
    {
        get
        {
            lock (_reconciliationSync)
                return (!_vacancyPending || _expiresAtUtc <= _clock.GetUtcNow().UtcDateTime) &&
                    (_reconciliationTask is null || _reconciliationTask.IsCompleted);
        }
    }

    internal void EnsureRoomAvailable()
    {
        if (TerminationReason is { } reason) throw new RoomUnavailableException(reason);
    }

    internal TemporaryRoomInfoDto? GetTemporaryInfo() =>
        _expiresAtUtc is { } expires && !IsPublic
            ? new(_roomName!, DateTime.SpecifyKind(expires, DateTimeKind.Utc), _clock.GetUtcNow().UtcDateTime)
            : null;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _stoppingToken = stoppingToken;
        var outageReported = false;
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await InitializeFromDatabaseAsync(stoppingToken);
                if (outageReported)
                {
                    logger.LogInformation("A conexão com o banco foi restabelecida e a sala foi carregada.");
                }
                return;
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception exception) when (IsTransientDatabaseFailure(exception))
            {
                if (!outageReported)
                {
                    logger.LogWarning(
                        exception,
                        "O banco está temporariamente indisponível. A sala permanecerá fechada até a recuperação; novas tentativas ocorrerão a cada {RetryIntervalSeconds} segundos.",
                        _recoveryInterval.TotalSeconds);
                    outageReported = true;
                }

                await Task.Delay(_recoveryInterval, stoppingToken);
            }
            catch (Exception exception)
            {
                logger.LogCritical(
                    exception,
                    "Não foi possível inicializar a persistência da sala. Verifique a configuração, as credenciais e o esquema do banco.");
                throw;
            }
        }
    }

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        await base.StopAsync(cancellationToken);
        Task? reconciliationTask;
        lock (_reconciliationSync)
        {
            reconciliationTask = _reconciliationTask;
        }

        if (reconciliationTask is not null)
        {
            await reconciliationTask.WaitAsync(cancellationToken);
        }
    }

    private async Task InitializeFromDatabaseAsync(CancellationToken cancellationToken)
    {
        await _writeLock.WaitAsync(cancellationToken);
        try
        {
            await using var context = await contextFactory.CreateDbContextAsync(cancellationToken);
            if (!providerAlreadyReady)
                await RoomPersistenceProvider.VerifySchemaAsync(context, applyMigrationsOnStartup, cancellationToken);
            ApplyPersistedState(await ReadPersistedRoomAsync(context, cancellationToken, recoverVacancy: true));
            _isReady = true;
        }
        finally
        {
            _writeLock.Release();
        }
    }

    private async Task ReconcileFromDatabaseAsync(CancellationToken cancellationToken)
    {
        IReadOnlyCollection<EntityDto> previousEntities;
        IReadOnlyCollection<EditLockDto> previousLocks;
        RoomSnapshotDto persistedSnapshot;

        await _writeLock.WaitAsync(cancellationToken);
        try
        {
            var before = store.GetSnapshot();
            previousEntities = before.Entities;
            previousLocks = before.Locks;
            ApplyPersistedState(await ReadPersistedRoomAsync(cancellationToken));
            persistedSnapshot = store.GetSnapshot();
            TrackReconciliationChanges(previousEntities, previousLocks, persistedSnapshot);
            foreach (var entityId in _pendingEntityReconciliations)
            {
                var currentEntity = persistedSnapshot.Entities
                    .SingleOrDefault(entity => entity.Id == entityId);
                if (currentEntity is null)
                {
                    _pendingUpserts.Remove(entityId);
                    _pendingDeletes.Add(entityId);
                }
                else
                {
                    _pendingDeletes.Remove(entityId);
                    _pendingUpserts[entityId] = currentEntity;
                }
            }
        }
        finally
        {
            _writeLock.Release();
        }

        await BroadcastReconciledStateAsync(cancellationToken);
        await _writeLock.WaitAsync(cancellationToken);
        try
        {
            _pendingUpserts.Clear();
            _pendingDeletes.Clear();
            _pendingLockReleases.Clear();
            _pendingEntityReconciliations.Clear();
            _reconcileEnvironment = false;
            _isReady = true;
        }
        finally
        {
            _writeLock.Release();
        }
    }
    private void TrackReconciliationChanges(
        IReadOnlyCollection<EntityDto> previousEntities,
        IReadOnlyCollection<EditLockDto> previousLocks,
        RoomSnapshotDto persistedSnapshot)
    {
        var currentEntities = persistedSnapshot.Entities.ToDictionary(entity => entity.Id, StringComparer.Ordinal);
        var previousById = previousEntities.ToDictionary(entity => entity.Id, StringComparer.Ordinal);
        foreach (var entity in previousEntities)
        {
            if (!currentEntities.ContainsKey(entity.Id))
            {
                _pendingUpserts.Remove(entity.Id);
                _pendingDeletes.Add(entity.Id);
            }
        }

        foreach (var entity in persistedSnapshot.Entities)
        {
            if (!previousById.TryGetValue(entity.Id, out var previous) || previous != entity ||
                _pendingDeletes.Contains(entity.Id))
            {
                _pendingDeletes.Remove(entity.Id);
                _pendingUpserts[entity.Id] = entity;
            }
        }

        foreach (var editLock in previousLocks)
        {
            if (!currentEntities.ContainsKey(editLock.EntityId))
            {
                store.ReleaseLock(editLock.ParticipantId, editLock.EntityId);
                _pendingLockReleases.Add(editLock.EntityId);
            }
        }
    }

    private async Task BroadcastReconciledStateAsync(CancellationToken cancellationToken)
    {
        if (hubContext is null)
        {
            return;
        }

        if (_reconcileEnvironment)
        {
            await hubContext.Clients.Group(RoomId)
                .SendAsync("EnvironmentReconciled", store.GetSnapshot() with
                {
                    TemporaryRoom = GetTemporaryInfo(), ParticipantCapacity = store.ParticipantCapacity
                }, cancellationToken);
            return;
        }

        await hubContext.Clients.Group(RoomId)
            .SendAsync("RoomLightingChanged", store.GetLighting(), cancellationToken);
        await hubContext.Clients.Group(RoomId)
            .SendAsync("RoomParticlesChanged", store.GetParticles(), cancellationToken);

        foreach (var entityId in _pendingDeletes)
        {
            await hubContext.Clients.Group(RoomId)
                .SendAsync("EntityDeleted", entityId, cancellationToken);
        }

        foreach (var entity in _pendingUpserts.Values)
        {
            await hubContext.Clients.Group(RoomId)
                .SendAsync("EntityUpserted", entity, cancellationToken);
        }

        foreach (var entityId in _pendingLockReleases)
        {
            await hubContext.Clients.Group(RoomId)
                .SendAsync("LockChanged", new EditLockDto(entityId, string.Empty, string.Empty), cancellationToken);
        }
    }

    private async Task ResolveEntityWriteAsync(
        string entityId,
        EntityDto? expectedEntity,
        Exception writeException,
        string errorMessage)
    {
        PersistedRoomState persistedState;
        try
        {
            persistedState = await ReadPersistedRoomAsync(_stoppingToken);
        }
        catch (Exception verificationException)
        {
            MarkStateUncertain(entityId);
            throw CreatePersistenceException(
                "Não foi possível confirmar o resultado da gravação. A sala será reconciliada antes de aceitar novas alterações.",
                new AggregateException(writeException, verificationException),
                requiresReconciliation: true);
        }

        var storedEntity = persistedState.Entities.SingleOrDefault(entity => entity.Id == entityId);
        if (persistedState.RoomExists &&
            ((expectedEntity is null && storedEntity is null) ||
             (expectedEntity is not null && expectedEntity == storedEntity)))
        {
            ReplacePersistedEntities(persistedState.Entities);
            return;
        }

        ApplyPersistedState(persistedState);
        throw CreatePersistenceException(errorMessage, writeException);
    }

    private async Task ResolveInitialRoomWriteAsync(
        IReadOnlyCollection<EntityDto> expectedEntities,
        IReadOnlyCollection<EntityCreationReceipt> receipts,
        Exception writeException,
        string errorMessage)
    {
        PersistedRoomState persistedState;
        bool receiptsConfirmed;
        try
        {
            await using var verification = await contextFactory.CreateDbContextAsync(_stoppingToken);
            persistedState = await ReadPersistedRoomAsync(verification, _stoppingToken);
            receiptsConfirmed = await VerifyInitialCreationReceiptsAsync(verification, receipts);
        }
        catch (Exception verificationException)
        {
            MarkStateUncertain();
            throw CreatePersistenceException(
                "Não foi possível confirmar a criação inicial da sala. A sala será reconciliada antes de aceitar novas alterações.",
                new AggregateException(writeException, verificationException),
                requiresReconciliation: true);
        }

        if (receiptsConfirmed && persistedState.RoomExists &&
            persistedState.Entities.Length == expectedEntities.Count &&
            expectedEntities.All(expected => persistedState.Entities.Contains(expected)))
        {
            ReplacePersistedEntities(persistedState.Entities);
            return;
        }

        ApplyPersistedState(persistedState);
        throw CreatePersistenceException(errorMessage, writeException);
    }

    private async Task<PersistedRoomState> ReadPersistedRoomAsync(CancellationToken cancellationToken)
    {
        await using var context = await contextFactory.CreateDbContextAsync(cancellationToken);
        return await ReadPersistedRoomAsync(context, cancellationToken);
    }

    private async Task<PersistedRoomState> ReadPersistedRoomAsync(
        RoomDbContext context, CancellationToken cancellationToken, bool recoverVacancy = false)
    {
        var room = await context.Rooms
            .AsNoTracking()
            .SingleOrDefaultAsync(room => room.RoomId == RoomId, cancellationToken);
        if (!IsPublic)
        {
            var now = _clock.GetUtcNow().UtcDateTime;
            if (room?.ClosedAtUtc is not null) throw new RoomUnavailableException("closed");
            if (room?.Kind != RoomKind.Temporary || room.ExpiresAtUtc is null || room.ExpiresAtUtc <= now ||
                (!store.HasParticipants && room.EmptySinceUtc <= now.AddHours(-2)))
                throw new RoomUnavailableException();
            if (recoverVacancy && room.EmptySinceUtc is null)
            {
                await context.Rooms.Where(item => item.RoomId == RoomId && item.EmptySinceUtc == null)
                    .ExecuteUpdateAsync(update => update.SetProperty(item => item.EmptySinceUtc, (DateTime?)now), cancellationToken);
                room.EmptySinceUtc = now;
            }
        }
        var records = room is not null
            ? await context.RoomEntities
                .AsNoTracking()
                .Where(entity => entity.RoomId == RoomId)
                .ToListAsync(cancellationToken)
            : [];
        return new PersistedRoomState(room is not null, records.Select(ToDto).ToArray(),
            LightingSettings.FromStorage(room?.LightingJson), ParticleSettings.FromStorage(room?.ParticlesJson),
            room?.ExpiresAtUtc, room?.EmptySinceUtc, room?.Name);
    }

    private void ApplyPersistedState(PersistedRoomState persistedState)
    {
        store.InitializeFromPersistence(
            persistedState.Entities, persistedState.RoomExists, persistedState.Lighting, persistedState.Particles);
        ReplacePersistedEntities(persistedState.Entities);
        _expiresAtUtc = persistedState.ExpiresAtUtc;
        _emptySinceUtc = persistedState.EmptySinceUtc;
        _roomName = persistedState.Name;
    }

    private void MarkStateUncertain(string? entityId = null)
    {
        lock (_reconciliationSync)
        {
            _isReady = false;
            if (entityId is not null)
            {
                _pendingEntityReconciliations.Add(entityId);
            }

            if (_reconciliationTask is null || _reconciliationTask.IsCompleted)
            {
                _reconciliationTask = ReconcileUntilReadyAsync(_stoppingToken);
            }
        }
    }

    private async Task ReconcileUntilReadyAsync(CancellationToken cancellationToken)
    {
        var failureReported = false;
        while (!cancellationToken.IsCancellationRequested && !_isReady)
        {
            try
            {
                if (invocationOrder is not null) await invocationOrder.WaitAsync(cancellationToken);
                try
                {
                    EnsureRoomAvailable();
                    await ReconcileFromDatabaseAsync(cancellationToken);
                }
                finally { invocationOrder?.Release(); }
                logger.LogInformation(
                    "A sala foi reconciliada com o banco e as alterações autoritativas foram propagadas.");
                lock (_reconciliationSync)
                {
                    if (_isReady)
                    {
                        _reconciliationTask = null;
                        return;
                    }
                }
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                return;
            }
            catch (RoomUnavailableException error)
            {
                Seal(error.Reason);
                return;
            }
            catch (Exception exception)
            {
                if (!failureReported)
                {
                    if (IsTransientDatabaseFailure(exception))
                    {
                        logger.LogWarning(
                            exception,
                            "A verificação do banco continua temporariamente indisponível. A sala permanecerá bloqueada enquanto a reconciliação é repetida.");
                    }
                    else
                    {
                        logger.LogCritical(
                            exception,
                            "Não foi possível reconciliar a sala após um resultado de gravação incerto. A sala permanecerá indisponível até a recuperação.");
                    }
                    failureReported = true;
                }

                try
                {
                    await Task.Delay(_recoveryInterval, cancellationToken);
                }
                catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
                {
                    return;
                }
            }
        }

    }

    private sealed record PersistedRoomState(
        bool RoomExists, EntityDto[] Entities, RoomLightingDto Lighting, RoomParticlesDto Particles,
        DateTime? ExpiresAtUtc, DateTime? EmptySinceUtc, string? Name);

    internal static bool IsTransientDatabaseFailure(Exception exception)
    {
        var pending = new Stack<Exception>();
        pending.Push(exception);
        while (pending.TryPop(out var current))
        {
            if (current is SqlException { IsTransient: true } or TimeoutException)
            {
                return true;
            }

            if (current is AggregateException aggregate)
            {
                foreach (var innerException in aggregate.InnerExceptions)
                {
                    pending.Push(innerException);
                }
            }
            else if (current.InnerException is not null)
            {
                pending.Push(current.InnerException);
            }
        }

        return false;
    }

    public async Task<RoomSnapshotDto> JoinAsync(
        string connectionId,
        string displayName,
        int protocolVersion,
        IReadOnlyCollection<EntityDto> initialEntities,
        IReadOnlyCollection<InitialCreationDto>? initialCreations = null)
    {
        // Initialization holds the write lock while restoring the database.
        // Report unavailability promptly and still revalidate after acquiring the lock.
        EnsureReady();
        await _writeLock.WaitAsync();
        try
        {
            EnsureReady();
            var firstJoin = !store.IsInitialized;
            if (firstJoin && !IsPublic) throw new RoomUnavailableException();
            var receipts = firstJoin ? PrepareInitialCreationReceipts(initialEntities, initialCreations ?? []) : [];
            var wasEmpty = !store.HasParticipants;
            var snapshot = store.Join(connectionId, displayName, protocolVersion, initialEntities);
            if (!IsPublic && wasEmpty)
                await PersistOccupiedAsync(connectionId);
            if (!firstJoin)
            {
                return snapshot;
            }

            try
            {
                await SaveInitialRoomAsync(snapshot.Entities, receipts);
                ReplacePersistedEntities(snapshot.Entities);
                return snapshot;
            }
            catch (Exception writeException)
            {
                await ResolveInitialRoomWriteAsync(
                    snapshot.Entities,
                    receipts,
                    writeException,
                    "Não foi possível salvar o cenário inicial.");
                return snapshot;
            }
        }
        finally
        {
            _writeLock.Release();
        }
    }

    public async Task<(RoomLightingDto State, bool Changed)> UpdateLightingAsync(
        string connectionId, string? group, JsonElement? patch)
    {
        await _writeLock.WaitAsync();
        try
        {
            EnsureReady();
            var current = store.GetLighting(connectionId);
            var settings = LightingSettings.Apply(current.Settings, group, patch);
            if (JsonElement.DeepEquals(current.Settings, settings))
                return (current, false);

            var next = new RoomLightingDto(checked(current.Revision + 1), settings);
            await SaveRoomSettingsAsync(
                room => room.LightingJson = JsonSerializer.Serialize(next),
                room =>
                {
                    var persisted = LightingSettings.FromStorage(room.LightingJson);
                    return persisted.Revision == next.Revision && JsonElement.DeepEquals(persisted.Settings, next.Settings);
                });
            store.SetLighting(next);
            return (next, true);
        }
        finally
        {
            _writeLock.Release();
        }
    }

    public async Task<(RoomParticlesDto State, bool Changed)> UpdateParticlesAsync(
        string connectionId, ParticleCommandDto command)
    {
        await _writeLock.WaitAsync();
        try
        {
            EnsureReady();
            var current = store.GetParticles(connectionId);
            var effects = ParticleSettings.Apply(current.Effects, command);
            if (JsonElement.DeepEquals(current.Effects, effects)) return (current, false);

            var next = new RoomParticlesDto(checked(current.Revision + 1), effects);
            await SaveRoomSettingsAsync(
                room => room.ParticlesJson = JsonSerializer.Serialize(next),
                room =>
                {
                    var persisted = ParticleSettings.FromStorage(room.ParticlesJson);
                    return persisted.Revision == next.Revision && JsonElement.DeepEquals(persisted.Effects, next.Effects);
                });
            store.SetParticles(next);
            return (next, true);
        }
        finally
        {
            _writeLock.Release();
        }
    }

    private async Task SaveRoomSettingsAsync(Action<RoomRecord> assign, Func<RoomRecord, bool> matches)
    {
        try
        {
            await using var context = await contextFactory.CreateDbContextAsync();
            var room = await context.Rooms.SingleAsync(item => item.RoomId == RoomId);
            assign(room);
            room.UpdatedAtUtc = DateTime.UtcNow;
            await context.SaveChangesAsync();
        }
        catch (Exception writeException)
        {
            bool persisted;
            try
            {
                await using var context = await contextFactory.CreateDbContextAsync();
                var room = await context.Rooms.AsNoTracking()
                    .SingleAsync(item => item.RoomId == RoomId);
                persisted = matches(room);
            }
            catch (Exception verificationException)
            {
                MarkStateUncertain();
                throw CreatePersistenceException("Não foi possível confirmar a gravação das configurações da sala.",
                    new AggregateException(writeException, verificationException), requiresReconciliation: true);
            }
            if (!persisted)
                throw CreatePersistenceException("Não foi possível persistir as configurações da sala.", writeException);
        }
    }

    public async Task<EntityDto> UpdateEntityAsync(string connectionId, EntityDto entity, bool final, EntityDto? before = null)
    {
        await _writeLock.WaitAsync();
        try
        {
            EnsureReady();
            var updated = store.UpdateEntity(connectionId, entity, final, before);
            if (!final || (_persistedEntities.TryGetValue(updated.Id, out var persisted) && persisted == updated))
            {
                return updated;
            }

            try
            {
                await SaveEntityAsync(updated.Id, updated);
                _persistedEntities[updated.Id] = updated;
                return updated;
            }
            catch (Exception writeException)
            {
                await ResolveEntityWriteAsync(
                    updated.Id,
                    updated,
                    writeException,
                    "Não foi possível persistir a edição do objeto.");
                return updated;
            }
        }
        finally
        {
            _writeLock.Release();
        }
    }

    public async Task<bool> DeleteEntityAsync(string connectionId, string entityId)
    {
        await _writeLock.WaitAsync();
        try
        {
            EnsureReady();
            if (!store.DeleteEntity(connectionId, entityId, releaseLock: false))
            {
                return false;
            }

            try
            {
                await SaveEntityAsync(entityId, null);
                _persistedEntities.Remove(entityId);
                store.ReleaseLock(connectionId, entityId);
                return true;
            }
            catch (Exception writeException)
            {
                await ResolveEntityWriteAsync(
                    entityId,
                    null,
                    writeException,
                    "Não foi possível persistir a exclusão do objeto.");
                _persistedEntities.Remove(entityId);
                store.ReleaseLock(connectionId, entityId);
                return true;
            }
        }
        finally
        {
            _writeLock.Release();
        }
    }

    private async Task SaveInitialRoomAsync(
        IReadOnlyCollection<EntityDto> entities, IReadOnlyCollection<EntityCreationReceipt> receipts)
    {
        await using var context = await contextFactory.CreateDbContextAsync();
        context.Rooms.Add(new RoomRecord
        {
            RoomId = RoomId,
            UpdatedAtUtc = DateTime.UtcNow
        });
        context.RoomEntities.AddRange(entities.Select(ToRecord));
        context.EntityCreationReceipts.AddRange(receipts);
        await context.SaveChangesAsync();
    }

    private async Task SaveEntityAsync(string entityId, EntityDto? entity)
    {
        await using var context = await contextFactory.CreateDbContextAsync();
        var room = await context.Rooms.SingleOrDefaultAsync(record =>
            record.RoomId == RoomId);
        if (room is null)
        {
            throw new InvalidOperationException("A sala não foi inicializada no banco de dados.");
        }

        var storedEntity = await context.RoomEntities.SingleOrDefaultAsync(record =>
            record.RoomId == RoomId && record.Id == entityId);
        if (entity is null)
        {
            if (storedEntity is not null)
            {
                context.RoomEntities.Remove(storedEntity);
            }
        }
        else if (storedEntity is null)
        {
            context.RoomEntities.Add(ToRecord(entity));
        }
        else
        {
            CopyToRecord(RoomId, entity, storedEntity);
        }

        room.UpdatedAtUtc = DateTime.UtcNow;
        await context.SaveChangesAsync();
    }

    private RoomEntityRecord ToRecord(EntityDto entity) => ToRecord(RoomId, entity);

    internal static RoomEntityRecord ToRecord(string roomId, EntityDto entity)
    {
        var record = new RoomEntityRecord();
        CopyToRecord(roomId, entity, record);
        return record;
    }

    private static void CopyToRecord(string roomId, EntityDto entity, RoomEntityRecord record)
    {
        record.RoomId = roomId;
        record.Id = entity.Id;
        record.Name = entity.Name;
        record.Type = entity.Type;
        record.GeometryParametersJson = entity.GeometryParameters is null
            ? null
            : JsonSerializer.Serialize(entity.GeometryParameters);
        record.Color = entity.Color;
        record.MaterialMode = entity.MaterialMode;
        record.MaterialSettingsJson = entity.MaterialSettings is null
            ? null
            : JsonSerializer.Serialize(entity.MaterialSettings);
        record.PositionX = entity.Position.X;
        record.PositionY = entity.Position.Y;
        record.PositionZ = entity.Position.Z;
        record.RotationX = entity.Rotation.X;
        record.RotationY = entity.Rotation.Y;
        record.RotationZ = entity.Rotation.Z;
        record.ScaleX = entity.Scale.X;
        record.ScaleY = entity.Scale.Y;
        record.ScaleZ = entity.Scale.Z;
        record.AnimationEnabled = entity.Animation.Enabled;
        record.AnimationAxis = entity.Animation.Axis;
        record.AnimationSpeed = entity.Animation.Speed;
        record.TrajectoryJson = entity.Trajectory is null ? null : JsonSerializer.Serialize(entity.Trajectory);
        record.ModelAppearanceJson = entity.ModelAppearance is null ? null : JsonSerializer.Serialize(entity.ModelAppearance);
        record.PhysicsJson = entity.Physics is null ? null : JsonSerializer.Serialize(entity.Physics);
        record.LastEditor = entity.LastEditor;
    }

    private static EntityDto ToDto(RoomEntityRecord record) => new(
        record.Id,
        record.Name,
        record.Type,
        record.Color,
        record.MaterialMode,
        new Vector3Dto(record.PositionX, record.PositionY, record.PositionZ),
        new Vector3Dto(record.RotationX, record.RotationY, record.RotationZ),
        new Vector3Dto(record.ScaleX, record.ScaleY, record.ScaleZ),
        new AnimationDto(record.AnimationEnabled, record.AnimationAxis, record.AnimationSpeed),
        record.LastEditor,
        record.GeometryParametersJson is null
            ? null
            : JsonSerializer.Deserialize<GeometryParametersDto>(record.GeometryParametersJson),
        record.MaterialSettingsJson is null
            ? null
            : JsonSerializer.Deserialize<MaterialSettingsDto>(record.MaterialSettingsJson),
        record.TrajectoryJson is null ? null : JsonSerializer.Deserialize<TrajectoryDto>(record.TrajectoryJson),
        record.ModelAppearanceJson is null ? null : JsonSerializer.Deserialize<ModelAppearanceDto>(record.ModelAppearanceJson),
        record.PhysicsJson is null ? null : JsonSerializer.Deserialize<PhysicsDto>(record.PhysicsJson));

    private void ReplacePersistedEntities(IEnumerable<EntityDto> entities)
    {
        _persistedEntities.Clear();
        foreach (var entity in entities)
        {
            _persistedEntities.Add(entity.Id, entity);
        }
    }

    private void EnsureReady()
    {
        EnsureRoomAvailable();
        if (!_isReady)
        {
            throw new RoomPersistenceException(
                "A sala ainda está carregando os dados persistidos. Tente novamente em instantes.",
                new InvalidOperationException("A inicialização da persistência ainda não foi concluída."));
        }
    }

    private RoomPersistenceException CreatePersistenceException(
        string message,
        Exception exception,
        bool requiresReconciliation = false)
    {
        logger.LogError(exception, "{PersistenceError}", message);
        return new RoomPersistenceException(message, exception, requiresReconciliation);
    }
}

public sealed class RoomPersistenceException(
    string message,
    Exception innerException,
    bool requiresReconciliation = false) : Exception(message, innerException)
{
    public bool RequiresReconciliation { get; } = requiresReconciliation;
}
