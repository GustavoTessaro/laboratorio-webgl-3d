using Laboratorio.Collaboration.Services;
using Laboratorio.Collaboration.Contracts;
using Microsoft.AspNetCore.SignalR;

namespace Laboratorio.Collaboration.Hubs;

internal sealed class RoomInvocationOrder(RoomDirectory rooms) : IHubFilter
{
    public async ValueTask<object?> InvokeMethodAsync(HubInvocationContext context,
        Func<HubInvocationContext, ValueTask<object?>> next)
    {
        if (context.HubMethodName is nameof(LaboratoryHub.JoinRoom) or nameof(LaboratoryHub.JoinTemporaryRoom)
            or nameof(LaboratoryHub.CreateTemporaryRoom) or nameof(LaboratoryHub.CloseTemporaryRoom))
            return await next(context);

        // Global operations never open a room context or depend on persistence readiness.
        if (context.HubMethodName == nameof(LaboratoryHub.JoinGlobalChat) ||
            (context.HubMethodName is nameof(LaboratoryHub.GetChatHistory) or nameof(LaboratoryHub.LeaveChat) &&
             context.HubMethodArguments[0] is ChatScope scope && scope != ChatScope.Room) ||
            (context.HubMethodName == nameof(LaboratoryHub.SendChatMessage) &&
             context.HubMethodArguments[0] is not ChatSendRequest { Scope: ChatScope.Room }))
            return await next(context);

        var id = context.Context.ConnectionId;
        using var use = rooms.ForConnection(id) ??
            throw new HubException("[ROOM:validation] Entre na sala antes de participar.");
        var room = use.Room;
        await room.Order.WaitAsync(context.Context.ConnectionAborted);
        try
        {
            if (!rooms.IsAdmitted(id, room))
                throw new HubException("[ROOM:validation] A conexão não pertence mais à sala.");
            try { room.Persistence.EnsureRoomAvailable(); }
            catch (RoomUnavailableException error)
            {
                await rooms.RetireAsync(room, error.Reason);
                throw new HubException($"[ROOM:{error.Reason}] {error.Message}");
            }
            // A potentially committed close must be resolved before serving room chat.
            if (!room.Persistence.IsReady && context.HubMethodName is
                nameof(LaboratoryHub.JoinRoomChat) or nameof(LaboratoryHub.SendChatMessage) or nameof(LaboratoryHub.GetChatHistory))
                throw ChatService.Failure("transient", "A sala ainda está em recuperação.");
            ((LaboratoryHub)context.Hub).Room = room;
            return await next(context);
        }
        finally { room.Order.Release(); }
    }
}
