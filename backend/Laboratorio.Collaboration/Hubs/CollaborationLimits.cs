using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Services;
using Microsoft.AspNetCore.SignalR;

namespace Laboratorio.Collaboration.Hubs;

public sealed class CollaborationCapacity
{
    public int Connections { get; set; } = 40;
    public int Participants { get; set; } = 30;
    public int PublicParticipantReserve { get; set; } = 5;
}

public sealed class CollaborationLimits(CollaborationCapacity capacity, TimeProvider clock)
{
    private const int OriginLimit = 256;
    public const string ConnectionsFull = "[ROOM:capacity] O laboratório está com todas as conexões ocupadas. Tente novamente em instantes.";
    private static readonly Rule Admission = new(80, 4);
    private static readonly Rule Origin = new(120, 4);
    private static readonly Rule AllCalls = new(32, 24);
    private static readonly Rule RoomCalls = new(240, 330);
    private static readonly Rule Durable = new(60, 2);

    private readonly object _sync = new();
    private readonly Dictionary<string, Connection> _connections = new(StringComparer.Ordinal);
    private readonly Dictionary<(string Category, string Address), Bucket> _origins = new();
    private readonly Dictionary<string, Bucket> _room = new(StringComparer.Ordinal);
    private readonly Dictionary<string, Bucket> _overflow = new(StringComparer.Ordinal);

    public bool IsFull { get { lock (_sync) return _connections.Count >= capacity.Connections; } }

    public int CheckNegotiation(string origin)
    {
        lock (_sync)
        {
            var now = clock.GetUtcNow();
            return Charge(now, (Get(_room, "negotiate"), Admission), (GetOrigin(origin, now), Origin));
        }
    }

    public void Connect(string id, string origin)
    {
        lock (_sync)
        {
            if (_connections.ContainsKey(id)) return;
            if (_connections.Count >= capacity.Connections) throw new HubException(ConnectionsFull);
            var now = clock.GetUtcNow();
            var delay = Charge(now, (Get(_room, "transport"), Admission), (GetOrigin(origin, now), Origin));
            if (delay > 0) throw Throttled(delay);
            _connections.Add(id, new Connection(origin));
        }
    }

    public void Disconnect(string id)
    {
        lock (_sync) _connections.Remove(id);
    }

    public void CheckCall(string id, string method, bool preview = false)
    {
        lock (_sync)
        {
            if (!_connections.TryGetValue(id, out var connection)) throw new HubException(ConnectionsFull);
            var now = clock.GetUtcNow();
            // Do not make a busy room wait for its other budgets to refill before releasing locks.
            if (method == "ReleaseEditLock")
            {
                var releaseDelay = Charge(now, (Get(connection.Buckets, "release"), new(20, 5)),
                    (Get(_room, "release"), new(120, 30)));
                if (releaseDelay > 0) throw Throttled(releaseDelay);
                return;
            }
            var (key, personal, room) = method switch
            {
                "JoinRoom" => ("join", new Rule(4, 1), Admission),
                "JoinTemporaryRoom" => ("temporary-join", new Rule(8, 8d / 60), new Rule(40, 2)),
                "CreateTemporaryRoom" => ("temporary-create", new Rule(4, 2d / 600), new Rule(10, 10d / 600)),
                "CloseTemporaryRoom" => ("temporary-close", new Rule(4, .2), new Rule(12, 1)),
                "CreateEntity" => ("create", new Rule(6, .4), new Rule(24, .6)),
                "DeleteEntity" => ("delete", new Rule(6, .4), new Rule(20, .5)),
                "UpdateEntity" when preview => ("preview", new Rule(20, 14), new Rule(90, 300)),
                "UpdateEntity" => ("edit", new Rule(12, 2), new Rule(60, 4)),
                "AcquireEditLock" => ("acquire", new Rule(12, 2), new Rule(90, 12)),
                "RenewEditLock" => ("renew", new Rule(6, 1), new Rule(90, 17)),
                "UpdateLighting" or "UpdateParticles" => ("settings", new Rule(10, 1), new Rule(30, 2)),
                "ApplyEnvironment" => ("environment", new Rule(2, .05), new Rule(3, .05)),
                _ => ("other", new Rule(4, 1), new Rule(10, 5))
            };

            (Bucket, Rule)[] checks =
            [
                (Get(connection.Buckets, "all"), AllCalls), (Get(_room, "all"), RoomCalls),
                (Get(connection.Buckets, key), personal), (Get(_room, key), room)
            ];
            if (key == "join") checks = [.. checks, (GetOrigin(connection.Origin, now), Origin)];
            if (key is "temporary-join" or "temporary-create")
                checks = [.. checks, (GetOrigin(connection.Origin, now, key),
                    key == "temporary-join" ? new Rule(30, .5) : new Rule(8, 5d / 600))];
            if (key is "create" or "delete" or "edit" or "settings" or "environment")
                checks = [.. checks, (Get(_room, "durable"), Durable)];
            var delay = Charge(now, checks);
            if (delay > 0) throw Throttled(delay);
        }
    }

