using System.Buffers;
using System.Security.Cryptography;
using System.Text.Json;
using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Data;
using Microsoft.EntityFrameworkCore;

namespace Laboratorio.Collaboration.Services;

public sealed partial class RoomPersistenceService
{
    public async Task<(bool Created, EntityDto? Entity)> CreateEntityAsync(string connectionId, EntityCreationDto command)
    {
        if (command?.Entity is null)
            throw new InvalidOperationException("Informe a entidade e o identificador da criação.");
        var entity = RoomStateStore.CanonicalizeEntity(command.Entity);
        var receipt = CreateReceipt(command.OperationId, entity);
        await _writeLock.WaitAsync();
        try
        {
            EnsureReady();
            store.ValidateParticipant(connectionId);
            RoomDbContext context;
            EntityCreationReceipt? previous;
            bool alreadyUsed;
            try
            {
                context = await contextFactory.CreateDbContextAsync();
            }
            catch (Exception error)
            {
                throw CreatePersistenceException("Não foi possível consultar o recibo de criação.", error);
            }
            await using var creationContext = context;
            try
            {
                previous = await FindCreationReceiptAsync(context, receipt);
                alreadyUsed = previous is null && await context.EntityCreationReceipts.AnyAsync(item =>
                    item.RoomId == receipt.RoomId && item.EntityId == receipt.EntityId);
            }
            catch (Exception error)
            {
                throw CreatePersistenceException("Não foi possível consultar o recibo de criação.", error);
            }
            if (previous is not null)
            {
                ValidateCreationReceipt(previous, receipt);
                return (false, store.GetEntity(receipt.EntityId));
            }
            if (alreadyUsed)
                throw RoomOperationFailure.Domain("conflict", "O ID do objeto já pertence a outra criação.");
            if (await context.EntityCreationReceipts.Where(item => item.RoomId == RoomId)
                .OrderBy(item => item.OperationId).Skip((IsPublic ? 5_000 : 500) - 1).AnyAsync())
                throw RoomOperationFailure.Domain("capacity",
                    "O limite de recibos de criação desta sala foi atingido. Exporte a cena para preservar o trabalho.");

            var created = store.CreateEntity(connectionId, entity);
            try
            {
                var room = await context.Rooms.SingleAsync(item => item.RoomId == receipt.RoomId);
                room.UpdatedAtUtc = DateTime.UtcNow;
                context.RoomEntities.Add(ToRecord(created));
                context.EntityCreationReceipts.Add(receipt);
                // Both inserts and the room update are one EF transaction.
                await context.SaveChangesAsync();
                _persistedEntities.Add(created.Id, created);
                return (true, created);
            }
            catch (Exception writeError)
            {
                return await ResolveCreationWriteAsync(created, receipt, writeError);
            }
        }
        finally
        {
            _writeLock.Release();
        }
    }

    private async Task<(bool Created, EntityDto? Entity)> ResolveCreationWriteAsync(
        EntityDto created, EntityCreationReceipt expected, Exception writeError)
    {
        PersistedRoomState persistedState;
        EntityCreationReceipt? receipt;
        try
        {
            await using var verification = await contextFactory.CreateDbContextAsync(_stoppingToken);
            receipt = await FindCreationReceiptAsync(verification, expected);
            persistedState = await ReadPersistedRoomAsync(verification, _stoppingToken);
        }
        catch (Exception verificationError)
        {
            MarkStateUncertain(created.Id);
            throw CreatePersistenceException(
                "Não foi possível confirmar a criação. Aguarde a reconciliação da sala.",
                new AggregateException(writeError, verificationError), requiresReconciliation: true);
        }

        if (receipt is not null && SameCreation(receipt, expected))
        {
            var current = persistedState.Entities.SingleOrDefault(entity => entity.Id == created.Id);
            if (current == created)
            {
                ReplacePersistedEntities(persistedState.Entities);
                return (true, current);
            }
            ApplyPersistedState(persistedState);
            return (false, current);
        }

        ApplyPersistedState(persistedState);
        if (receipt is not null) ValidateCreationReceipt(receipt, expected);
        throw CreatePersistenceException("Não foi possível persistir a criação do objeto.", writeError);
    }

