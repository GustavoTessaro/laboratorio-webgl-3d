using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Hubs;
using Microsoft.AspNetCore.SignalR;

namespace Laboratorio.Collaboration.Services;

public sealed class ChatOptions
{
    public bool Enabled { get; set; }
}

public sealed class ChatService : IDisposable
{
    private const string GlobalChannel = "";
    private static readonly TimeSpan Retention = TimeSpan.FromHours(24);
    private static readonly TimeSpan ReceiptLifetime = TimeSpan.FromMinutes(10);
    // Even with the allowed clock skew and 30 messages/minute, at most 240 eligible IDs
    // fit in the acceptance interval. A receipt cannot be evicted while its ID is reusable.
    private static readonly TimeSpan OperationLifetime = TimeSpan.FromMinutes(7);
    private static readonly TimeSpan OperationClockSkew = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan RateWindow = TimeSpan.FromMinutes(1);
    private static readonly UTF8Encoding Utf8 = new(false, true);
    private readonly object _gate = new();
    private readonly ChatOptions _options;
    private readonly TimeProvider _clock;
    private readonly IHubContext<LaboratoryHub> _hub;
    private readonly ITimer _timer;
    private readonly Dictionary<string, Channel> _channels = new(StringComparer.Ordinal);
    private readonly Queue<DateTimeOffset> _globalRate = new();
    private bool _disposed;
    private DateTimeOffset _lastUtc;

    // Invoked under _gate. A backward UTC adjustment must not reopen an observed window.
    private DateTimeOffset UtcNow()
    {
        var now = _clock.GetUtcNow();
        if (now > _lastUtc) _lastUtc = now;
        return _lastUtc;
    }

    public ChatService(ChatOptions options, TimeProvider clock, IHubContext<LaboratoryHub> hub)
    {
        _options = options;
        _clock = clock;
        _hub = hub;
        _timer = clock.CreateTimer(_ => Sweep(), null, Timeout.InfiniteTimeSpan, Timeout.InfiniteTimeSpan);
    }

    internal void RequireEnabled()
    {
        if (!_options.Enabled) throw Failure("disabled", "O chat está indisponível.");
    }

    internal static string ValidateName(string name)
    {
        try
        {
            var validated = RoomStateStore.ValidateDisplayName(name);
            ValidateText(validated, 500);
            return validated;
        }
        catch (InvalidOperationException)
        {
            throw Failure("validation", "Informe um nome de exibição válido.");
        }
    }

    internal ChatHistory Join(string? roomId, DateTimeOffset? roomDeadline, HubCallerContext caller,
        string name, ChatCursor? cursor)
    {
        ValidateCursor(cursor);
        lock (_gate)
        {
            var now = UtcNow();
            if (roomDeadline <= now) throw Failure("expired", "A sala expirou.");
            var key = roomId ?? GlobalChannel;
            var scope = roomId is null ? ChatScope.Global : ChatScope.Room;
            if (!_channels.TryGetValue(key, out var channel))
            {
                if (_channels.Count >= 12)
                    throw Failure("capacity", "Não há capacidade para abrir outro canal.");
                _channels.Add(key, channel = new(scope));
            }
            channel.Deadline = roomDeadline;
            Prune(channel, now);
            if (channel.Subscribers.TryGetValue(caller.ConnectionId, out var previous))
                previous.Active = false;
            var subscription = new Subscription(caller, name);
            channel.Subscribers[caller.ConnectionId] = subscription;
            Schedule(now);
            return Page(channel, subscription, cursor, now);
        }
    }

    internal ChatHistory History(string? roomId, string connection, ChatScope scope, Guid subscriptionId, ChatCursor? cursor)
    {
        ValidateCursor(cursor);
        lock (_gate)
        {
            var now = UtcNow();
            var (channel, subscription) = Resolve(roomId, connection, scope, subscriptionId, now);
            Prune(channel, now);
            Schedule(now);
            return Page(channel, subscription, cursor, now);
        }
    }

