using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Hubs;
using Laboratorio.Collaboration.Services;
using Microsoft.AspNetCore.SignalR;

namespace Laboratorio.Collaboration.Tests;

public sealed class CollaborationLimitsTests
{
    private sealed class Clock : TimeProvider
    {
        private DateTimeOffset _now = DateTimeOffset.UnixEpoch;
        public override DateTimeOffset GetUtcNow() => _now;
        public void Advance(double seconds) => _now = _now.AddSeconds(seconds);
    }

    [Fact]
    public void ReconnectingFromTheSameOriginDoesNotResetTemporaryJoinBudget()
    {
        var clock = new Clock();
        var limits = new CollaborationLimits(new(), clock);
        for (var index = 0; index < 30; index++)
        {
            var id = $"aluno-{index}";
            limits.Connect(id, "campus");
            limits.CheckCall(id, "JoinTemporaryRoom");
            limits.Disconnect(id);
        }
        limits.Connect("novo", "campus");
        Assert.StartsWith("[ROOM:rate:", Assert.Throws<HubException>(() =>
            limits.CheckCall("novo", "JoinTemporaryRoom")).Message);
        limits.CheckCall("novo", "JoinRoom");
        clock.Advance(2);
        limits.CheckCall("novo", "JoinTemporaryRoom");
    }

    [Fact]
    public void CreationOriginIsKeptUntilTheSlowBudgetHasRefilled()
    {
        var clock = new Clock();
        var limits = new CollaborationLimits(new(), clock);
        limits.Connect("one", "campus");
        limits.Connect("two", "campus");
        for (var index = 0; index < 4; index++)
        {
            limits.CheckCall("one", "CreateTemporaryRoom");
            limits.CheckCall("two", "CreateTemporaryRoom");
        }
        limits.Disconnect("one");
        limits.Disconnect("two");
        clock.Advance(301);
        limits.Connect("reconnected", "campus");
        limits.CheckCall("reconnected", "CreateTemporaryRoom");
        limits.CheckCall("reconnected", "CreateTemporaryRoom");
        Assert.StartsWith("[ROOM:rate:", Assert.Throws<HubException>(() =>
            limits.CheckCall("reconnected", "CreateTemporaryRoom")).Message);
    }

    [Fact]
    public async Task ConcurrentPublicJoinsStopAtCapacityAndAReplacementUsesTheReleasedSlot()
    {
        var store = new RoomStateStore(new Clock(), 3);
        var attempts = await Task.WhenAll(Enumerable.Range(0, 5).Select(index => Task.Run(() =>
        {
            try { return store.Join($"connection-{index}", "Aluno", CollaborationProtocol.Version, []); }
            catch (InvalidOperationException error)
            {
                Assert.Contains("lotada", error.Message);
                return null;
            }
        })));
        Assert.Equal(3, attempts.Count(result => result is not null));
        var participant = store.GetSnapshot().Participants.First();
        Assert.Equal(3, store.Join(participant.Id, "Outro nome", CollaborationProtocol.Version, []).Participants.Count);
        store.Leave(participant.Id);
        var replacement = store.Join("replacement", "Aluno", CollaborationProtocol.Version, []);
        Assert.Equal(3, replacement.Participants.Count);
        Assert.DoesNotContain(replacement.Participants, item => item.Id == participant.Id);
    }

    [Fact]
    public void ConnectionsHaveABoundedCapacityEvenWithoutJoining()
    {
        var limits = new CollaborationLimits(new() { Connections = 2 }, new Clock());
        limits.Connect("one", "campus");
        limits.Connect("one", "campus");
        limits.Connect("two", "campus");
        Assert.True(limits.IsFull);
        Assert.Contains("[ROOM:capacity]", Assert.Throws<HubException>(() => limits.Connect("three", "campus")).Message);
        limits.Disconnect("one");
        limits.Connect("three", "campus");
        Assert.True(limits.IsFull);
    }

    [Fact]
    public void ExclusiveChatReservesFiveTransportSlotsAtAdmission()
    {
        var limits = new CollaborationLimits(new() { Connections = 10 }, new Clock());
        for (var i = 0; i < 6; i++) limits.Connect(i.ToString(), "campus");
        Assert.False(limits.SetGlobalChat("0", true, false));
        Assert.True(limits.SetGlobalChat("0", true, true));
        Assert.False(limits.LeaveScene("0"));
        Assert.False(limits.HasGlobalChat("0"));
        limits.Disconnect("5");
        Assert.True(limits.SetGlobalChat("0", true, false));
    }

