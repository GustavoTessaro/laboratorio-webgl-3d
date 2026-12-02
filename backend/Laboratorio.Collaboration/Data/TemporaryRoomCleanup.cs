using Laboratorio.Collaboration.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Laboratorio.Collaboration.Data;

public static class TemporaryRoomCleanup
{
    public static async Task<bool> DeleteExpiredAsync(
        RoomDbContext context, string roomId, DateTime utcNow, CancellationToken cancellationToken = default)
    {
        if (roomId == CollaborationProtocol.RoomId)
            return false;

        var inactiveSince = utcNow.AddHours(-2);
        var strategy = context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async token =>
        {
            await using var transaction = await context.Database.BeginTransactionAsync(token);
            var deleted = await context.Rooms
                .Where(room => room.RoomId == roomId && room.Kind == RoomKind.Temporary &&
                    (room.ExpiresAtUtc <= utcNow || room.EmptySinceUtc <= inactiveSince))
                .ExecuteDeleteAsync(token);
            if (deleted == 0)
                return false;

            // Entities and scoped environment receipts cascade. The older creation
            // receipt table has no FK and is removed in the same transaction.
            await context.EntityCreationReceipts.Where(receipt => receipt.RoomId == roomId)
                .ExecuteDeleteAsync(token);
            await transaction.CommitAsync(token);
            return true;
        }, cancellationToken);
    }
}
