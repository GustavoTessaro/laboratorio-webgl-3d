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

        var strategy = context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async token =>
        {
            await using var transaction = await context.Database.BeginTransactionAsync(token);
            var deleted = await EligibleRooms(context, utcNow)
                .Where(room => room.RoomId == roomId)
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

    internal static IQueryable<RoomRecord> EligibleRooms(RoomDbContext context, DateTime utcNow)
    {
        var inactiveSince = utcNow.AddHours(-2);
        // Creation requests may be issued up to 30 seconds ahead of server time.
        var retrySafe = utcNow.AddMinutes(-11);
        return context.Rooms.Where(room => room.Kind == RoomKind.Temporary &&
            room.RoomId != CollaborationProtocol.RoomId &&
            (room.ExpiresAtUtc <= utcNow || room.EmptySinceUtc <= inactiveSince ||
                (room.ClosedAtUtc != null && room.CreatedAtUtc <= retrySafe)));
    }
}