    private static Task<EntityCreationReceipt?> FindCreationReceiptAsync(
        RoomDbContext context, EntityCreationReceipt receipt) =>
        context.EntityCreationReceipts.AsNoTracking().SingleOrDefaultAsync(item =>
            item.RoomId == receipt.RoomId && item.OperationId == receipt.OperationId);

    private static bool SameCreation(EntityCreationReceipt previous, EntityCreationReceipt expected) =>
        previous.EntityId == expected.EntityId && previous.PayloadHash == expected.PayloadHash;

    private static void ValidateCreationReceipt(EntityCreationReceipt previous, EntityCreationReceipt expected)
    {
        if (!SameCreation(previous, expected))
            throw RoomOperationFailure.Domain("conflict", "O identificador já foi usado para outra criação.");
    }

    private EntityCreationReceipt[] PrepareInitialCreationReceipts(
        IReadOnlyCollection<EntityDto> entities, IReadOnlyCollection<InitialCreationDto> creations)
    {
        if (creations.Count == 0) return [];
        if (entities.Count > RoomLimits.Entities)
            throw RoomOperationFailure.Domain("capacity", RoomLimits.CapacityMessage);
        if (creations.Count > entities.Count)
            throw new InvalidOperationException("O snapshot inicial contém intenções de criação inválidas.");

        var entityIds = new Dictionary<Guid, EntityDto>();
        foreach (var entity in entities)
        {
            if (entity is null || !Guid.TryParse(entity.Id, out var id) || !entityIds.TryAdd(id, entity))
                throw new InvalidOperationException("O snapshot inicial contém IDs inválidos ou duplicados.");
        }

        var operationIds = new HashSet<Guid>();
        var receipts = new List<EntityCreationReceipt>();
        foreach (var creation in creations)
        {
            if (creation is null || !Guid.TryParse(creation.EntityId, out var id) ||
                !entityIds.Remove(id, out var entity) || !operationIds.Add(creation.OperationId))
                throw new InvalidOperationException("O snapshot inicial contém intenções de criação inválidas.");
            receipts.Add(CreateReceipt(creation.OperationId, RoomStateStore.CanonicalizeEntity(entity)));
        }
        return receipts.ToArray();
    }

    private static async Task<bool> VerifyInitialCreationReceiptsAsync(
        RoomDbContext context, IReadOnlyCollection<EntityCreationReceipt> receipts)
    {
        foreach (var expected in receipts)
        {
            var stored = await FindCreationReceiptAsync(context, expected);
            if (stored is null || !SameCreation(stored, expected)) return false;
        }
        return true;
    }

    private EntityCreationReceipt CreateReceipt(Guid operationId, EntityDto entity)
    {
        if (operationId == Guid.Empty || operationId == Guid.Parse(entity.Id))
            throw new InvalidOperationException("O identificador de criação deve ser próprio da operação.");

        var bytes = new ArrayBufferWriter<byte>();
        var payload = JsonSerializer.SerializeToElement(entity with { LastEditor = null });
        using (var writer = new Utf8JsonWriter(bytes))
        {
            WriteCanonicalProperties(writer, payload);
        }
        return new EntityCreationReceipt
        {
            RoomId = RoomId,
            OperationId = operationId,
            EntityId = entity.Id,
            PayloadHash = Convert.ToHexString(SHA256.HashData(bytes.WrittenSpan))
        };
    }

    internal static void WriteCanonicalProperties(Utf8JsonWriter writer, JsonElement element)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                writer.WriteStartObject();
                foreach (var property in element.EnumerateObject().OrderBy(property => property.Name, StringComparer.Ordinal))
                {
                    writer.WritePropertyName(property.Name);
                    WriteCanonicalProperties(writer, property.Value);
                }
                writer.WriteEndObject();
                break;
            case JsonValueKind.Array:
                writer.WriteStartArray();
                foreach (var item in element.EnumerateArray()) WriteCanonicalProperties(writer, item);
                writer.WriteEndArray();
                break;
            default:
                element.WriteTo(writer);
                break;
        }
    }
}
