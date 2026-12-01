BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261201211751_AddEntityCreationReceipts'
)
BEGIN
    CREATE TABLE [EntityCreationReceipts] (
        [RoomId] nvarchar(128) NOT NULL,
        [OperationId] uniqueidentifier NOT NULL,
        [EntityId] nvarchar(36) NOT NULL,
        [PayloadHash] nvarchar(64) NOT NULL,
        CONSTRAINT [PK_EntityCreationReceipts] PRIMARY KEY ([RoomId], [OperationId])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261201211751_AddEntityCreationReceipts'
)
BEGIN
    CREATE UNIQUE INDEX [IX_EntityCreationReceipts_RoomId_EntityId] ON [EntityCreationReceipts] ([RoomId], [EntityId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261201211751_AddEntityCreationReceipts'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261201211751_AddEntityCreationReceipts', N'10.0.9');
END;

COMMIT;
GO

