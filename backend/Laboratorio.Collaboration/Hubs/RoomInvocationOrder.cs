using Laboratorio.Collaboration.Services;
using Microsoft.AspNetCore.SignalR;

namespace Laboratorio.Collaboration.Hubs;

internal sealed class RoomInvocationOrder(RoomDirectory rooms) : IHubFilter
{
    public async ValueTask<object?> InvokeMethodAsync(HubInvocationContext context,
        Func<HubInvocationContext, ValueTask<object?>> next)
    {
        if (context.HubMethodName is nameof(LaboratoryHub.JoinRoom) or nameof(LaboratoryHub.JoinTemporaryRoom)
            or nameof(LaboratoryHub.CreateTemporaryRoom))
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
            catch (RoomUnavailableException error) { throw new HubException("[ROOM:validation] " + error.Message); }
            ((LaboratoryHub)context.Hub).Room = room;
            return await next(context);
        }
        finally { room.Order.Release(); }
    }
}