    internal ChatReceipt Send(string? roomId, string connection, ChatSendRequest request)
    {
        if (request is null || request.MessageId.Version != 7 || request.Generation == Guid.Empty)
            throw Failure("validation", "Identificador de envio inválido.");
        ValidateText(request.Text, 500, allowLineFeed: true);
        var digest = SHA256.HashData(Utf8.GetBytes(request.Text));
        lock (_gate)
        {
            var now = UtcNow();
            var (channel, subscription) = Resolve(roomId, connection, request.Scope, request.SubscriptionId, now);
            if (channel.Generation != request.Generation)
                throw Failure("generation", "O histórico mudou. O resultado do envio anterior permanece incerto.");
            Prune(channel, now);
            if (channel.Receipts.TryGetValue(request.MessageId, out var receipt))
            {
                if (!CryptographicOperations.FixedTimeEquals(receipt.Digest, digest) ||
                    receipt.Name != subscription.Name)
                    throw Failure("conflict", "O identificador de envio já foi utilizado.");
                return new(request.MessageId, channel.Generation, receipt.Sequence, true);
            }
            var retained = channel.Messages.FirstOrDefault(message => message.Id == request.MessageId);
            if (retained is not null)
            {
                if (retained.Text != request.Text || retained.DisplayName != subscription.Name)
                    throw Failure("conflict", "O identificador de envio já foi utilizado.");
                return new(request.MessageId, channel.Generation, retained.Sequence, true);
            }
            ValidateOperationTime(request.MessageId, now);
            TrimRate(channel.Rate, now);
            TrimRate(_globalRate, now);
            if (channel.Rate.Count >= 30 || _globalRate.Count >= 120)
                throw Failure("rate", "Aguarde antes de enviar outra mensagem.");

            channel.Rate.Enqueue(now);
            _globalRate.Enqueue(now);
            var message = new ChatMessage(request.MessageId, channel.Scope, subscription.Name, request.Text,
                now, now + Retention, ++channel.Sequence, channel.Generation);
            channel.Messages.Enqueue(message);
            channel.Receipts.Add(message.Id, new(digest, subscription.Name, message.Sequence, now + ReceiptLifetime));
            channel.ReceiptOrder.Enqueue(message.Id);
            if (channel.ReceiptOrder.Count > 256) channel.Receipts.Remove(channel.ReceiptOrder.Dequeue());
            Prune(channel, now);
            Publish(channel, "ChatMessageReceived", message);
            Schedule(now);
            return new(message.Id, message.Generation, message.Sequence, false);
        }
    }

    internal void Leave(string? roomId, string connection, ChatScope scope, Guid subscriptionId)
    {
        lock (_gate)
        {
            var (channel, _) = Resolve(roomId, connection, scope, subscriptionId, UtcNow());
            channel.Subscribers.Remove(connection, out var subscription);
            subscription!.Active = false;
        }
    }

    internal void Revoke(string? roomId, string connection, string reason)
    {
        lock (_gate)
        {
            if (!_channels.TryGetValue(roomId ?? GlobalChannel, out var channel) ||
                !channel.Subscribers.Remove(connection, out var subscription)) return;
            subscription.Active = false;
            Deliver(channel, subscription, "ChatChannelInvalidated", new ChatInvalidation(channel.Generation, reason));
        }
    }

    internal void Disconnect(string connection)
    {
        lock (_gate)
            foreach (var channel in _channels.Values)
                if (channel.Subscribers.Remove(connection, out var subscription)) subscription.Active = false;
    }

    internal void SetDeadline(string roomId, DateTimeOffset? deadline)
    {
        lock (_gate)
        {
            if (!_channels.TryGetValue(roomId, out var channel)) return;
            channel.Deadline = deadline;
            Schedule(UtcNow());
        }
    }

    internal void Retire(string roomId, string reason)
    {
        lock (_gate)
        {
            if (!_channels.Remove(roomId, out var channel)) return;
            foreach (var subscription in channel.Subscribers.Values) subscription.Active = false;
            Publish(channel, "ChatChannelInvalidated", new ChatInvalidation(channel.Generation, reason));
            Schedule(UtcNow());
        }
    }

