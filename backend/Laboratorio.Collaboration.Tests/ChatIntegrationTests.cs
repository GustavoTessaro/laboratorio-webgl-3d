using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Services;

namespace Laboratorio.Collaboration.Tests;

public sealed partial class RoomIsolationTests
{
    [Fact]
    public async Task ChatRemainsOptInAndDoesNotGrantSceneAdmission()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-chat-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        try
        {
            await using (var disabled = await StartHostAsync(path, clock, new(), timeout.Token, enforceLimits: true))
            {
                await using var client = await Client.ConnectAsync(Endpoint(disabled), "", timeout.Token);
                Assert.Contains("[CHAT:disabled]", (await client.Invoke("JoinGlobalChat", "Ana", null!)).Error);
                Assert.Null((await client.Join("Cliente protocolo 13")).Error);
            }
            var probe = new AmbiguousEnvironment();
            await using var host = await StartHostAsync(path, clock, probe, timeout.Token,
                chat: true, enforceLimits: true, participantCapacity: 1);
            await using var chatOnly = await Client.ConnectAsync(Endpoint(host), "", timeout.Token);
            await using var scene = await Client.ConnectAsync(Endpoint(host), "", timeout.Token);
            var sqlBefore = Volatile.Read(ref probe.Reads.TotalReads);
            var writesBefore = Volatile.Read(ref probe.Reads.NonQueries);
            Assert.Contains("[CHAT:validation]", (await chatOnly.Invoke("JoinGlobalChat", "A\u0001na", null!)).Error);
            var global = await Subscribe(chatOnly, "JoinGlobalChat", "Ana", null!);
            Assert.Contains("[ROOM:validation]", (await chatOnly.Invoke("JoinRoomChat", [null!])).Error);
            Assert.Contains("[ROOM:validation]", (await chatOnly.Invoke("AcquireEditLock", "entity")).Error);
            var request = new ChatSendRequest(ChatScope.Global, global, Guid.CreateVersion7(clock.Now), "<b>texto</b>\nsegunda linha", chatOnly.ChatGenerations[global]);
            Assert.Null((await chatOnly.Invoke("SendChatMessage", request)).Error);
            Assert.Equal(request.Text, (await chatOnly.Event("ChatMessageReceived")).GetProperty("data").GetProperty("text").GetString());
            Assert.Null((await chatOnly.Invoke("GetChatHistory", ChatScope.Global, global, null!)).Error);
            Assert.Equal(sqlBefore, Volatile.Read(ref probe.Reads.TotalReads));
            Assert.Equal(writesBefore, Volatile.Read(ref probe.Reads.NonQueries));
            Assert.Null((await scene.Join("Bruno")).Error);
            var sceneGlobal = await Subscribe(scene, "JoinGlobalChat", "Bruno", null!);
            var publicRoom = await Subscribe(scene, "JoinRoomChat", [null!]);
            Assert.Contains("[CHAT:subscription]", (await scene.Invoke("GetChatHistory", ChatScope.Room, global, null!)).Error);
            Assert.Contains("[CHAT:validation]", (await scene.Invoke("GetChatHistory", 50, global, null!)).Error);
            Assert.Null((await scene.Invoke("SendChatMessage",
                new ChatSendRequest(ChatScope.Room, publicRoom, Guid.CreateVersion7(clock.Now), "pública", scene.ChatGenerations[publicRoom]))).Error);
            Assert.Equal("Bruno", (await scene.Event("ChatMessageReceived")).GetProperty("data").GetProperty("displayName").GetString());
            Assert.Null((await scene.Invoke("LeaveRoom")).Error);
            Assert.Equal("left", (await scene.Event("ChatChannelInvalidated")).GetProperty("data").GetProperty("reason").GetString());
            Assert.Null((await scene.Invoke("GetChatHistory", ChatScope.Global, sceneGlobal, null!)).Error);
            Assert.Null((await chatOnly.Invoke("LeaveChat", ChatScope.Global, global)).Error);
            Assert.Contains("[CHAT:subscription]", (await chatOnly.Invoke("SendChatMessage", request)).Error);
            Assert.Null((await chatOnly.Join("Ana")).Error);
        }
        finally { File.Delete(path); }
    }

    [Fact]
    public async Task ClosingRoomRejectsConcurrentSendsAndNewChatSubscriptions()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-chat-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        var probe = new AmbiguousEnvironment();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        try
        {
            await using var host = await StartHostAsync(path, clock, probe, token, chat: true, enforceLimits: true);
            await using var creator = await Client.ConnectAsync(Endpoint(host), "", token);
            await using var writer = await Client.ConnectAsync(Endpoint(host), "", token);
            await using var reader = await Client.ConnectAsync(Endpoint(host), "", token);
            var setup = await creator.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, NewRequest(clock, "Fechamento"));
            var room = setup.Result.GetProperty("roomId").GetString()!;
            var code = setup.Result.GetProperty("code").GetString()!;
            foreach (var (client, name) in new[] { (creator, "Ana"), (writer, "Bia"), (reader, "Caio") })
                Assert.Null((await client.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version, new JoinTemporaryRoomRequest(code, name))).Error);
            var subscribed = await Subscribe(writer, "JoinRoomChat", [null!]);
            var global = await Subscribe(reader, "JoinGlobalChat", "Caio", null!);
            probe.Reads.HoldChatRoomClose = true;
            try
            {
                var closing = creator.Invoke("CloseTemporaryRoom", room, setup.Result.GetProperty("managementCredential").GetString()!);
                await probe.Reads.ChatRoomClosing.Task.WaitAsync(token);
                var outgoing = writer.Invoke("SendChatMessage", new ChatSendRequest(ChatScope.Room, subscribed,
                    Guid.CreateVersion7(clock.Now), "envio concorrente", writer.ChatGenerations[subscribed]));
                Assert.Null((await reader.Invoke("SendChatMessage", new ChatSendRequest(ChatScope.Global, global,
                    Guid.CreateVersion7(clock.Now), "canal independente", reader.ChatGenerations[global]))).Error);
                var joining = reader.Invoke("JoinRoomChat", [null!]);
                probe.Reads.AllowChatRoomClose.TrySetResult();
                Assert.Null((await closing).Error);
                Assert.Contains("[ROOM:", (await outgoing).Error);
                Assert.Contains("[ROOM:", (await joining).Error);
                Assert.Equal("closed", (await writer.Event("ChatChannelInvalidated")).GetProperty("data").GetProperty("reason").GetString());
            }
            finally { probe.Reads.AllowChatRoomClose.TrySetResult(); }
        }
        finally { File.Delete(path); }
    }

    [Fact]
    public async Task ChatReconnectDeduplicatesAfterCommitWithoutReadingTheOriginalConfirmation()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-chat-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        try
        {
            await using var host = await StartHostAsync(path, clock, new(), token, chat: true, enforceLimits: true);
            await using var sender = await Client.ConnectAsync(Endpoint(host), "", token);
            await using var observer = await Client.ConnectAsync(Endpoint(host), "", token);
            var sentBy = await Subscribe(sender, "JoinGlobalChat", "Ana", null!);
            var watchedBy = await Subscribe(observer, "JoinGlobalChat", "Bia", null!);
            var request = new ChatSendRequest(ChatScope.Global, sentBy, Guid.CreateVersion7(clock.Now),
                "entrega antes da confirmação", sender.ChatGenerations[sentBy]);
            await sender.SendWithoutReadingConfirmation("SendChatMessage", request);
            var message = (await observer.Event("ChatMessageReceived")).GetProperty("data");
            Assert.Equal(request.MessageId, message.GetProperty("id").GetGuid());
            await sender.CloseAsync();

            await using var resumed = await Client.ConnectAsync(Endpoint(host), "", token);
            var resumedId = await Subscribe(resumed, "JoinGlobalChat", "Ana", new ChatCursor(request.Generation, 0));
            var replay = await resumed.Invoke("SendChatMessage", request with { SubscriptionId = resumedId });
            Assert.Null(replay.Error);
            Assert.True(replay.Result.GetProperty("duplicate").GetBoolean());
            Assert.Equal(1, replay.Result.GetProperty("sequence").GetInt64());
            var history = await observer.Invoke("GetChatHistory", ChatScope.Global, watchedBy, null!);
            Assert.Single(history.Result.GetProperty("messages").EnumerateArray());
        }
        finally { File.Delete(path); }
    }

    [Fact]
    public async Task AutomaticRetentionEmitsBoundaryWithoutAHistoryRead()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-chat-{Guid.NewGuid():N}.db");
        var clock = new ChatClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        try
        {
            await using var host = await StartHostAsync(path, clock, new(), token, chat: true, enforceLimits: true);
            await using var client = await Client.ConnectAsync(Endpoint(host), "", token);
            var id = await Subscribe(client, "JoinGlobalChat", "Ana", null!);
            var request = new ChatSendRequest(ChatScope.Global, id, Guid.CreateVersion7(clock.Now), "Expiração", client.ChatGenerations[id]);
            Assert.Null((await client.Invoke("SendChatMessage", request)).Error);
            var start = clock.Now;
            clock.RunDue(start.AddMinutes(10));
            var replay = await client.Invoke("SendChatMessage", request);
            Assert.True(replay.Result.GetProperty("duplicate").GetBoolean());
            Assert.False(clock.RunDue(start.AddHours(24).AddTicks(-1)));
            Assert.True(clock.RunDue(start.AddHours(24)));
            var eventData = (await client.Event("ChatRetentionAdvanced")).GetProperty("data");
            Assert.Equal(2, eventData.GetProperty("firstRetainedSequence").GetInt64());
            Assert.Equal(1, eventData.GetProperty("lastSequence").GetInt64());
            Assert.False(clock.RunDue(start.AddHours(25)));
        }
        finally { File.Delete(path); }
    }

    private sealed class ChatClock : TestClock
    {
        private ManualTimer? _timer;
        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period) =>
            _timer = new ManualTimer(this, callback, state);

        internal bool RunDue(DateTimeOffset now)
        {
            Now = now;
            return _timer?.RunDue() == true;
        }

        private sealed class ManualTimer(ChatClock clock, TimerCallback callback, object? state) : ITimer
        {
            private DateTimeOffset? _due;
            public bool Change(TimeSpan dueTime, TimeSpan period)
            {
                _due = dueTime == Timeout.InfiniteTimeSpan ? null : clock.Now + dueTime;
                return true;
            }
            internal bool RunDue()
            {
                if (_due is null || _due > clock.Now) return false;
                _due = null;
                callback(state);
                return true;
            }
            public void Dispose() => _due = null;
            public ValueTask DisposeAsync() { Dispose(); return ValueTask.CompletedTask; }
        }
    }

    [Fact]
    public async Task ChatLimitsScalarsBytesFrequencyAndExclusiveConnections()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-chat-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var clients = new List<Client>();
        var token = timeout.Token;
        try
        {
            await using var host = await StartHostAsync(path, clock, new(), token, chat: true, enforceLimits: true);
            try
            {
                for (var i = 0; i < 6; i++)
                    clients.Add(await Client.ConnectAsync(Endpoint(host), "", token));
                var joins = await Task.WhenAll(clients.Select((client, i) => client.Invoke("JoinGlobalChat", $"Aluno {i}", null!)));
                Assert.Equal(5, joins.Count(join => join.Error is null));
                var denied = Array.FindIndex(joins, join => join.Error is not null);
                Assert.Contains("[CHAT:capacity]", joins[denied].Error);
                Assert.Null((await clients[denied].Join("Participante gráfico")).Error);
                await Subscribe(clients[denied], "JoinGlobalChat", "Participante gráfico", null!);

                var index = Array.FindIndex(joins, join => join.Error is null);
                var sender = clients[index];
                var subscription = joins[index].Result.GetProperty("subscriptionId").GetGuid();
                var maxText = string.Concat(Enumerable.Repeat("😀", 500));
                var message = new ChatSendRequest(ChatScope.Global, subscription, Guid.CreateVersion7(clock.Now), maxText, joins[index].Result.GetProperty("boundary").GetProperty("generation").GetGuid());
                Assert.Null((await sender.Invoke("SendChatMessage", message)).Error);
                Assert.Contains("[CHAT:validation]", (await sender.Invoke("SendChatMessage",
                    message with { Text = maxText + "x" })).Error);
                Assert.Contains("[CHAT:validation]", (await sender.Invoke("SendChatMessage",
                    message with { Text = "\u202Etexto" })).Error);
                Assert.Contains("[CHAT:rate:", (await sender.Invoke("SendChatMessage",
                    message with { MessageId = Guid.CreateVersion7(clock.Now) })).Error);
                clock.Now = clock.Now.AddSeconds(3);
                Assert.Null((await sender.Invoke("SendChatMessage", message with { MessageId = Guid.CreateVersion7(clock.Now) })).Error);

                clock.Now = clock.Now.AddSeconds(18);
                var peers = clients.Where((_, i) => joins[i].Error is null).ToArray();
                var submissions = await Task.WhenAll(peers.Select(client => client.Invoke("JoinGlobalChat", "Retomada", null!)));
                var twoSendsAndRead = await Task.WhenAll(
                    peers[0].Invoke("SendChatMessage", message with
                    {
                        SubscriptionId = submissions[0].Result.GetProperty("subscriptionId").GetGuid(),
                        MessageId = Guid.CreateVersion7(clock.Now)
                    }),
                    peers[1].Invoke("SendChatMessage", message with
                    {
                        SubscriptionId = submissions[1].Result.GetProperty("subscriptionId").GetGuid(),
                        MessageId = Guid.CreateVersion7(clock.Now)
                    }),
                    peers[2].Invoke("GetChatHistory", ChatScope.Global, submissions[2].Result.GetProperty("subscriptionId").GetGuid(), null!));
                Assert.All(twoSendsAndRead, response => Assert.Null(response.Error));
                Assert.Equal(new long[] { 3, 4 }, twoSendsAndRead.Take(2)
                    .Select(result => result.Result.GetProperty("sequence").GetInt64()).Order());
            }
            finally
            {
                foreach (var client in clients) await client.DisposeAsync();
            }
        }
        finally { File.Delete(path); }
    }

    [Fact]
    public async Task ChatRetainsAtMostOneHundredAndResetsGenerationOnRestart()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-chat-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        try
        {
            Guid generation;
            await using (var host = await StartHostAsync(path, clock, new(), token, chat: true, enforceLimits: true))
            {
                await using var client = await Client.ConnectAsync(Endpoint(host), "", token);
                var subscription = await Subscribe(client, "JoinGlobalChat", "Ana", null!);
                var first = new ChatSendRequest(ChatScope.Global, subscription, Guid.CreateVersion7(clock.Now), "primeira", client.ChatGenerations[subscription]);
                var start = clock.Now;
                for (var i = 1; i <= 101; i++)
                {
                    clock.Now = start.AddSeconds(i * 3);
                    var request = i == 1 ? first : first with { MessageId = Guid.CreateVersion7(clock.Now), Text = $"mensagem {i}" };
                    var sent = await client.Invoke("SendChatMessage", request);
                    Assert.Null(sent.Error);
                    Assert.Equal(i, sent.Result.GetProperty("sequence").GetInt64());
                }
                var duplicate = await client.Invoke("SendChatMessage", first);
                Assert.True(duplicate.Result.GetProperty("duplicate").GetBoolean());
                Assert.Contains("[CHAT:conflict]", (await client.Invoke("SendChatMessage", first with { Text = "diferente" })).Error);
                generation = duplicate.Result.GetProperty("generation").GetGuid();
                var page = await client.Invoke("GetChatHistory", ChatScope.Global, subscription, new ChatCursor(generation, 0));
                Assert.True(page.Result.GetProperty("truncated").GetBoolean());
                Assert.True(page.Result.GetProperty("hasMore").GetBoolean());
                Assert.Equal(25, page.Result.GetProperty("messages").GetArrayLength());
                Assert.Equal(2, page.Result.GetProperty("boundary").GetProperty("firstRetainedSequence").GetInt64());
                Assert.Equal(101, page.Result.GetProperty("boundary").GetProperty("lastSequence").GetInt64());
                var next = await client.Invoke("GetChatHistory", ChatScope.Global, subscription, new ChatCursor(generation, 26));
                Assert.Equal(27, next.Result.GetProperty("messages")[0].GetProperty("sequence").GetInt64());

                clock.Now = start.AddMinutes(11);
                Assert.Contains("[CHAT:operationExpired]", (await client.Invoke("SendChatMessage", first)).Error);
                Assert.Contains("[CHAT:generation]", (await client.Invoke("SendChatMessage",
                    first with { MessageId = Guid.CreateVersion7(clock.Now), Generation = Guid.NewGuid() })).Error);

                var expiry = start.AddSeconds(6).AddHours(24);
                clock.Now = expiry.AddTicks(-1);
                var before = await client.Invoke("GetChatHistory", ChatScope.Global, subscription, null!);
                Assert.Equal(2, before.Result.GetProperty("messages")[0].GetProperty("sequence").GetInt64());
                clock.Now = expiry;
                var at = await client.Invoke("GetChatHistory", ChatScope.Global, subscription, null!);
                Assert.Equal(3, at.Result.GetProperty("messages")[0].GetProperty("sequence").GetInt64());
            }
            await using var restarted = await StartHostAsync(path, clock, new(), token, chat: true, enforceLimits: true);
            await using var afterRestart = await Client.ConnectAsync(Endpoint(restarted), "", token);
            var history = await afterRestart.Invoke("JoinGlobalChat", "Ana", new ChatCursor(generation, 101));
            Assert.True(history.Result.GetProperty("truncated").GetBoolean());
            Assert.Empty(history.Result.GetProperty("messages").EnumerateArray());
            Assert.NotEqual(generation, history.Result.GetProperty("boundary").GetProperty("generation").GetGuid());
            var stale = new ChatSendRequest(ChatScope.Global, history.Result.GetProperty("subscriptionId").GetGuid(),
                Guid.CreateVersion7(clock.Now), "operação anterior", generation);
            Assert.Contains("[CHAT:generation]", (await afterRestart.Invoke("SendChatMessage", stale)).Error);
        }
        finally { File.Delete(path); }
    }

    [Fact]
    public async Task ChatTemporaryChannelsRejectStaleSubscriptionsAndRetireSeparately()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lab-chat-{Guid.NewGuid():N}.db");
        var clock = new TestClock();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var token = timeout.Token;
        try
        {
            await using var host = await StartHostAsync(path, clock, new(), token, chat: true, enforceLimits: true);
            await using var first = await Client.ConnectAsync(Endpoint(host), "", token);
            await using var second = await Client.ConnectAsync(Endpoint(host), "", token);
            var a = await first.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, NewRequest(clock, "Primeira"));
            var b = await second.Invoke("CreateTemporaryRoom", CollaborationProtocol.Version, NewRequest(clock, "Segunda"));
            Assert.Null(a.Error);
            Assert.Null(b.Error);
            Assert.Null((await first.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                new JoinTemporaryRoomRequest(a.Result.GetProperty("code").GetString()!, "Ana"))).Error);
            Assert.Null((await second.Invoke("JoinTemporaryRoom", CollaborationProtocol.Version,
                new JoinTemporaryRoomRequest(b.Result.GetProperty("code").GetString()!, "Bruno"))).Error);
            var aChat = await Subscribe(first, "JoinRoomChat", [null!]);
            var bChat = await Subscribe(second, "JoinRoomChat", [null!]);
            var message = new ChatSendRequest(ChatScope.Room, aChat, Guid.CreateVersion7(clock.Now), "isolada", first.ChatGenerations[aChat]);
            Assert.Null((await first.Invoke("SendChatMessage", message)).Error);
            Assert.Contains("[CHAT:subscription]", (await second.Invoke("SendChatMessage", message)).Error);
            Assert.Empty((await second.Invoke("GetChatHistory", ChatScope.Room, bChat, null!))
                .Result.GetProperty("messages").EnumerateArray());
            Assert.DoesNotContain(second.Events, item => item.GetProperty("target").GetString() == "ChatMessageReceived");
            Assert.Null((await first.Invoke("CloseTemporaryRoom", a.Result.GetProperty("roomId").GetString()!,
                a.Result.GetProperty("managementCredential").GetString()!)).Error);
            Assert.Equal("closed", (await first.Event("ChatChannelInvalidated")).GetProperty("data").GetProperty("reason").GetString());
            Assert.Contains("[ROOM:validation]", (await first.Invoke("SendChatMessage", message)).Error);
            Assert.Null((await second.Invoke("GetChatHistory", ChatScope.Room, bChat, null!)).Error);
            clock.Now = clock.Now.AddHours(24);
            Assert.Contains("[ROOM:expired]", (await second.Invoke("GetChatHistory", ChatScope.Room, bChat, null!)).Error);
            Assert.Equal("expired", (await second.Event("ChatChannelInvalidated")).GetProperty("data").GetProperty("reason").GetString());
        }
        finally { File.Delete(path); }
    }

    private static async Task<Guid> Subscribe(Client client, string method, params object[] args)
    {
        var response = await client.Invoke(method, args);
        Assert.Null(response.Error);
        var subscription = response.Result.GetProperty("subscriptionId").GetGuid();
        client.ChatGenerations[subscription] = response.Result.GetProperty("boundary").GetProperty("generation").GetGuid();
        return subscription;
    }
}
