using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Data;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace Laboratorio.Collaboration.Tests;

public sealed class TemporaryRoomPersistenceTests
{
    [Fact]
    public async Task RoomKeysAllowRepeatedIdsAndCleanupRemovesOnlyTheExpiredRoom()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:;Foreign Keys=True");
        await connection.OpenAsync();
        await using var context = new RoomDbContext(new DbContextOptionsBuilder<RoomDbContext>()
            .UseSqlite(connection).Options);
        await context.Database.MigrateAsync();

        var now = new DateTime(2026, 12, 2, 18, 0, 0, DateTimeKind.Utc);
        var operationId = Guid.NewGuid();
        var entityId = Guid.NewGuid().ToString();
        var expired = NewRoom(now.AddHours(-2), 1);
        var active = NewRoom(now.AddHours(-1), 2);
        var publicRoom = new RoomRecord { RoomId = CollaborationProtocol.RoomId, UpdatedAtUtc = now };
        foreach (var room in new[] { publicRoom, expired, active })
        {
            context.Rooms.Add(room);
            context.RoomEntities.Add(new RoomEntityRecord { RoomId = room.RoomId, Id = entityId });
            context.EntityCreationReceipts.Add(new EntityCreationReceipt
            {
                RoomId = room.RoomId, OperationId = operationId, EntityId = entityId, PayloadHash = new string('A', 64)
            });
            context.EnvironmentReceipts.Add(new EnvironmentReceipt
            {
                RoomId = room.RoomId, OperationId = operationId, EnvironmentId = "empty-scene", Mode = "replace", CatalogVersion = 1
            });
        }
        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();
        Assert.Equal(3, await context.RoomEntities.CountAsync());
        Assert.Equal(3, await context.EntityCreationReceipts.CountAsync());
        Assert.Equal(3, await context.EnvironmentReceipts.CountAsync());
        var persisted = await context.Rooms.AsNoTracking().SingleAsync(room => room.RoomId == active.RoomId);
        Assert.Equal(active.Name, persisted.Name);
        Assert.Equal(active.ExpiresAtUtc, persisted.ExpiresAtUtc);
        Assert.Equal(active.ManagementCredentialDigest, persisted.ManagementCredentialDigest);
        Assert.False(await TemporaryRoomCleanup.DeleteExpiredAsync(context, active.RoomId, now));
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TRIGGER reject_receipt_cleanup BEFORE DELETE ON EntityCreationReceipts
            BEGIN SELECT RAISE(ABORT, 'simulated cleanup failure'); END;
            """);
        await Assert.ThrowsAsync<SqliteException>(() => TemporaryRoomCleanup.DeleteExpiredAsync(context, expired.RoomId, now));
        Assert.Equal(3, await context.Rooms.CountAsync());
        Assert.Equal(3, await context.RoomEntities.CountAsync());
        Assert.Equal(3, await context.EnvironmentReceipts.CountAsync());
        Assert.Equal(3, await context.EntityCreationReceipts.CountAsync());
        await context.Database.ExecuteSqlRawAsync("DROP TRIGGER reject_receipt_cleanup;");
        Assert.True(await TemporaryRoomCleanup.DeleteExpiredAsync(context, expired.RoomId, now));
        Assert.Equal(2, await context.RoomEntities.CountAsync());
        Assert.Equal(2, await context.EntityCreationReceipts.CountAsync());
        Assert.Equal(2, await context.EnvironmentReceipts.CountAsync());
        Assert.True(await context.RoomEntities.AnyAsync(entity => entity.RoomId == active.RoomId && entity.Id == entityId));
        Assert.False(await TemporaryRoomCleanup.DeleteExpiredAsync(context, expired.RoomId, now));
        Assert.True(await TemporaryRoomCleanup.DeleteExpiredAsync(context, active.RoomId, now.AddHours(24)));
        Assert.False(await TemporaryRoomCleanup.DeleteExpiredAsync(context, publicRoom.RoomId, now.AddYears(10)));
        var retained = await context.Rooms.SingleAsync();
        Assert.Equal(publicRoom.RoomId, retained.RoomId);
        Assert.Equal(RoomKind.Public, retained.Kind);
        Assert.Null(retained.ExpiresAtUtc);
        Assert.Equal(publicRoom.RoomId, (await context.RoomEntities.SingleAsync()).RoomId);
        Assert.Equal(publicRoom.RoomId, (await context.EntityCreationReceipts.SingleAsync()).RoomId);
        Assert.Equal(publicRoom.RoomId, (await context.EnvironmentReceipts.SingleAsync()).RoomId);
    }

    [Fact]
    public async Task AccessDigestIsUniqueAcrossTemporaryRooms()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = new RoomDbContext(new DbContextOptionsBuilder<RoomDbContext>()
            .UseSqlite(connection).Options);
        await context.Database.MigrateAsync();
        var now = DateTime.UtcNow;
        context.Rooms.Add(NewRoom(now, 1));
        await context.SaveChangesAsync();
        context.Rooms.Add(NewRoom(now, 1));
        await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync());
    }

    private static RoomRecord NewRoom(DateTime createdAt, byte marker) => new()
    {
        RoomId = Guid.NewGuid().ToString(),
        Kind = RoomKind.Temporary,
        Name = "Temporária",
        UpdatedAtUtc = createdAt,
        CreatedAtUtc = createdAt,
        EmptySinceUtc = createdAt,
        ExpiresAtUtc = createdAt.AddHours(24),
        AccessCodeDigest = Enumerable.Repeat(marker, 32).ToArray(),
        ManagementCredentialDigest = Enumerable.Repeat((byte)42, 32).ToArray()
    };
}
