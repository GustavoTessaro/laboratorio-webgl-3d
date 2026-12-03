using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Laboratorio.Collaboration.Data;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Laboratorio.Collaboration.Services;

public sealed class TemporaryRoomOptions
{
    public bool Enabled { get; set; }
    public bool AllowNewRooms { get; set; } = true;
    public int Rooms { get; set; } = 10;
    public int ParticipantsPerRoom { get; set; } = 10;
}

public sealed record CreateTemporaryRoomRequest(string Name, string DisplayName, string RequestSecret, long IssuedAtUnixSeconds,
    JsonElement? Scene = null);
public sealed record TemporaryRoomCreated(string RoomId, string Code, string ManagementCredential, DateTime ExpiresAtUtc);
public sealed record JoinTemporaryRoomRequest(string Code, string DisplayName, string? ExpectedRoomId = null);

public sealed class TemporaryRooms(
    TemporaryRoomOptions options,
    IDbContextFactory<RoomDbContext> factory,
    RoomPersistenceProvider provider,
    TimeProvider clock,
    IConfiguration configuration,
    RoomStorageCleanup? cleanup = null)
{
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private const int CodeAttempts = 32;
    private readonly SemaphoreSlim _creation = new(1);
    private readonly byte[]? _key = options.Enabled ? ReadKey(configuration["TemporaryRooms:Key"]) : null;
    internal bool IsEnabled => options.Enabled && _key is not null;
    internal bool AcceptsNewRooms => IsEnabled && options.AllowNewRooms;

    internal void EnsureEnabled()
    {
        if (!options.Enabled) throw Reject("As salas temporárias estão desativadas.");
        if (!IsEnabled) throw Reject("As salas temporárias estão indisponíveis.");
        if (!provider.IsReady) throw new HubException("[ROOM:transient] A persistência ainda está indisponível.");
    }

    internal void OnDatabaseActivity()
    {
        if (options.Enabled) cleanup?.OnDatabaseActivity();
    }

    internal async Task<TemporaryRoomCreated> CreateAsync(CreateTemporaryRoomRequest request, CancellationToken token)
    {
        EnsureEnabled();
        var name = request?.Name?.Trim();
        if (string.IsNullOrEmpty(name) || name.Length > 64 || name.Any(char.IsControl))
            throw Reject("Informe um nome de sala válido de até 64 caracteres.");
        try { RoomStateStore.ValidateDisplayName(request!.DisplayName); }
        catch (InvalidOperationException) { throw Reject("Informe um nome de exibição válido."); }

        if (!IsHex(request!.RequestSecret, 64))
            throw Reject("Identidade de criação inválida.");
        var issued = request.IssuedAtUnixSeconds;
        var now = clock.GetUtcNow().ToUnixTimeSeconds();
        if (issued < now - 600 || issued > now + 30)
            throw Reject("O pedido de criação expirou ou o relógio está incorreto.");
        SceneSeed? seed;
        try { seed = SceneSeed.Parse(request.Scene); }
        catch (Exception error) when (error is JsonException or InvalidOperationException or FormatException or KeyNotFoundException)
        {
            throw Reject("Cena inicial inválida. " + (error is InvalidOperationException ? error.Message : "Confira a estrutura do JSON."));
        }
        var intent = issued.ToString(CultureInfo.InvariantCulture) + ":" + request.RequestSecret.ToUpperInvariant();
        var roomId = Convert.ToHexString(Derive("room", intent));
        var management = Convert.ToHexString(Derive("management", intent));
        var verifier = ManagementDigest(management);

        await _creation.WaitAsync(token);
        try
        {
            await using var context = await factory.CreateDbContextAsync(token);
            var strategy = context.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync(async ct =>
            {
                // A retry after an uncertain commit must read the row before attempting another insert.
                context.ChangeTracker.Clear();
                await using var transaction = await context.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
                var existing = await context.Rooms.AsNoTracking().SingleOrDefaultAsync(room => room.RoomId == roomId, ct);
                if (existing is not null)
                {
                    if (existing.ClosedAtUtc is not null)
                        throw Ended("closed", "A sala criada por este pedido foi encerrada.");
                    if (!Available(existing) || existing.Name != name || existing.CreationSceneHash != seed?.Hash ||
                        !Matches(existing.ManagementCredentialDigest, verifier))
                        throw Reject("O pedido de criação não pode ser reaproveitado.");
                    for (var attempt = 0; attempt < CodeAttempts; attempt++)
                    {
                        var code = GetCode(intent, attempt);
                        if (Matches(existing.AccessCodeDigest, AccessDigest(code)))
                        return new TemporaryRoomCreated(roomId, code, management,
                            DateTime.SpecifyKind(existing.ExpiresAtUtc!.Value, DateTimeKind.Utc));
                    }
                    throw Reject("O convite original não está mais disponível.");
                }
                if (issued < clock.GetUtcNow().ToUnixTimeSeconds() - 600)
                    throw Reject("O pedido de criação expirou.");
                if (!options.AllowNewRooms)
                    throw Reject("A criação de salas temporárias está suspensa. Convites existentes ainda podem ser usados.");
                if (await context.Rooms.CountAsync(room => room.Kind == RoomKind.Temporary, ct) >= options.Rooms)
                    throw new HubException("[ROOM:capacity] O limite de salas temporárias foi atingido.");
                for (var attempt = 0; attempt < CodeAttempts; attempt++)
                {
                    var code = GetCode(intent, attempt);
                    var digest = AccessDigest(code);
                    if (await context.Rooms.AnyAsync(room => room.AccessCodeDigest == digest, ct)) continue;
                    var created = clock.GetUtcNow().UtcDateTime;
                    var expires = created.AddHours(24);
                    context.Rooms.Add(new RoomRecord
                    {
                        RoomId = roomId, Kind = RoomKind.Temporary, Name = name, CreatedAtUtc = created,
                        UpdatedAtUtc = created, ExpiresAtUtc = expires, EmptySinceUtc = created,
                        AccessCodeDigest = digest, ManagementCredentialDigest = verifier,
                        CreationSceneHash = seed?.Hash,
                        LightingJson = seed is null ? null : JsonSerializer.Serialize(seed.Lighting),
                        ParticlesJson = seed is null ? null : JsonSerializer.Serialize(seed.Particles)
                    });
                    if (seed is not null)
                        context.RoomEntities.AddRange(seed.Entities.Select(entity => RoomPersistenceService.ToRecord(roomId, entity)));
                    await context.SaveChangesAsync(ct);
                    await transaction.CommitAsync(ct);
                    return new TemporaryRoomCreated(roomId, code, management, expires);
                }
                throw new HubException("[ROOM:transient] Não foi possível reservar um código. Tente novamente.");
            }, token);
        }
        catch (Exception error) when (error is DbUpdateException || RoomPersistenceService.IsTransientDatabaseFailure(error))
        {
            throw new HubException("[ROOM:ambiguous] Confirme o resultado reenviando o mesmo pedido de criação.");
        }
        finally
        {
            _creation.Release();
            cleanup?.OnDatabaseActivity();
        }
    }

    internal async Task<string> ResolveAsync(JoinTemporaryRoomRequest request, CancellationToken token)
    {
        EnsureEnabled();
        var code = request?.Code?.Trim().ToUpperInvariant();
        if (code is not { Length: 8 } || code.Any(character => !Alphabet.Contains(character)))
            throw Reject("Convite inválido ou indisponível.");
        if (request!.ExpectedRoomId is not null && !IsHex(request.ExpectedRoomId, 64))
            throw Reject("Convite inválido ou indisponível.");
        try
        {
            var digest = AccessDigest(code);
            await using var context = await factory.CreateDbContextAsync(token);
            var room = await context.Rooms.AsNoTracking().SingleOrDefaultAsync(item => item.AccessCodeDigest == digest, token);
            if (request.ExpectedRoomId is not null && room?.RoomId != request.ExpectedRoomId)
                throw Ended("expired", "O convite não corresponde mais à sala original.");
            if (room?.Kind != RoomKind.Temporary)
                throw Reject("Convite inválido ou indisponível.");
            if (room.ClosedAtUtc is not null) throw Ended("closed", "A sala temporária foi encerrada.");
            if (!Available(room)) throw Ended("expired", "A sala temporária expirou.");
            return room.RoomId;
        }
        catch (Exception error) when (RoomPersistenceService.IsTransientDatabaseFailure(error))
        {
            throw new HubException("[ROOM:transient] Não foi possível consultar a sala. Tente novamente.");
        }
        finally { cleanup?.OnDatabaseActivity(); }
    }

    internal async Task<bool> RequireManagementAsync(string roomId, string? credential, CancellationToken token,
        bool allowClosed = false)
    {
        EnsureEnabled();
        if (!IsHex(roomId, 64) || !IsHex(credential, 64))
            throw Reject("Credencial de gerenciamento inválida.");
        try
        {
            await using var context = await factory.CreateDbContextAsync(token);
            var room = await context.Rooms.AsNoTracking().SingleOrDefaultAsync(item => item.RoomId == roomId, token);
            if (room?.Kind != RoomKind.Temporary || !Matches(room.ManagementCredentialDigest, ManagementDigest(credential!)))
                throw Reject("Credencial de gerenciamento inválida.");
            if (room.ClosedAtUtc is not null)
            {
                if (allowClosed) return true;
                throw Ended("closed", "A sala temporária foi encerrada.");
            }
            if (!Available(room)) throw Ended("expired", "A sala temporária expirou.");
            return false;
        }
        catch (Exception error) when (RoomPersistenceService.IsTransientDatabaseFailure(error))
        {
            throw new HubException("[ROOM:transient] Não foi possível verificar a credencial. Tente novamente.");
        }
        finally { cleanup?.OnDatabaseActivity(); }
    }

    private bool Available(RoomRecord? room) => room?.Kind == RoomKind.Temporary &&
        room.ClosedAtUtc == null && room.ExpiresAtUtc > clock.GetUtcNow().UtcDateTime;

    private string GetCode(string intent, int attempt) =>
        new(Derive("code", intent + ":" + attempt.ToString(CultureInfo.InvariantCulture))
            .Take(8).Select(value => Alphabet[value & 31]).ToArray());

    private byte[] AccessDigest(string code) => Derive("lookup", code);
    private byte[] Derive(string purpose, string value) =>
        HMACSHA256.HashData(_key!, Encoding.UTF8.GetBytes("webgl-v2.1:" + purpose + ":" + value));
    private static byte[] ManagementDigest(string value) => SHA256.HashData(Convert.FromHexString(value));
    private static bool Matches(byte[]? stored, byte[] expected) =>
        stored is not null && CryptographicOperations.FixedTimeEquals(stored, expected);
    private static bool IsHex(string? value, int length) =>
        value?.Length == length && value.All(Uri.IsHexDigit);
    private static HubException Reject(string message) => new("[ROOM:validation] " + message);
    private static HubException Ended(string reason, string message) => new($"[ROOM:{reason}] {message}");

    private static byte[]? ReadKey(string? encoded)
    {
        try
        {
            var key = Convert.FromBase64String(encoded ?? "");
            if (key.Length == 32 && key.Any(value => value != key[0])) return key;
        }
        catch (FormatException) { }
        return null;
    }
}
