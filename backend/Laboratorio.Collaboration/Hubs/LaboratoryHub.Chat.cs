using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Services;

namespace Laboratorio.Collaboration.Hubs;

public sealed partial class LaboratoryHub
{
    public ChatHistory JoinGlobalChat(string displayName, ChatCursor? cursor)
    {
        chat.RequireEnabled();
        ChatService.ValidateCursor(cursor);
        return rooms.SubscribeGlobal(Context.ConnectionId, Context, ChatService.ValidateName(displayName), cursor);
    }

    public ChatHistory JoinRoomChat(ChatCursor? cursor)
    {
        chat.RequireEnabled();
        var name = store.ParticipantName(Context.ConnectionId)
            ?? throw ChatService.Failure("subscription", "Entre na sala para acessar seu chat.");
        return chat.Join(Room.Id, persistence.ChatDeadline, Context, ChatService.ValidateName(name), cursor);
    }

    public ChatHistory GetChatHistory(ChatScope scope, Guid subscriptionId, ChatCursor? cursor)
    {
        chat.RequireEnabled();
        return chat.History(Room?.Id, Context.ConnectionId, scope, subscriptionId, cursor);
    }

    public ChatReceipt SendChatMessage(ChatSendRequest request)
    {
        chat.RequireEnabled();
        return chat.Send(Room?.Id, Context.ConnectionId, request);
    }

    public void LeaveChat(ChatScope scope, Guid subscriptionId)
    {
        chat.RequireEnabled();
        if (scope == ChatScope.Global)
        {
            rooms.UnsubscribeGlobal(Context.ConnectionId, subscriptionId);
            _ = CollaborationLimitFilter.ExpireUnjoinedConnectionAsync(Context, limits, rooms);
        }
        else chat.Leave(Room?.Id, Context.ConnectionId, scope, subscriptionId);
    }

    public async Task LeaveRoom()
    {
        var id = Context.ConnectionId;
        await Groups.RemoveFromGroupAsync(id, Room.Id);
        rooms.LeaveScene(id, Room);
        chat.Revoke(Room.Id, id, "left");
        await NotifyDepartureAsync();
    }
}
