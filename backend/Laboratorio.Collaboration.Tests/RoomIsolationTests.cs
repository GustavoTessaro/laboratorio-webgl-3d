using System.Net.WebSockets;
using System.Data.Common;
using System.Text;
using System.Text.Json;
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

public sealed class RoomIsolationTests
{
    private const string OtherRoom = "temporaria-de-teste";
    private const string ExpiredRoom = "temporaria-vencida";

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
            Assert.Contains("[ROOM:validation]", (await expired.Join("Vencida")).Error);
            Assert.Contains("[ROOM:validation]", (await missing.Join("Ausente")).Error);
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
            failure.Armed = true;
            Assert.Contains("[ROOM:ambiguous]", (await first.Invoke("ApplyEnvironment", environment)).Error);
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
            Assert.Empty((await reloaded.Invoke("ApplyEnvironment", environment)).Result.EnumerateArray());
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
            Assert.Contains("[ROOM:validation]", (await restoredTemporary.Invoke("RenewEditLock", id)).Error);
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
        AmbiguousEnvironment failure, CancellationToken token)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders();
        builder.Services.AddSingleton<TimeProvider>(clock);
        builder.Services.AddSingleton(new CollaborationCapacity());
        builder.Services.AddDbContextFactory<RoomDbContext>(options =>
            options.UseSqlite($"Data Source={path};Pooling=False")
                .AddInterceptors(failure, failure.Reads));
        builder.Services.AddSingleton(sp => new RoomPersistenceProvider(
            sp.GetRequiredService<IDbContextFactory<RoomDbContext>>(), true,
            sp.GetRequiredService<ILogger<RoomPersistenceProvider>>()));
        builder.Services.AddHostedService(sp => sp.GetRequiredService<RoomPersistenceProvider>());
        builder.Services.AddSingleton<RoomDirectory>();
        builder.Services.AddSignalR(options =>
        {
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
        CreatedAtUtc = expiresAt.AddHours(-1), UpdatedAtUtc = expiresAt.AddHours(-1)
    };

    private sealed class TestClock : TimeProvider
    {
        internal DateTimeOffset Now = new(2026, 12, 2, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class AmbiguousEnvironment : SaveChangesInterceptor
    {
        internal bool Armed;
        internal AmbiguousRead Reads { get; } = new();

        public override ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData eventData, int result,
            CancellationToken cancellationToken = default)
        {
            if (!Armed) return ValueTask.FromResult(result);
            Armed = false;
            Reads.FailVerification = true;
            throw new TimeoutException("Confirmation deliberately lost after commit.");
        }
    }

    private sealed class AmbiguousRead : DbCommandInterceptor
    {
        internal int TemporaryRoomReads;
        internal volatile bool FailVerification;
        private volatile bool _waitForReconciliation;
        internal TaskCompletionSource Reconciling { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        internal TaskCompletionSource Resume { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public override async ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command,
            CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
        {
            if (FailVerification && command.CommandText.Contains("RoomEnvironmentReceipts") &&
                command.CommandText.StartsWith("SELECT", StringComparison.Ordinal))
            {
                FailVerification = false;
                _waitForReconciliation = true;
                throw new TimeoutException("Verification deliberately unavailable.");
            }
            if ((command.CommandText.Contains("FROM \"Rooms\"") ||
                command.CommandText.Contains("FROM [Rooms]")) &&
                command.Parameters.Cast<DbParameter>().Any(parameter => Equals(parameter.Value, OtherRoom)))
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