    private (Channel, Subscription) Resolve(string? roomId, string connection, ChatScope scope,
        Guid subscriptionId, DateTimeOffset now)
    {
        var key = scope switch
        {
            ChatScope.Global => GlobalChannel,
            ChatScope.Room when roomId is not null => roomId,
            _ => throw Failure("validation", "Canal de chat inválido ou indisponível.")
        };
        if (!_channels.TryGetValue(key, out var channel) || channel.Deadline <= now ||
            !channel.Subscribers.TryGetValue(connection, out var subscription) || subscription.Id != subscriptionId)
            throw Failure("subscription", "Inscreva-se novamente no canal para continuar.");
        return (channel, subscription);
    }

    private static ChatHistory Page(Channel channel, Subscription subscription, ChatCursor? cursor, DateTimeOffset now)
    {
        var boundary = Boundary(channel, now);
        var truncated = cursor is not null && (cursor.Generation != channel.Generation ||
            cursor.Sequence < boundary.FirstRetainedSequence - 1 || cursor.Sequence > channel.Sequence);
        var after = cursor is null || truncated ? boundary.FirstRetainedSequence - 1 : cursor.Sequence;
        var messages = new List<ChatMessage>();
        var bytes = 0;
        foreach (var message in channel.Messages.Where(message => message.Sequence > after))
        {
            // Reserve room for the page envelope and measure using the conservative default JSON encoder.
            bytes += JsonSerializer.SerializeToUtf8Bytes(message).Length + 1;
            if (messages.Count == 25 || bytes > 31 * 1024) break;
            messages.Add(message);
        }
        return new(channel.Scope, subscription.Id, boundary, truncated,
            (messages.LastOrDefault()?.Sequence ?? after) < channel.Sequence, [.. messages]);
    }

    private void Prune(Channel channel, DateTimeOffset now)
    {
        var previous = Boundary(channel, now).FirstRetainedSequence;
        while (channel.Messages.TryPeek(out var message) &&
            (message.ExpiresAtUtc <= now || channel.Messages.Count > 100))
            channel.Messages.Dequeue();
        while (channel.ReceiptOrder.TryPeek(out var id) && channel.Receipts[id].Expires <= now)
            channel.Receipts.Remove(channel.ReceiptOrder.Dequeue());
        var boundary = Boundary(channel, now);
        if (boundary.FirstRetainedSequence != previous)
            Publish(channel, "ChatRetentionAdvanced", boundary);
    }

    private void Sweep()
    {
        lock (_gate)
        {
            if (_disposed) return;
            var now = UtcNow();
            foreach (var (key, channel) in _channels.ToArray())
            {
                if (channel.Deadline <= now) Retire(key, "expired");
                else Prune(channel, now);
            }
            Schedule(now);
        }
    }

    private void Schedule(DateTimeOffset now)
    {
        if (_disposed) return;
        DateTimeOffset? next = null;
        foreach (var channel in _channels.Values)
        {
            Include(channel.Deadline);
            if (channel.Messages.TryPeek(out var message)) Include(message.ExpiresAtUtc);
            if (channel.ReceiptOrder.TryPeek(out var id)) Include(channel.Receipts[id].Expires);
        }
        _timer.Change(next is null ? Timeout.InfiniteTimeSpan : TimeSpan.FromTicks(Math.Max(0, (next.Value - now).Ticks)),
            Timeout.InfiniteTimeSpan);
        void Include(DateTimeOffset? date)
        {
            if (date is not null && (next is null || date < next)) next = date;
        }
    }

    private void Publish<T>(Channel channel, string method, T data)
    {
        foreach (var subscription in channel.Subscribers.Values) Deliver(channel, subscription, method, data);
    }

    private void Deliver<T>(Channel channel, Subscription subscription, string method, T data)
    {
        // Each subscription has its own ordered, bounded delivery chain. Slow readers reconnect by cursor.
        if (subscription.Stopped) return;
        if (subscription.Pending == 16)
        {
            subscription.Stopped = true;
            subscription.Caller.Abort();
            return;
        }
        subscription.Pending++;
        subscription.Delivery = subscription.Delivery.ContinueWith(async _ =>
        {
            try
            {
                if (!subscription.Active && method != "ChatChannelInvalidated") return;
                var caller = subscription.Caller;
                using var timeout = CancellationTokenSource.CreateLinkedTokenSource(caller.ConnectionAborted);
                timeout.CancelAfter(TimeSpan.FromSeconds(5));
                await _hub.Clients.Client(caller.ConnectionId).SendAsync(method,
                    new ChatDelivery<T>(channel.Scope, subscription.Id, data), timeout.Token);
            }
            catch (Exception)
            {
                if (subscription.Active) subscription.Caller.Abort();
            }
            finally { lock (_gate) subscription.Pending--; }
        }, CancellationToken.None, TaskContinuationOptions.None, TaskScheduler.Default).Unwrap();
    }

