using Laboratorio.Collaboration.Services;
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
            ((LaboratoryHub)context.Hub).Room = room;
            return await next(context);
        }
        finally { room.Order.Release(); }
    }
}