    [Fact]
    public void ThirtyConnectionsOnOneOriginCanJoinAndCreationCannotBypassRoomLimitsWithFreshConnections()
    {
        var clock = new Clock();
        var limits = new CollaborationLimits(new(), clock);
        for (var index = 0; index < 30; index++)
        {
            var id = index.ToString();
            Assert.Equal(0, limits.CheckNegotiation("campus"));
            limits.Connect(id, "campus");
            limits.CheckCall(id, "JoinRoom");
        }
        for (var index = 0; index < 24; index++) limits.CheckCall(index.ToString(), "CreateEntity");
        var denied = Assert.Throws<HubException>(() => limits.CheckCall("29", "CreateEntity"));
        Assert.StartsWith("[ROOM:rate:", denied.Message);
        limits.Disconnect("29");
        limits.Connect("new", "neighbor");
        Assert.Throws<HubException>(() => limits.CheckCall("new", "CreateEntity"));
        limits.CheckCall("28", "UpdateLighting");
        clock.Advance(2);
        limits.CheckCall("new", "CreateEntity");
    }

    [Fact]
    public void OriginStorageUsesAnOverflowBudgetAndExpiresInactiveEntries()
    {
        var clock = new Clock();
        var limits = new CollaborationLimits(new(), clock);
        for (var index = 0; index < 256; index++)
        {
            if (index % 40 == 0) clock.Advance(20);
            Assert.Equal(0, limits.CheckNegotiation($"origin-{index}"));
        }
        clock.Advance(30);
        // Room counters are separate for each admission phase, but overflow origins share all three.
        for (var index = 0; index < 40; index++)
        {
            var id = $"overflow-{index}";
            Assert.Equal(0, limits.CheckNegotiation(id));
            limits.Connect(id, id);
            limits.CheckCall(id, "JoinRoom");
        }
        Assert.True(limits.CheckNegotiation("overflow-extra") > 0);
        limits.Disconnect("overflow-0");
        clock.Advance(301);
        Assert.Equal(0, limits.CheckNegotiation("new-origin"));
        limits.Connect("new-connection", "new-origin");
        limits.CheckCall("new-connection", "JoinRoom");
    }

    [Fact]
    public void ParticipantsCanHoldTwoLocksAndRenewalCannotExtendForever()
    {
        var clock = new Clock();
        var store = new RoomStateStore(clock);
        var entities = Enumerable.Range(0, 3).Select(_ => new EntityDto(
            Guid.NewGuid().ToString(), "Cubo", "box", "#6c8cff", "solid",
            new(0, .75, 0), new(0, 0, 0), new(1, 1, 1), new(false, "y", 45))).ToArray();
        store.Join("one", "Ana", CollaborationProtocol.Version, entities);
        store.Join("two", "Bia", CollaborationProtocol.Version, []);
        Assert.True(store.AcquireLock("one", entities[0].Id).Granted);
        Assert.True(store.AcquireLock("one", entities[1].Id).Granted);
        Assert.False(store.AcquireLock("one", entities[2].Id).Granted);
        for (var second = 10; second < 180; second += 10)
        {
            clock.Advance(10);
            Assert.True(store.RenewLock("one", entities[0].Id));
        }
        clock.Advance(10);
        Assert.False(store.RenewLock("one", entities[0].Id));
        Assert.True(store.AcquireLock("two", entities[0].Id).Granted);
    }

    [Fact]
    public void PreviewCadenceAndLockReleaseRemainIndependentOfDurableThrottling()
    {
        var clock = new Clock();
        var limits = new CollaborationLimits(new(), clock);
        limits.Connect("one", "campus");
        for (var index = 0; index < 6; index++) limits.CheckCall("one", "CreateEntity");
        Assert.Throws<HubException>(() => limits.CheckCall("one", "CreateEntity"));
        for (var index = 0; index < 60; index++)
        {
            limits.CheckCall("one", "UpdateEntity", preview: true);
            clock.Advance(.1);
        }
        limits.CheckCall("one", "ReleaseEditLock");
        limits.CheckCall("one", "UpdateEntity");
    }
}