    private static ChatBoundary Boundary(Channel channel, DateTimeOffset now) =>
        new(channel.Generation, channel.Messages.TryPeek(out var first) ? first.Sequence : channel.Sequence + 1,
            channel.Sequence, now);

    private static void TrimRate(Queue<DateTimeOffset> rate, DateTimeOffset now)
    {
        while (rate.TryPeek(out var time) && time <= now - RateWindow) rate.Dequeue();
    }

    internal static void ValidateCursor(ChatCursor? cursor)
    {
        if (cursor is { Sequence: < 0 } || cursor?.Generation == Guid.Empty)
            throw Failure("validation", "Cursor inválido.");
    }

    private static void ValidateOperationTime(Guid id, DateTimeOffset now)
    {
        Span<byte> uuid = stackalloc byte[16];
        id.TryWriteBytes(uuid, bigEndian: true, out _);
        long milliseconds = 0;
        foreach (var value in uuid[..6]) milliseconds = (milliseconds << 8) | value;
        if ((uuid[8] & 0xc0) != 0x80 || milliseconds > (now + OperationClockSkew).ToUnixTimeMilliseconds())
            throw Failure("validation", "Identificador de envio inválido.");
        if (milliseconds <= (now - OperationLifetime).ToUnixTimeMilliseconds())
            throw Failure("operationExpired", "A janela do envio terminou. O resultado anterior permanece incerto.");
    }

    private static void ValidateText(string? text, int maxScalars, bool allowLineFeed = false)
    {
        if (string.IsNullOrWhiteSpace(text) || text.Length > maxScalars * 2)
            throw Failure("validation", "Informe um texto válido dentro do limite.");
        try
        {
            if (Utf8.GetByteCount(text) <= 2000 && text.EnumerateRunes().Count() <= maxScalars &&
                !text.EnumerateRunes().Any(rune => (Rune.IsControl(rune) && !(allowLineFeed && rune.Value == '\n')) ||
                    rune.Value is 0x061C or 0x200E or 0x200F or >= 0x202A and <= 0x202E or >= 0x2066 and <= 0x2069))
                return;
        }
        catch (EncoderFallbackException) { }
        throw Failure("validation", "O texto contém caracteres inválidos ou excede o limite.");
    }

    internal static HubException Failure(string code, string message) => new($"[CHAT:{code}] {message}");

    public void Dispose()
    {
        lock (_gate)
        {
            _disposed = true;
            _timer.Dispose();
            _channels.Clear();
        }
    }

    private sealed class Channel(ChatScope scope)
    {
        internal ChatScope Scope { get; } = scope;
        internal Guid Generation { get; } = Guid.NewGuid();
        internal long Sequence { get; set; }
        internal DateTimeOffset? Deadline { get; set; }
        internal Queue<ChatMessage> Messages { get; } = new();
        internal Queue<Guid> ReceiptOrder { get; } = new();
        internal Dictionary<Guid, Receipt> Receipts { get; } = new();
        internal Queue<DateTimeOffset> Rate { get; } = new();
        internal Dictionary<string, Subscription> Subscribers { get; } = new(StringComparer.Ordinal);
    }

    private sealed record Receipt(byte[] Digest, string Name, long Sequence, DateTimeOffset Expires);
    private sealed class Subscription(HubCallerContext caller, string name)
    {
        internal Guid Id { get; } = Guid.NewGuid();
        internal HubCallerContext Caller { get; } = caller;
        internal string Name { get; } = name;
        internal Task Delivery { get; set; } = Task.CompletedTask;
        internal int Pending { get; set; }
        internal bool Stopped { get; set; }
        internal volatile bool Active = true;
    }
}
