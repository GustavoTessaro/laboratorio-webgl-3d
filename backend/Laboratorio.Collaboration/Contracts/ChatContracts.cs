namespace Laboratorio.Collaboration.Contracts;

public enum ChatScope { Global, Room }

public sealed record ChatCursor(Guid Generation, long Sequence);
public sealed record ChatSendRequest(ChatScope Scope, Guid SubscriptionId, Guid MessageId, string Text, Guid Generation)
{
    public override string ToString() => nameof(ChatSendRequest);
}
public sealed record ChatMessage(Guid Id, ChatScope Scope, string DisplayName, string Text,
    DateTimeOffset CreatedAtUtc, DateTimeOffset ExpiresAtUtc, long Sequence, Guid Generation)
{
    public override string ToString() => nameof(ChatMessage);
}
public sealed record ChatBoundary(Guid Generation, long FirstRetainedSequence, long LastSequence,
    DateTimeOffset ServerTimeUtc);
public sealed record ChatHistory(ChatScope Scope, Guid SubscriptionId, ChatBoundary Boundary,
    bool Truncated, bool HasMore, ChatMessage[] Messages);
public sealed record ChatReceipt(Guid Id, Guid Generation, long Sequence, bool Duplicate);
public sealed record ChatInvalidation(Guid Generation, string Reason);
public sealed record ChatDelivery<T>(ChatScope Scope, Guid SubscriptionId, T Data);
