using System.Net.WebSockets;
using System.Data.Common;
using System.Text;
using System.Text.Json;
using System.Security.Cryptography;
using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Data;
using Laboratorio.Collaboration.Hubs;
using Laboratorio.Collaboration.Services;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Laboratorio.Collaboration.Tests;

public sealed partial class RoomIsolationTests
{
    private static readonly string OtherRoom = new('A', 64);
    private static readonly byte[] TestKey = Enumerable.Range(1, 32).Select(value => (byte)value).ToArray();
    private const string ExpiredRoom = "temporaria-vencida";
    private static string ManagementCredential => new('A', 64);
    private static CreateTemporaryRoomRequest NewRequest(TestClock clock, string name) =>
        new(name, "Ana", Convert.ToHexString(RandomNumberGenerator.GetBytes(32)), clock.Now.ToUnixTimeSeconds());
    private static EntityDto NewEntity(string name) => new(Guid.NewGuid().ToString(), name, "box", "#ff0000",
        "solid", new(0, 1, 0), new(0, 0, 0), new(1, 1, 1), new(false, "y", 1));

    [Fact]
    public async Task InvalidKeysLeavePublicRoomAvailableAndDrainingPreservesExistingInvites()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-key-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        try
        {
            foreach (var invalid in new[] { "", "invalid", Convert.ToBase64String(new byte[32]) })
            {
                await using var app = await StartHostAsync(path, clock, new(), token, key: invalid);
                await using var client = await Client.ConnectAsync(Endpoint(app), "", token);
                Assert.False(app.Services.GetRequiredService<TemporaryRooms>().IsEnabled);
                Assert.Contains("[ROOM:validation]", (await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, NewRequest(clock, "Sala"))).Error);
                Assert.Null((await client.Join("Pública")).Error);
            }
            var intent = NewRequest(clock, "Em uso");
            string code;
            string roomId;
            await using (var app = await StartHostAsync(path, clock, new(), token))
            {
                await using var client = await Client.ConnectAsync(Endpoint(app), "", token);
                var created = await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, intent);
                Assert.Null(created.Error);
                code = created.Result.GetProperty("code").GetString()!;
                roomId = created.Result.GetProperty("roomId").GetString()!;
            }
            await using (var draining = await StartHostAsync(path, clock, new(), token, allowNewRooms: false))
            {
                await using var client = await Client.ConnectAsync(Endpoint(draining), "", token);
                Assert.Contains("suspensa", (await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, NewRequest(clock, "Nova"))).Error);
                var replay = await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, intent);
                Assert.Null(replay.Error);
                Assert.True(roomId == replay.Result.GetProperty("roomId").GetString());
                Assert.Null((await client.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code, displayName = "Ana", expectedRoomId = roomId })).Error);
            }
            clock.Now = clock.Now.AddHours(25);
            var replacement = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
            await using (var rotated = await StartHostAsync(path, clock, new(), token, key: replacement))
            {
                var factory = rotated.Services.GetRequiredService<IDbContextFactory<RoomDbContext>>();
                await using var db = await factory.CreateDbContextAsync(token);
                Assert.True(await TemporaryRoomCleanup.DeleteExpiredAsync(db, roomId, clock.Now.UtcDateTime, token));
                await using var client = await Client.ConnectAsync(Endpoint(rotated), "", token);
                Assert.Contains("[ROOM:expired]", (await client.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code, displayName = "Ana", expectedRoomId = roomId })).Error);
                Assert.Contains("[ROOM:validation]", (await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, intent)).Error);
                var fresh = await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version,
                    intent with { Name = "Nova", IssuedAtUnixSeconds = clock.Now.ToUnixTimeSeconds() });
                Assert.Null(fresh.Error);
                Assert.True(roomId != fresh.Result.GetProperty("roomId").GetString());
                Assert.Null((await client.Join("Pública")).Error);
            }
        }
        finally
        {
            foreach (var file in new[] { path, path + "-shm", path + "-wal" }) File.Delete(file);
        }
    }

    [Fact]
    public async Task TemporaryParticipantsCannotConsumeReservedPublicPlaces()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-reserve-{Guid.NewGuid():N}.db");
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        try
        {
            var clock = new TestClock();
            await using var app = await StartHostAsync(path, clock, new(), token, participantCapacity: 2, publicReserve: 1);
            await using var a = await Client.ConnectAsync(Endpoint(app), "", token);
            await using var b = await Client.ConnectAsync(Endpoint(app), "", token);
            var created = await a.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, NewRequest(clock, "Reserva"));
            Assert.Null(created.Error);
            var invitation = new { code = created.Result.GetProperty("code").GetString(), displayName = "Aluno" };
            var joins = await Task.WhenAll(a.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version, invitation), b.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version, invitation));
            Assert.Single(joins, join => join.Error is null);
            Assert.Contains("[ROOM:capacity]", Assert.Single(joins, join => join.Error is not null).Error);
            Assert.Null((await (joins[0].Error is null ? b : a).Join("Pública")).Error);
        }
        finally
        {
            foreach (var file in new[] { path, path + "-shm", path + "-wal" }) File.Delete(file);
        }
    }

    [Theory]
    [InlineData(false, 500, 100)]
    [InlineData(true, 5_000, 1_000)]
    public async Task ReceiptCeilingsPreserveReplayAndScopeCleanup(bool permanent, int creationLimit, int environmentLimit)
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-receipts-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        try
        {
            await using var app = await StartHostAsync(path, clock, new(), token);
            await using var client = await Client.ConnectAsync(Endpoint(app), "", token);
            await using var publicClient = await Client.ConnectAsync(Endpoint(app), "", token);
            Assert.Null((await publicClient.Join("Pública")).Error);
            var roomId = CollaborationProtocol.RoomId;
            if (permanent)
                Assert.Null((await client.Join("Ana")).Error);
            else
            {
                var created = (await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, NewRequest(clock, "Recibos"))).Result;
                roomId = created.GetProperty("roomId").GetString()!;
                var code = created.GetProperty("code").GetString();
                Assert.Null((await client.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version, new { code, displayName = "Ana" })).Error);
            }
            var entity = new EntityCreationDto(Guid.NewGuid(), NewEntity("Confirmado"));
            var environment = new EnvironmentCommandDto("geometry-lab", "add", Guid.NewGuid(), 1);
            Assert.Null((await client.Invoke("CreateEntity", entity)).Error);
            Assert.Null((await client.Invoke("ApplyEnvironment", environment)).Error);
            await using var db = await app.Services.GetRequiredService<IDbContextFactory<RoomDbContext>>()
                .CreateDbContextAsync(token);
            db.EntityCreationReceipts.AddRange(Enumerable.Range(0, creationLimit - 1).Select(_ => new EntityCreationReceipt
            {
                RoomId = roomId, OperationId = Guid.NewGuid(), EntityId = Guid.NewGuid().ToString(), PayloadHash = new string('A', 64)
            }));
            db.EnvironmentReceipts.AddRange(Enumerable.Range(0, environmentLimit - 1).Select(_ => new EnvironmentReceipt
            {
                RoomId = roomId, OperationId = Guid.NewGuid(), EnvironmentId = environment.EnvironmentId,
                Mode = environment.Mode, CatalogVersion = environment.CatalogVersion
            }));
            await db.SaveChangesAsync(token);
            Assert.Contains("[ROOM:capacity]", (await client.Invoke("CreateEntity",
                new EntityCreationDto(Guid.NewGuid(), NewEntity("Excedente")))).Error);
            Assert.Contains("[ROOM:capacity]", (await client.Invoke("ApplyEnvironment",
                environment with { OperationId = Guid.NewGuid() })).Error);
            Assert.Null((await client.Invoke("CreateEntity", entity)).Error);
            Assert.Empty((await client.Invoke("ApplyEnvironment", environment)).Result.EnumerateArray());
            Assert.Equal(creationLimit, await db.EntityCreationReceipts.CountAsync(x => x.RoomId == roomId, token));
            Assert.Equal(environmentLimit, await db.EnvironmentReceipts.CountAsync(x => x.RoomId == roomId, token));
            if (permanent)
            {
                var id = entity.Entity.Id;
                Assert.True((await client.Invoke("AcquireEditLock", id)).Result.GetProperty("granted").GetBoolean());
                Assert.Null((await client.Invoke("UpdateEntity",
                    new EntityEditDto(entity.Entity, entity.Entity with { Color = "#12ab34" }, true))).Error);
                Assert.Null((await client.Invoke("DeleteEntity", id)).Error);
                Assert.Equal("alreadyDeleted", (await client.Invoke("CreateEntity", entity)).Result.GetProperty("status").GetString());
                Assert.Null((await publicClient.Join("Pública")).Error);
                clock.Now = clock.Now.AddHours(25);
                Assert.False(await TemporaryRoomCleanup.DeleteExpiredAsync(db, roomId, clock.Now.UtcDateTime, token));
                Assert.Equal(creationLimit, await db.EntityCreationReceipts.CountAsync(x => x.RoomId == roomId, token));
                Assert.Equal(environmentLimit, await db.EnvironmentReceipts.CountAsync(x => x.RoomId == roomId, token));
                return;
            }
            Assert.False(await TemporaryRoomCleanup.DeleteExpiredAsync(db, roomId, clock.Now.UtcDateTime, token));
            clock.Now = clock.Now.AddHours(25);
            Assert.True(await TemporaryRoomCleanup.DeleteExpiredAsync(db, roomId, clock.Now.UtcDateTime, token));
            Assert.False(await db.EntityCreationReceipts.AnyAsync(x => x.RoomId == roomId, token));
            Assert.False(await db.EnvironmentReceipts.AnyAsync(x => x.RoomId == roomId, token));
            Assert.True(await db.Rooms.AnyAsync(x => x.RoomId == CollaborationProtocol.RoomId, token));
        }
        finally
        {
            foreach (var file in new[] { path, path + "-shm", path + "-wal" }) File.Delete(file);
        }
    }

    [Fact]
    public async Task ClosingSeveralRoomsFreesContextsBeforeTheirReplayWindowEnds()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-drain-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        try
        {
            await using var app = await StartHostAsync(path, clock, new(), token, roomCapacity: 2);
            await using var a = await Client.ConnectAsync(Endpoint(app), "", token);
            await using var b = await Client.ConnectAsync(Endpoint(app), "", token);
            await using var publicClient = await Client.ConnectAsync(Endpoint(app), "", token);
            Assert.Null((await publicClient.Join("Pública")).Error);
            var invites = await Task.WhenAll(a.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, NewRequest(clock, "A")),
                b.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, NewRequest(clock, "B")));
            Assert.All(invites, invite => Assert.Null(invite.Error));
            var idA = await JoinAndClose(a, invites[0].Result);
            var idB = await JoinAndClose(b, invites[1].Result);
            var rooms = app.Services.GetRequiredService<RoomDirectory>();
            rooms.EvictIdle();
            Assert.DoesNotContain(idA, rooms.RoomIds());
            Assert.DoesNotContain(idB, rooms.RoomIds());
            Assert.Contains(CollaborationProtocol.RoomId, rooms.RoomIds());
            var cleanup = ActivatorUtilities.CreateInstance<RoomStorageCleanup>(app.Services);
            await cleanup.CleanBatchAsync(token);
            var fresh = NewRequest(clock, "Livre");
            Assert.Contains("[ROOM:capacity]", (await a.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, fresh)).Error);
            clock.Now = clock.Now.AddMinutes(12);
            await cleanup.CleanBatchAsync(token);
            Assert.Null((await a.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, NewRequest(clock, "Livre"))).Error);
            Assert.Null((await publicClient.Join("Pública")).Error);

            async Task<string> JoinAndClose(Client client, JsonElement invite)
            {
                var id = invite.GetProperty("roomId").GetString()!;
                Assert.Null((await client.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code = invite.GetProperty("code").GetString(), displayName = "Aluno" })).Error);
                Assert.Null((await client.Invoke("CloseTemporaryRoom", id,
                    invite.GetProperty("managementCredential").GetString()!)).Error);
                return id;
            }
        }
        finally
        {
            foreach (var file in new[] { path, path + "-shm", path + "-wal" }) File.Delete(file);
        }
    }

    [Fact]
    public async Task CurrentProtocolCreatesAndAdmitsTemporaryRoomsWithScopedCredentials()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-room-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        var clients = new List<Client>();
        try
        {
            await using (var disabled = await StartHostAsync(path, clock, new(), token, enabled: false))
            {
                await using var client = await Client.ConnectAsync(Endpoint(disabled), "", token);
                Assert.Contains("desativadas", (await client.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version, new { code = "ABCDEFGH" })).Error);
                Assert.Contains("desativadas", (await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, new { })).Error);
                foreach (var oldProtocol in new[] { 12, 13 })
                {
                    Assert.Contains("[ROOM:protocol]", (await client.Invoke("JoinRoom", "Ana", oldProtocol,
                        Array.Empty<EntityDto>(), Array.Empty<InitialCreationDto>())).Error);
                    Assert.Contains("[ROOM:validation]", (await client.Invoke("AcquireEditLock", Guid.NewGuid().ToString())).Error);
                }
                Assert.Null((await client.Join("Ana")).Error);
            }
            var original = Request("Primeira");
            JsonElement first;
            string oldId;
            string code;
            var failure = new AmbiguousEnvironment();
            await using (var app = await StartHostAsync(path, clock, failure, token, participantCapacity: 11))
            {
                const string alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
                byte[] Digest(string label) => HMACSHA256.HashData(TestKey, Encoding.UTF8.GetBytes("webgl-v2.1:" + label));
                var collision = new string(Digest(FormattableString.Invariant(
                    $"code:{original.IssuedAtUnixSeconds}:{original.RequestSecret}:0")).Take(8)
                    .Select(value => alphabet[value & 31]).ToArray());
                await using (var db = await app.Services.GetRequiredService<IDbContextFactory<RoomDbContext>>()
                    .CreateDbContextAsync(token))
                {
                    await db.Rooms.Where(room => room.RoomId == CollaborationProtocol.RoomId)
                        .ExecuteUpdateAsync(update => update.SetProperty(room => room.AccessCodeDigest, Digest("lookup:" + collision)), token);
                }
                async Task<Client> Open()
                {
                    var client = await Client.ConnectAsync(Endpoint(app), "", token);
                    clients.Add(client);
                    return client;
                }

                var creator = await Open();
                var peer = await Open();
                Assert.Contains("[ROOM:validation]", (await creator.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, Request(" "))).Error);
                var same = await Task.WhenAll(creator.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, original),
                    peer.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, original));
                Assert.All(same, response => Assert.Null(response.Error));
                first = same[0].Result;
                Assert.Equal(first.GetRawText(), same[1].Result.GetRawText());
                oldId = first.GetProperty("roomId").GetString()!;
                code = first.GetProperty("code").GetString()!;
                Assert.NotEqual(collision, code);
                var credential = first.GetProperty("managementCredential").GetString()!;
                Assert.Matches("^[A-HJ-NP-Z2-9]{8}$", code);
                Assert.Equal(64, credential.Length);
                Assert.Equal(clock.Now.UtcDateTime.AddHours(24), first.GetProperty("expiresAtUtc").GetDateTime());

                var secondIntent = Request("Segunda");
                failure.CreationCommit.Armed = true;
                Assert.Contains("[ROOM:ambiguous]", (await peer.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, secondIntent)).Error);
                var second = (await peer.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, secondIntent)).Result;
                Assert.NotEqual(code, second.GetProperty("code").GetString());
                Assert.Contains("[ROOM:validation]", (await peer.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code = "00000000", displayName = "Bia" })).Error);
                var admitted = await creator.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version, new { code, displayName = "Ana" });
                Assert.Null(admitted.Error);
                Assert.Equal(oldId, admitted.Result.GetProperty("roomId").GetString());
                Assert.DoesNotContain(credential, admitted.Result.GetRawText());
                Assert.DoesNotContain("\"code\"", admitted.Result.GetRawText());
                Assert.Empty(admitted.Result.GetProperty("entities").EnumerateArray());
                Assert.Contains("[ROOM:validation]", (await creator.Join("Ana")).Error);
                Assert.Contains("[ROOM:validation]", (await creator.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code = second.GetProperty("code").GetString(), displayName = "Ana" })).Error);

                Assert.Null((await peer.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version, new { code, displayName = "Bia" })).Error);
                var env = new EnvironmentCommandDto("empty-scene", "replace", Guid.NewGuid(), 1);
                Assert.Contains("[ROOM:validation]", (await peer.Invoke("ApplyEnvironment", env)).Error);
                Assert.Contains("[ROOM:validation]", (await peer.Invoke("ApplyEnvironment",
                    env with { ManagementCredential = second.GetProperty("managementCredential").GetString() })).Error);
                Assert.Contains("[ROOM:validation]", (await peer.Invoke("AuthorizeTemporaryRoomClosure", new string('0', 64))).Error);
                Assert.Null((await creator.Invoke("AuthorizeTemporaryRoomClosure", credential)).Error);
                var authorizedPresence = (await peer.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code, displayName = "Bia" })).Result.GetProperty("participants").EnumerateArray().ToArray();
                Assert.True(Assert.Single(authorizedPresence, participant =>
                    participant.GetProperty("name").GetString() == "Ana").GetProperty("isCreator").GetBoolean());
                Assert.False(Assert.Single(authorizedPresence, participant =>
                    participant.GetProperty("name").GetString() == "Bia").GetProperty("isCreator").GetBoolean());
                Assert.Null((await creator.Invoke("ApplyEnvironment", env with { ManagementCredential = credential })).Error);

                var extra = new List<Client>();
                for (var index = 0; index < 9; index++) extra.Add(await Open());
                var joins = await Task.WhenAll(extra.Select((client, index) => client.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code, displayName = $"Extra {index}" })));
                Assert.Equal(8, joins.Count(result => result.Error is null));
                Assert.Contains("[ROOM:capacity]", Assert.Single(joins, result => result.Error is not null).Error);
                var otherCandidate = await Open();
                var rejected = extra[Array.FindIndex(joins, result => result.Error is not null)];
                var finalSlot = await Task.WhenAll(rejected.Join("Pública"),
                    otherCandidate.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                        new { code = second.GetProperty("code").GetString(), displayName = "Outra sala" }));
                Assert.Contains("[ROOM:capacity]", Assert.Single(finalSlot, result => result.Error is not null).Error);
                Assert.Single(finalSlot, result => result.Error is null);
                var creations = await Task.WhenAll(extra.Select((client, index) =>
                    client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, Request($"Sala {index}"))));
                Assert.Equal(8, creations.Count(result => result.Error is null));
                Assert.Contains("[ROOM:capacity]", Assert.Single(creations, result => result.Error is not null).Error);
                foreach (var client in clients) await client.DisposeAsync();
                clients.Clear();
            }

            await using (var app = await StartHostAsync(path, clock, new(), token))
            {
                await using var resumed = await Client.ConnectAsync(Endpoint(app), "", token);
                var replay = await resumed.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, original);
                Assert.Null(replay.Error);
                Assert.Equal(first.GetRawText(), replay.Result.GetRawText());
                Assert.Null((await resumed.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code, displayName = "Ana", expectedRoomId = oldId })).Error);
                await resumed.CloseAsync();

                var factory = app.Services.GetRequiredService<IDbContextFactory<RoomDbContext>>();
                await using var db = await factory.CreateDbContextAsync(token);
                var old = await db.Rooms.AsNoTracking().SingleAsync(room => room.RoomId == oldId, token);
                Assert.NotNull(old.AccessCodeDigest);
                Assert.NotNull(old.ManagementCredentialDigest);
                clock.Now = clock.Now.AddHours(24);
                await using var other = await Client.ConnectAsync(Endpoint(app), "", token);
                Assert.Contains("[ROOM:expired]", (await other.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code, displayName = "Ana", expectedRoomId = oldId })).Error);
                Assert.True(await TemporaryRoomCleanup.DeleteExpiredAsync(db, oldId, clock.Now.UtcDateTime, token));
                var replacementId = new string('F', 64);
                db.Rooms.Add(new RoomRecord
                {
                    RoomId = replacementId, Kind = RoomKind.Temporary, Name = "Substituta",
                    CreatedAtUtc = clock.Now.UtcDateTime, UpdatedAtUtc = clock.Now.UtcDateTime,
                    ExpiresAtUtc = clock.Now.UtcDateTime.AddHours(24), AccessCodeDigest = old.AccessCodeDigest
                });
                await db.SaveChangesAsync(token);
                Assert.Contains("[ROOM:expired]", (await other.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code, displayName = "Ana", expectedRoomId = oldId })).Error);
                Assert.Equal(replacementId, (await other.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                    new { code, displayName = "Ana" })).Result.GetProperty("roomId").GetString());
                Assert.Contains("[ROOM:validation]", (await other.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, original)).Error);
            }
        }
        finally
        {
            foreach (var client in clients) await client.DisposeAsync();
            foreach (var file in new[] { path, path + "-shm", path + "-wal" }) File.Delete(file);
        }

        CreateTemporaryRoomRequest Request(string name) =>
            new(name, "Ana", Convert.ToHexString(RandomNumberGenerator.GetBytes(32)), clock.Now.ToUnixTimeSeconds());
    }

    private static string Endpoint(WebApplication app) => app.Urls.Single().Replace("http://", "ws://");
    private static string Id(JsonElement room) => room.GetProperty("roomId").GetString()!;

    [Fact]
    public async Task SceneSeedIsValidatedAtomicAndBoundToTheOriginalCreation()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-seed-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        var failure = new AmbiguousEnvironment();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var token = timeout.Token;
        var objectId = Guid.NewGuid();
        var particleId = Guid.NewGuid();
        JsonElement Seed(string color = "#123456", string type = "box") => JsonSerializer.SerializeToElement(new
        {
            format = "laboratorio-webgl-3d-scene", schemaVersion = 1,
            scene = new
            {
                objects = new[] { new
                {
                    id = objectId, name = "Objeto importado", type, color, materialMode = "solid",
                    geometryParameters = new { width = 1.2 },
                    materialSettings = new { kind = "standard", textureId = "wood" },
                    position = new { x = 0, y = 4, z = 0 }, rotation = new { x = 0, y = 0, z = 0 },
                    scale = new { x = 1, y = 1, z = 1 }, animation = new { enabled = false, axis = "y", speed = 1 },
                    trajectory = (object?)null
                } },
                lighting = new { environment = new { gridVisible = false } },
                particles = new[] { new { id = particleId, type = "fountain", count = 50, seed = 11 } }
            }
        });
        var request = new CreateTemporaryRoomRequest("Importada", "Ana",
            Convert.ToHexString(RandomNumberGenerator.GetBytes(32)), clock.Now.ToUnixTimeSeconds(), Seed());
        JsonElement created;
        try
        {
            await using (var app = await StartHostAsync(path, clock, failure, token))
            {
                await using var client = await Client.ConnectAsync(Endpoint(app), "", token);
                await using var db = await app.Services.GetRequiredService<IDbContextFactory<RoomDbContext>>()
                    .CreateDbContextAsync(token);
                Assert.Contains("[ROOM:validation]", (await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version,
                    request with { Scene = Seed(type: "local-model") })).Error);
                Assert.Contains("[ROOM:validation]", (await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version,
                    request with { Scene = Seed(color: "https://invalid.test") })).Error);
                Assert.Empty(await db.Rooms.ToArrayAsync(token));
                failure.Armed = true;
                Assert.Contains("[ROOM:ambiguous]", (await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, request)).Error);
                Assert.Empty(await db.Rooms.ToArrayAsync(token));
                Assert.Empty(await db.RoomEntities.ToArrayAsync(token));
                failure.CreationCommit.Armed = true;
                Assert.Contains("[ROOM:ambiguous]", (await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, request)).Error);
                var retry = await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, request);
                Assert.Null(retry.Error);
                created = retry.Result;
                Assert.Single(await db.Rooms.ToArrayAsync(token));
                Assert.Single(await db.RoomEntities.ToArrayAsync(token));
                Assert.Contains("[ROOM:validation]", (await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version,
                    request with { Scene = Seed("#ffffff") })).Error);
                await client.CloseAsync();
                await app.StopAsync(token);
            }
            await using var restarted = await StartHostAsync(path, clock, new(), token);
            await using var resumed = await Client.ConnectAsync(Endpoint(restarted), "", token);
            await using var publicClient = await Client.ConnectAsync(Endpoint(restarted), "", token);
            var recovered = await resumed.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version, new
            {
                code = created.GetProperty("code").GetString(), displayName = "Ana", expectedRoomId = Id(created)
            });
            Assert.Null(recovered.Error);
            var snapshot = recovered.Result;
            Assert.Equal(objectId, snapshot.GetProperty("entities")[0].GetProperty("id").GetGuid());
            Assert.False(snapshot.GetProperty("lighting").GetProperty("settings").GetProperty("environment")
                .GetProperty("gridVisible").GetBoolean());
            Assert.Equal(11, snapshot.GetProperty("particles").GetProperty("effects")
                .GetProperty(particleId.ToString()).GetProperty("seed").GetInt32());
            Assert.Empty((await publicClient.Join("Pública")).Result.GetProperty("entities").EnumerateArray());
        }
        finally
        {
            foreach (var file in new[] { path, path + "-shm", path + "-wal" }) File.Delete(file);
        }
    }

    [Fact]
    public async Task LifeCycleRetainsCreationReplayAndPersistsVacancyAcrossRestarts()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-lifecycle-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        CreateTemporaryRoomRequest Request(string name) =>
            new(name, "Ana", Convert.ToHexString(RandomNumberGenerator.GetBytes(32)), clock.Now.ToUnixTimeSeconds());
        async Task<JsonElement> Create(Client client, CreateTemporaryRoomRequest request)
        {
            var response = await client.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, request);
            Assert.Null(response.Error);
            return response.Result;
        }
        Task<(JsonElement Result, string? Error)> Enter(Client client, JsonElement room, string name) =>
            client.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version, new
            {
                code = room.GetProperty("code").GetString(), displayName = name,
                expectedRoomId = room.GetProperty("roomId").GetString()
            });
        var initial = Request("Encerrada");
        JsonElement closed, vacant, interrupted, absolute;
        try
        {
            await using (var app = await StartHostAsync(path, clock, new(), token))
            {
                await using var owner = await Client.ConnectAsync(Endpoint(app), "", token);
                await using var peer = await Client.ConnectAsync(Endpoint(app), "", token);
                await using var publicClient = await Client.ConnectAsync(Endpoint(app), "", token);
                closed = await Create(owner, initial);
                vacant = await Create(owner, Request("Sem participantes"));
                interrupted = await Create(owner, Request("Parada abrupta"));
                absolute = await Create(owner, Request("Prazo absoluto"));
                Assert.Null((await publicClient.Join("Pública")).Error);
                Assert.Null((await Enter(owner, closed, "Ana")).Error);
                var joiningPeer = await Enter(peer, closed, "Bia");
                Assert.Null(joiningPeer.Error);
                var peerId = Assert.Single(joiningPeer.Result.GetProperty("participants").EnumerateArray(),
                    participant => participant.GetProperty("name").GetString() == "Bia").GetProperty("id").GetString()!;
                var manager = closed.GetProperty("managementCredential").GetString()!;
                Assert.Contains("[ROOM:validation]", (await peer.Invoke("CloseTemporaryRoom", Id(closed),
                    vacant.GetProperty("managementCredential").GetString()!)).Error);
                Assert.Contains("[ROOM:validation]", (await publicClient.Invoke("CloseTemporaryRoom",
                    CollaborationProtocol.RoomId, manager)).Error);
                var directory = app.Services.GetRequiredService<RoomDirectory>();
                var entity = new EntityDto(Guid.NewGuid().ToString(), "Última edição", "box", "#ff0000", "solid",
                    new(0, 1, 0), new(0, 0, 0), new(1, 1, 1), new(false, "y", 1));
                using (var use = directory.Existing(Id(closed))!)
                {
                    Task<(JsonElement Result, string? Error)> pendingClose;
                    await use.Room.Order.WaitAsync(token);
                    try
                    {
                        pendingClose = owner.Invoke("CloseTemporaryRoom", Id(closed), manager);
                        var publicReply = await publicClient.Join("Pública");
                        Assert.Null(publicReply.Error);
                        Assert.False(pendingClose.IsCompleted);
                        var confirmed = await use.Room.Persistence.CreateEntityAsync(peerId, new(Guid.NewGuid(), entity));
                        Assert.True(confirmed.Created);
                    }
                    finally { use.Room.Order.Release(); }
                    Assert.Null((await pendingClose).Error);
                }
                Assert.Equal("closed", (await peer.Event("TemporaryRoomEnded")).GetProperty("reason").GetString());
                Assert.Null((await owner.Invoke("CloseTemporaryRoom", Id(closed), manager)).Error);
                Assert.Contains("[ROOM:closed]", (await Enter(peer, closed, "Bia")).Error);
                Assert.Contains("[ROOM:closed]", (await owner.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, initial)).Error);
                var factory = app.Services.GetRequiredService<IDbContextFactory<RoomDbContext>>();
                await using var db = await factory.CreateDbContextAsync(token);
                Assert.True(await db.RoomEntities.AnyAsync(record => record.Id == entity.Id, token));
                Assert.False(await TemporaryRoomCleanup.DeleteExpiredAsync(db, Id(closed), clock.Now.UtcDateTime, token));

                Assert.Null((await Enter(peer, vacant, "Bia")).Error);
                Assert.Null(await db.Rooms.Where(room => room.RoomId == Id(vacant))
                    .Select(room => room.EmptySinceUtc).SingleAsync(token));
                clock.Now = clock.Now.AddHours(1);
                await peer.CloseAsync();
                var vacantSince = clock.Now.UtcDateTime;
                while (await db.Rooms.Where(room => room.RoomId == Id(vacant))
                    .Select(room => room.EmptySinceUtc).SingleAsync(token) != vacantSince)
                    await Task.Delay(10, token);

                // A null marker simulates a backend that stopped before writing its last departure.
                await db.Rooms.Where(room => room.RoomId == Id(interrupted))
                    .ExecuteUpdateAsync(update => update.SetProperty(room => room.EmptySinceUtc, (DateTime?)null), token);
                await owner.CloseAsync();
                await publicClient.CloseAsync();
                await app.StopAsync(token);
            }

            clock.Now = clock.Now.AddMinutes(59);
            var restartProbe = new AmbiguousEnvironment();
            await using var restarted = await StartHostAsync(path, clock, restartProbe, token);
            await using var returning = await Client.ConnectAsync(Endpoint(restarted), "", token);
            await using var recovery = await Client.ConnectAsync(Endpoint(restarted), "", token);
            await using var expiry = await Client.ConnectAsync(Endpoint(restarted), "", token);
            var factoryAfter = restarted.Services.GetRequiredService<IDbContextFactory<RoomDbContext>>();
            await using var after = await factoryAfter.CreateDbContextAsync(token);
            Assert.Equal(clock.Now.UtcDateTime.AddMinutes(-59),
                await after.Rooms.Where(room => room.RoomId == Id(vacant)).Select(room => room.EmptySinceUtc).SingleAsync(token));
            Assert.Null((await Enter(returning, vacant, "Voltou")).Error);
            Assert.Null((await Enter(recovery, interrupted, "Recuperou")).Error);
            Assert.Null((await Enter(expiry, absolute, "Ativa")).Error);
            Assert.Null(await after.Rooms.Where(room => room.RoomId == Id(vacant)).Select(room => room.EmptySinceUtc).SingleAsync(token));
            var storageCleanup = ActivatorUtilities.CreateInstance<RoomStorageCleanup>(restarted.Services);
            await storageCleanup.CleanBatchAsync(token);
            Assert.False(await after.Rooms.AnyAsync(room => room.RoomId == Id(closed), token));
            Assert.False(await TemporaryRoomCleanup.DeleteExpiredAsync(after, Id(closed), clock.Now.UtcDateTime, token));
            Assert.Contains("[ROOM:validation]", (await returning.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, initial)).Error);
            clock.Now = clock.Now.AddMinutes(2);
            Assert.Null((await returning.Invoke("RenewEditLock", "absent")).Error);
            await returning.CloseAsync();
            var nowEmpty = clock.Now.UtcDateTime;
            while (await after.Rooms.Where(room => room.RoomId == Id(vacant))
                .Select(room => room.EmptySinceUtc).SingleAsync(token) != nowEmpty)
                await Task.Delay(10, token);
            clock.Now = clock.Now.AddHours(2);
            await using var late = await Client.ConnectAsync(Endpoint(restarted), "", token);
            Assert.Contains("[ROOM:expired]", (await Enter(late, vacant, "Atrasada")).Error);
            Assert.True(await TemporaryRoomCleanup.DeleteExpiredAsync(after, Id(vacant), clock.Now.UtcDateTime, token));

            restartProbe.Reads.RoomToBlock = Id(absolute);
            restartProbe.Armed = true;
            var environment = new EnvironmentCommandDto("empty-scene", "replace", Guid.NewGuid(), 1,
                absolute.GetProperty("managementCredential").GetString());
            Assert.Contains("[ROOM:ambiguous]", (await expiry.Invoke("ApplyEnvironment", environment)).Error);
            await restartProbe.Reads.Reconciling.Task.WaitAsync(token);
            var racingJoin = Enter(late, absolute, "Ingresso concorrente");
            clock.Now = clock.Now.AddHours(21);
            restartProbe.Reads.Resume.TrySetResult();
            Assert.Contains("[ROOM:expired]", (await racingJoin).Error);
            var directoryAfter = restarted.Services.GetRequiredService<RoomDirectory>();
            using (var use = directoryAfter.Existing(Id(absolute))!)
            {
                await use.Room.Order.WaitAsync(token);
                use.Room.Order.Release();
            }
            var sweeper = ActivatorUtilities.CreateInstance<LockLeaseCleanupService>(restarted.Services);
            var readsBefore = restartProbe.Reads.TotalReads;
            await sweeper.SweepOnceAsync(token);
            Assert.Equal("expired", (await expiry.Event("TemporaryRoomEnded")).GetProperty("reason").GetString());
            Assert.Equal(readsBefore, restartProbe.Reads.TotalReads);
            Assert.True(await after.Rooms.AnyAsync(room => room.RoomId == CollaborationProtocol.RoomId, token));
        }
        finally
        {
            foreach (var file in new[] { path, path + "-shm", path + "-wal" }) File.Delete(file);
        }
    }

    [Fact]
    public async Task ObjectCapacityIsReportedThroughSignalRWithoutPreventingRejoin()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-capacity-{Guid.NewGuid():N}.db");
        try
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(30));
            var token = timeout.Token;
            await using var app = await StartHostAsync(path, new TestClock(), new AmbiguousEnvironment(), token);
            var address = app.Urls.Single().Replace("http://", "ws://");
            await using var client = await Client.ConnectAsync(address, "", token);
            var entities = Enumerable.Range(0, RoomLimits.Entities).Select(index => NewEntity($"Objeto {index}")).ToArray();
            var joined = await client.Invoke("JoinRoom", "Ana", CollaborationProtocol.Version, entities, Array.Empty<InitialCreationDto>());
            Assert.Null(joined.Error);
            Assert.Equal(RoomLimits.Entities, joined.Result.GetProperty("entities").GetArrayLength());

            var rejected = await client.Invoke("CreateEntity", new EntityCreationDto(Guid.NewGuid(), NewEntity("Excedente")));
            Assert.Contains("[ROOM:capacity]", rejected.Error);
            var recovered = await client.Join("Ana");
            Assert.Null(recovered.Error);
            Assert.Equal(RoomLimits.Entities, recovered.Result.GetProperty("entities").GetArrayLength());
        }
        finally
        {
            File.Delete(path);
        }
    }

    [Fact]
    public async Task SignalRIsolatesSnapshotsCommandsAndEventsBetweenAdmittedRooms()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-room-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        var failure = new AmbiguousEnvironment();
        try
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(30));
            var token = timeout.Token;
            await using var app = await StartHostAsync(path, clock, failure, token);
            var factory = app.Services.GetRequiredService<IDbContextFactory<RoomDbContext>>();
            await using (var db = await factory.CreateDbContextAsync(token))
            {
                var now = clock.GetUtcNow().UtcDateTime;
                db.Rooms.AddRange(Temporary(OtherRoom, now.AddHours(1)), Temporary(ExpiredRoom, now));
                await db.SaveChangesAsync(token);
            }

            var rooms = app.Services.GetRequiredService<RoomDirectory>();
            Assert.Empty(rooms.RoomIds());
            var address = app.Urls.Single().Replace("http://", "ws://");
            await using var publicClient = await Client.ConnectAsync(address, "", token);
            await using var first = await Client.ConnectAsync(address, OtherRoom, token);
            await using var second = await Client.ConnectAsync(address, OtherRoom, token);
            await using var expired = await Client.ConnectAsync(address, ExpiredRoom, token);
            await using var missing = await Client.ConnectAsync(address, "ausente", token);

            Assert.Contains("[ROOM:validation]", (await publicClient.Invoke("AcquireEditLock", "unknown")).Error);
            var publicSnapshot = (await publicClient.Join("Pública")).Result;
            Assert.Equal(CollaborationProtocol.RoomId, publicSnapshot.GetProperty("roomId").GetString());
            var joined = await Task.WhenAll(first.Join("Primeiro"), second.Join("Segundo"));
            Assert.All(joined, result => Assert.Equal(OtherRoom, result.Result.GetProperty("roomId").GetString()));
            Assert.Equal(2, joined.Max(result => result.Result.GetProperty("participants").GetArrayLength()));
            Assert.Equal(1, failure.Reads.TemporaryRoomReads);
            Assert.Contains("[ROOM:expired]", (await expired.Join("Vencida")).Error);
            Assert.Contains("[ROOM:expired]", (await missing.Join("Ausente")).Error);
            Assert.Contains("[ROOM:validation]", (await expired.Invoke("CreateEntity", new { })).Error);

            using (var publicUse = rooms.Existing(CollaborationProtocol.RoomId)!)
            using (var otherUse = rooms.Existing(OtherRoom)!)
            {
                Assert.NotSame(publicUse.Room.Order, otherUse.Room.Order);
                using var simultaneous = rooms.Open(OtherRoom);
                Assert.Same(otherUse.Room.Load, simultaneous.Room.Load);
                await publicUse.Room.Order.WaitAsync(token);
                try
                {
                    // A busy public room cannot block a command in the temporary room.
                    Assert.False((await first.Invoke("RenewEditLock", "unknown")).Result.GetBoolean());
                }
                finally { publicUse.Room.Order.Release(); }
            }

            var id = Guid.NewGuid().ToString();
            var operation = Guid.NewGuid();
            EntityDto Entity(string name) => new(id, name, "box", "#ff0000", "solid",
                new(0, 1, 0), new(0, 0, 0), new(1, 1, 1), new(false, "y", 1));
            Assert.Equal("created", (await publicClient.Invoke("CreateEntity",
                new EntityCreationDto(operation, Entity("Objeto público")))).Result.GetProperty("status").GetString());
            Assert.False((await first.Invoke("AcquireEditLock", id)).Result.GetProperty("granted").GetBoolean());
            Assert.Equal("created", (await first.Invoke("CreateEntity",
                new EntityCreationDto(operation, Entity("Objeto temporário")))).Result.GetProperty("status").GetString());
            Assert.True((await publicClient.Invoke("AcquireEditLock", id)).Result.GetProperty("granted").GetBoolean());
            Assert.True((await first.Invoke("AcquireEditLock", id)).Result.GetProperty("granted").GetBoolean());
            Assert.False((await second.Invoke("AcquireEditLock", id)).Result.GetProperty("granted").GetBoolean());
            await first.Invoke("ReleaseEditLock", id);
            await publicClient.Invoke("ReleaseEditLock", id);
            Assert.Equal("Objeto temporário", (await second.Join("Segundo")).Result.GetProperty("entities")[0]
                .GetProperty("name").GetString());
            Assert.DoesNotContain(second.Events, item => item.GetProperty("target").GetString() == "EntityUpserted" &&
                item.GetProperty("arguments")[0].GetProperty("name").GetString() == "Objeto público");

            Assert.Null((await first.Invoke("UpdateLighting", "directional", new { intensity = 4 })).Error);
            var particleId = Guid.NewGuid().ToString();
            Assert.Null((await first.Invoke("UpdateParticles", new
            {
                operation = "add", id = particleId, patch = new { type = "fountain", count = 12 }
            })).Error);
            var settings = (await second.Join("Segundo")).Result;
            Assert.Equal(1, settings.GetProperty("lighting").GetProperty("revision").GetInt64());
            Assert.True(settings.GetProperty("particles").GetProperty("effects").TryGetProperty(particleId, out _));
            var publicSettings = (await publicClient.Join("Pública")).Result;
            Assert.Equal(0, publicSettings.GetProperty("lighting").GetProperty("revision").GetInt64());
            Assert.Empty(publicSettings.GetProperty("particles").GetProperty("effects").EnumerateObject());

            var environment = new EnvironmentCommandDto("empty-scene", "replace", operation, 1);
            Assert.Contains("[ROOM:validation]", (await first.Invoke("ApplyEnvironment", environment)).Error);
            var managed = environment with { ManagementCredential = ManagementCredential };
            failure.Armed = true;
            Assert.Contains("[ROOM:ambiguous]", (await first.Invoke("ApplyEnvironment", managed)).Error);
            await failure.Reads.Reconciling.Task.WaitAsync(token);
            try
            {
                Assert.Single((await publicClient.Join("Pública")).Result.GetProperty("entities").EnumerateArray());
            }
            finally { failure.Reads.Resume.TrySetResult(); }
            Assert.Null((await second.Join("Segundo")).Error);
            Assert.Contains(second.Events, item => item.GetProperty("target").GetString() == "EnvironmentReconciled");
            Assert.DoesNotContain(publicClient.Events, item =>
                item.GetProperty("target").GetString() is "EnvironmentApplied" or "EnvironmentReconciled");
            Assert.Null((await publicClient.Invoke("ApplyEnvironment", environment)).Error);

            RoomContext original;
            using (var active = rooms.Existing(OtherRoom)!)
            {
                original = active.Room;
                clock.Now = clock.Now.AddMinutes(6);
                rooms.EvictIdle();
                Assert.Contains(OtherRoom, rooms.RoomIds());
            }
            await first.CloseAsync();
            await second.CloseAsync();
            while (rooms.IsAdmitted(first.ConnectionId) || rooms.IsAdmitted(second.ConnectionId) || original.Users != 0)
                await Task.Delay(10, token);
            clock.Now = clock.Now.AddMinutes(6);
            rooms.EvictIdle();
            Assert.DoesNotContain(OtherRoom, rooms.RoomIds());
            await using var reloaded = await Client.ConnectAsync(address, OtherRoom, token);
            Assert.Empty((await reloaded.Join("Reaberta")).Result.GetProperty("entities").EnumerateArray());
            Assert.Empty((await reloaded.Invoke("ApplyEnvironment", managed)).Result.EnumerateArray());
            await reloaded.CloseAsync();
            await publicClient.CloseAsync();
            await expired.CloseAsync();
            await missing.CloseAsync();
            await app.StopAsync(token);

            await using var restarted = await StartHostAsync(path, clock, failure, token);
            var restartAddress = restarted.Urls.Single().Replace("http://", "ws://");
            await using var restoredPublic = await Client.ConnectAsync(restartAddress, "", token);
            await using var restoredTemporary = await Client.ConnectAsync(restartAddress, OtherRoom, token);
            Assert.Empty((await restoredPublic.Join("Pública")).Result.GetProperty("entities").EnumerateArray());
            Assert.Empty((await restoredTemporary.Join("Temporária")).Result.GetProperty("entities").EnumerateArray());
            Assert.Equal("alreadyDeleted", (await restoredTemporary.Invoke("CreateEntity",
                new EntityCreationDto(operation, Entity("Objeto temporário")))).Result.GetProperty("status").GetString());
            Assert.Equal("alreadyDeleted", (await restoredPublic.Invoke("CreateEntity",
                new EntityCreationDto(operation, Entity("Objeto público")))).Result.GetProperty("status").GetString());
            clock.Now = clock.Now.AddHours(2);
            Assert.Contains("[ROOM:expired]", (await restoredTemporary.Invoke("RenewEditLock", id)).Error);
            Assert.Null((await restoredPublic.Join("Pública")).Error);
            await using var verification = await restarted.Services.GetRequiredService<IDbContextFactory<RoomDbContext>>()
                .CreateDbContextAsync(token);
            Assert.Equal(2, await verification.EntityCreationReceipts.CountAsync(token));
            Assert.Equal(2, await verification.EnvironmentReceipts.CountAsync(token));
        }
        finally
        {
            foreach (var file in new[] { path, path + "-shm", path + "-wal" }) File.Delete(file);
        }
    }

    private static async Task<WebApplication> StartHostAsync(string path, TestClock clock,
        AmbiguousEnvironment failure, CancellationToken token, bool enabled = true, int participantCapacity = 30,
        string? key = null, bool allowNewRooms = true, int publicReserve = 0, int roomCapacity = 10,
        bool chat = false, bool enforceLimits = false, int connectionCapacity = 40)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders();
        builder.Services.AddSingleton<TimeProvider>(clock);
        builder.Services.AddSingleton(new CollaborationCapacity { Participants = participantCapacity,
            PublicParticipantReserve = publicReserve, Connections = connectionCapacity });
        builder.Services.AddSingleton<CollaborationLimits>();
        builder.Services.AddSingleton(new ChatOptions { Enabled = chat });
        builder.Services.AddSingleton<ChatService>();
        builder.Configuration["TemporaryRooms:Key"] = key ?? Convert.ToBase64String(TestKey);
        builder.Services.AddSingleton(new TemporaryRoomOptions { Enabled = enabled, AllowNewRooms = allowNewRooms, Rooms = roomCapacity });
        builder.Services.AddSingleton<TemporaryRooms>();
        builder.Services.AddDbContextFactory<RoomDbContext>(options =>
            options.UseSqlite($"Data Source={path};Pooling=False")
                .AddInterceptors(failure, failure.Reads, failure.CreationCommit));
        builder.Services.AddSingleton(sp => new RoomPersistenceProvider(
            sp.GetRequiredService<IDbContextFactory<RoomDbContext>>(), true,
            sp.GetRequiredService<ILogger<RoomPersistenceProvider>>()));
        builder.Services.AddHostedService(sp => sp.GetRequiredService<RoomPersistenceProvider>());
        builder.Services.AddSingleton<RoomDirectory>();
        builder.Services.AddSignalR(options =>
        {
            if (enforceLimits) options.AddFilter<CollaborationLimitFilter>();
            options.AddFilter<RoomInvocationOrder>();
            options.AddFilter<TestAdmission>();
        });
        var app = builder.Build();
        app.MapHub<LaboratoryHub>("/hub");
        try
        {
            await app.StartAsync(token);
            while (!app.Services.GetRequiredService<RoomPersistenceProvider>().IsReady)
                await Task.Delay(10, token);
            return app;
        }
        catch
        {
            await app.DisposeAsync();
            throw;
        }
    }

    private static RoomRecord Temporary(string id, DateTime expiresAt) => new()
    {
        RoomId = id, Kind = RoomKind.Temporary, ExpiresAtUtc = expiresAt,
        CreatedAtUtc = expiresAt.AddHours(-1), UpdatedAtUtc = expiresAt.AddHours(-1),
        ManagementCredentialDigest = SHA256.HashData(Convert.FromHexString(ManagementCredential))
    };

    private class TestClock : TimeProvider
    {
        internal DateTimeOffset Now = new(2026, 12, 2, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class AmbiguousEnvironment : SaveChangesInterceptor
    {
        internal bool Armed;
        internal AmbiguousRead Reads { get; } = new();
        internal RoomCreationCommit CreationCommit { get; } = new();

        public override ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData eventData, int result,
            CancellationToken cancellationToken = default)
        {
            if (!Armed) return ValueTask.FromResult(result);
            Armed = false;
            Reads.FailVerification = true;
            throw new TimeoutException("Confirmation deliberately lost after commit.");
        }
    }

    private sealed class RoomCreationCommit : DbTransactionInterceptor
    {
        internal volatile bool Armed;

        public override Task TransactionCommittedAsync(DbTransaction transaction, TransactionEndEventData eventData,
            CancellationToken cancellationToken = default)
        {
            if (Armed)
            {
                Armed = false;
                throw new TimeoutException("Confirmation deliberately lost after room creation commit.");
            }
            return Task.CompletedTask;
        }
    }

    private sealed class AmbiguousRead : DbCommandInterceptor
    {
        internal string RoomToBlock = OtherRoom;
        internal int TemporaryRoomReads;
        internal int TotalReads;
        internal int NonQueries;
        internal volatile bool HoldChatRoomClose;
        internal TaskCompletionSource ChatRoomClosing { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        internal TaskCompletionSource AllowChatRoomClose { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        internal volatile bool FailVerification;
        private volatile bool _waitForReconciliation;
        internal TaskCompletionSource Reconciling { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        internal TaskCompletionSource Resume { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public override async ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(DbCommand command,
            CommandEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref NonQueries);
            if (HoldChatRoomClose && command.CommandText.StartsWith("UPDATE", StringComparison.Ordinal) &&
                command.CommandText.Contains("SET \"ClosedAtUtc\""))
            {
                ChatRoomClosing.TrySetResult();
                await AllowChatRoomClose.Task.WaitAsync(cancellationToken);
            }
            return result;
        }

        public override async ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command,
            CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref TotalReads);
            if (FailVerification && command.CommandText.Contains("RoomEnvironmentReceipts") &&
                command.CommandText.StartsWith("SELECT", StringComparison.Ordinal))
            {
                FailVerification = false;
                _waitForReconciliation = true;
                throw new TimeoutException("Verification deliberately unavailable.");
            }
            if ((command.CommandText.Contains("FROM \"Rooms\"") ||
                command.CommandText.Contains("FROM [Rooms]")) &&
                command.Parameters.Cast<DbParameter>().Any(parameter => Equals(parameter.Value, RoomToBlock)))
            {
                Interlocked.Increment(ref TemporaryRoomReads);
                if (_waitForReconciliation)
                {
                    _waitForReconciliation = false;
                    Reconciling.TrySetResult();
                    await Resume.Task.WaitAsync(cancellationToken);
                }
            }
            return result;
        }
    }

    // This filter is registered exclusively by the loopback test host.
    private sealed class TestAdmission : IHubFilter
    {
        public async ValueTask<object?> InvokeMethodAsync(HubInvocationContext context,
            Func<HubInvocationContext, ValueTask<object?>> next)
        {
            var room = context.Context.GetHttpContext()?.Request.Query["testRoom"].ToString();
            if (context.HubMethodName != nameof(LaboratoryHub.JoinRoom) || string.IsNullOrEmpty(room))
                return await next(context);
            return await ((LaboratoryHub)context.Hub).JoinAdmittedRoomAsync(
                room, (string)context.HubMethodArguments[0]!, CollaborationProtocol.Version, []);
        }
    }

    private sealed class Client(ClientWebSocket socket, CancellationToken token) : IAsyncDisposable
    {
        private readonly Queue<string> _messages = new();
        private int _invocation;
        internal List<JsonElement> Events { get; } = [];
        internal Dictionary<Guid, Guid> ChatGenerations { get; } = new();
        internal string ConnectionId { get; private set; } = "";
        private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

        internal static async Task<Client> ConnectAsync(string address, string room, CancellationToken token)
        {
            var socket = new ClientWebSocket();
            try
            {
                await socket.ConnectAsync(new Uri($"{address}/hub?testRoom={room}"), token);
                var client = new Client(socket, token);
                await client.Send(new { protocol = "json", version = 1 });
                Assert.Empty((await client.Receive()).EnumerateObject());
                return client;
            }
            catch { socket.Dispose(); throw; }
        }

        internal async Task<(JsonElement Result, string? Error)> Join(string name)
        {
            var response = await Invoke("JoinRoom", name, CollaborationProtocol.Version, Array.Empty<EntityDto>(), Array.Empty<InitialCreationDto>());
            if (response.Error is null)
                ConnectionId = response.Result.GetProperty("participants").EnumerateArray()
                    .Single(item => item.GetProperty("name").GetString() == name).GetProperty("id").GetString()!;
            return response;
        }

        internal async Task<(JsonElement Result, string? Error)> Invoke(string target, params object[] arguments)
        {
            var invocationId = (++_invocation).ToString();
            await Send(new { type = 1, invocationId, target, arguments });
            while (true)
            {
                var message = await Receive();
                var type = message.GetProperty("type").GetInt32();
                if (type == 1) Events.Add(message);
                if (type == 7) throw new InvalidOperationException(message.ToString());
                if (type != 3 || message.GetProperty("invocationId").GetString() != invocationId) continue;
                return (message.TryGetProperty("result", out var result) ? result : default,
                    message.TryGetProperty("error", out var error) ? error.GetString() : null);
            }
        }

        internal Task SendWithoutReadingConfirmation(string target, params object[] arguments) =>
            Send(new { type = 1, invocationId = (++_invocation).ToString(), target, arguments });

        internal async Task<JsonElement> Event(string target)
        {
            var queued = Events.Find(item => item.GetProperty("target").GetString() == target);
            if (queued.ValueKind != JsonValueKind.Undefined) return queued.GetProperty("arguments")[0];
            while (true)
            {
                var message = await Receive();
                if (message.GetProperty("type").GetInt32() == 1 &&
                    message.GetProperty("target").GetString() == target) return message.GetProperty("arguments")[0];
            }
        }

        private Task Send(object value) => socket.SendAsync(
            new ArraySegment<byte>(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(value, JsonOptions) + '\u001e')),
            WebSocketMessageType.Text, true, token);

        private async Task<JsonElement> Receive()
        {
            while (_messages.Count == 0)
            {
                var buffer = new byte[4096];
                using var payload = new MemoryStream();
                WebSocketReceiveResult frame;
                do
                {
                    frame = await socket.ReceiveAsync(new ArraySegment<byte>(buffer), token);
                    Assert.Equal(WebSocketMessageType.Text, frame.MessageType);
                    payload.Write(buffer, 0, frame.Count);
                } while (!frame.EndOfMessage);
                foreach (var message in Encoding.UTF8.GetString(payload.ToArray()).Split('\u001e',
                    StringSplitOptions.RemoveEmptyEntries)) _messages.Enqueue(message);
            }
            using var document = JsonDocument.Parse(_messages.Dequeue());
            return document.RootElement.Clone();
        }

        public async ValueTask DisposeAsync()
        {
            using (socket) await CloseAsync();
        }

        internal async Task CloseAsync()
        {
            if (socket.State == WebSocketState.Open && !token.IsCancellationRequested)
                await socket.CloseAsync(WebSocketCloseStatus.NormalClosure, null, token);
        }
    }
}