    private static HubException Throttled(int milliseconds) =>
        new($"[ROOM:rate:{milliseconds}] Limite de frequência atingido. Aguarde antes de tentar novamente.");

    private Bucket GetOrigin(string origin, DateTimeOffset now, string category = "connection")
    {
        var key = (category, origin);
        if (_origins.TryGetValue(key, out var existing) && !OriginExpired(category, existing, now))
            return existing;

        foreach (var expired in _origins.Where(item => OriginExpired(item.Key.Category, item.Value, now))
            .Select(item => item.Key).ToArray())
            _origins.Remove(expired);
        if (_origins.Count >= OriginLimit) return Get(_overflow, category);
        return _origins[key] = new Bucket();
    }

    private static bool OriginExpired(string category, Bucket bucket, DateTimeOffset now) =>
        now - bucket.LastUsed >= TimeSpan.FromMinutes(category == "temporary-create" ? 20 : 5);

    private static Bucket Get(Dictionary<string, Bucket> buckets, string key)
    {
        if (!buckets.TryGetValue(key, out var bucket)) buckets[key] = bucket = new Bucket();
        return bucket;
    }

    private static int Charge(DateTimeOffset now, params (Bucket Bucket, Rule Rule)[] checks)
    {
        double seconds = 0;
        foreach (var (bucket, rule) in checks)
        {
            bucket.Tokens = bucket.LastUsed == default ? rule.Burst :
                Math.Min(rule.Burst, bucket.Tokens + Math.Max(0, (now - bucket.LastUsed).TotalSeconds) * rule.PerSecond);
            bucket.LastUsed = now;
            seconds = Math.Max(seconds, (1 - bucket.Tokens) / rule.PerSecond);
        }
        if (seconds > 0) return Math.Max(1, (int)Math.Ceiling(seconds * 1000));
        foreach (var (bucket, _) in checks) bucket.Tokens -= 1;
        return 0;
    }

    private readonly record struct Rule(int Burst, double PerSecond);
    private sealed class Bucket
    {
        public double Tokens { get; set; }
        public DateTimeOffset LastUsed { get; set; }
    }
    private sealed record Connection(string Origin)
    {
        public Dictionary<string, Bucket> Buckets { get; } = new(StringComparer.Ordinal);
    }
}

public sealed class CollaborationLimitFilter(CollaborationLimits limits, RoomDirectory rooms) : IHubFilter
{
    internal static string Origin(HttpContext? context) =>
        context?.Connection.RemoteIpAddress?.MapToIPv6().ToString() ?? "unknown";

    public async Task OnConnectedAsync(HubLifetimeContext context, Func<HubLifetimeContext, Task> next)
    {
        limits.Connect(context.Context.ConnectionId, Origin(context.Context.GetHttpContext()));
        try
        {
            await next(context);
            _ = ExpireUnjoinedConnectionAsync(context.Context);
        }
        catch
        {
            limits.Disconnect(context.Context.ConnectionId);
            throw;
        }
    }

    private async Task ExpireUnjoinedConnectionAsync(HubCallerContext context)
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(150), context.ConnectionAborted);
            if (!rooms.IsAdmitted(context.ConnectionId)) context.Abort();
        }
        catch (OperationCanceledException) when (context.ConnectionAborted.IsCancellationRequested) { }
    }

    public async Task OnDisconnectedAsync(HubLifetimeContext context, Exception? error,
        Func<HubLifetimeContext, Exception?, Task> next)
    {
        try { await next(context, error); }
        finally { limits.Disconnect(context.Context.ConnectionId); }
    }

    public ValueTask<object?> InvokeMethodAsync(HubInvocationContext context,
        Func<HubInvocationContext, ValueTask<object?>> next)
    {
        limits.CheckCall(context.Context.ConnectionId, context.HubMethod.Name,
            context.HubMethodArguments.FirstOrDefault() is EntityEditDto { Final: false });
        return next(context);
    }
}
