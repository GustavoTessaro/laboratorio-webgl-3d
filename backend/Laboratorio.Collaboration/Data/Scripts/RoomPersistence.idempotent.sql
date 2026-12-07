SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261016104024_InitialRoomPersistence'
)
BEGIN
    CREATE TABLE [Rooms] (
        [RoomId] nvarchar(128) NOT NULL,
        [UpdatedAtUtc] datetime2 NOT NULL,
        CONSTRAINT [PK_Rooms] PRIMARY KEY ([RoomId])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261016104024_InitialRoomPersistence'
)
BEGIN
    CREATE TABLE [RoomEntities] (
        [RoomId] nvarchar(128) NOT NULL,
        [Id] nvarchar(36) NOT NULL,
        [Name] nvarchar(64) NOT NULL,
        [Type] nvarchar(16) NOT NULL,
        [Color] nvarchar(7) NOT NULL,
        [MaterialMode] nvarchar(16) NOT NULL,
        [PositionX] float NOT NULL,
        [PositionY] float NOT NULL,
        [PositionZ] float NOT NULL,
        [RotationX] float NOT NULL,
        [RotationY] float NOT NULL,
        [RotationZ] float NOT NULL,
        [ScaleX] float NOT NULL,
        [ScaleY] float NOT NULL,
        [ScaleZ] float NOT NULL,
        [AnimationEnabled] bit NOT NULL,
        [AnimationAxis] nvarchar(1) NOT NULL,
        [AnimationSpeed] float NOT NULL,
        [LastEditor] nvarchar(32) NULL,
        CONSTRAINT [PK_RoomEntities] PRIMARY KEY ([RoomId], [Id]),
        CONSTRAINT [FK_RoomEntities_Rooms_RoomId] FOREIGN KEY ([RoomId]) REFERENCES [Rooms] ([RoomId]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261016104024_InitialRoomPersistence'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261016104024_InitialRoomPersistence', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126233514_AddGeometryParameters'
)
BEGIN
    ALTER TABLE [RoomEntities] ADD [GeometryParametersJson] nvarchar(1024) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126233514_AddGeometryParameters'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126233514_AddGeometryParameters', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235231_AddMaterialSettings'
)
BEGIN
    ALTER TABLE [RoomEntities] ADD [MaterialSettingsJson] nvarchar(1024) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235231_AddMaterialSettings'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126235231_AddMaterialSettings', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127000611_AddRoomLighting'
)
BEGIN
    ALTER TABLE [Rooms] ADD [LightingJson] nvarchar(2048) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127000611_AddRoomLighting'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127000611_AddRoomLighting', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127004156_AddRoomParticles'
)
BEGIN
    ALTER TABLE [Rooms] ADD [ParticlesJson] nvarchar(2048) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127004156_AddRoomParticles'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127004156_AddRoomParticles', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127011417_AddEntityTrajectory'
)
BEGIN
    ALTER TABLE [RoomEntities] ADD [TrajectoryJson] nvarchar(2048) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127011417_AddEntityTrajectory'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127011417_AddEntityTrajectory', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127174109_AddEnvironmentReceipts'
)
BEGIN
    CREATE TABLE [EnvironmentReceipts] (
        [OperationId] uniqueidentifier NOT NULL,
        [EnvironmentId] nvarchar(32) NOT NULL,
        [Mode] nvarchar(7) NOT NULL,
        [CatalogVersion] int NOT NULL,
        CONSTRAINT [PK_EnvironmentReceipts] PRIMARY KEY ([OperationId])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127174109_AddEnvironmentReceipts'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127174109_AddEnvironmentReceipts', N'10.0.9');
END;

COMMIT;
GO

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

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    ALTER TABLE [Rooms] ADD [AccessCodeDigest] binary(32) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    ALTER TABLE [Rooms] ADD [CreatedAtUtc] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    ALTER TABLE [Rooms] ADD [EmptySinceUtc] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    ALTER TABLE [Rooms] ADD [ExpiresAtUtc] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    ALTER TABLE [Rooms] ADD [Kind] nvarchar(9) NOT NULL DEFAULT N'Public';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    ALTER TABLE [Rooms] ADD [ManagementCredentialDigest] binary(32) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    ALTER TABLE [Rooms] ADD [Name] nvarchar(64) NOT NULL DEFAULT N'Laboratório principal';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    CREATE TABLE [RoomEnvironmentReceipts] (
        [RoomId] nvarchar(128) NOT NULL,
        [OperationId] uniqueidentifier NOT NULL,
        [EnvironmentId] nvarchar(32) NOT NULL,
        [Mode] nvarchar(7) NOT NULL,
        [CatalogVersion] int NOT NULL,
        CONSTRAINT [PK_RoomEnvironmentReceipts] PRIMARY KEY ([RoomId], [OperationId]),
        CONSTRAINT [FK_RoomEnvironmentReceipts_Rooms_RoomId] FOREIGN KEY ([RoomId]) REFERENCES [Rooms] ([RoomId]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    EXEC(N'INSERT INTO RoomEnvironmentReceipts (RoomId, OperationId, EnvironmentId, Mode, CatalogVersion)
    SELECT ''laboratorio-principal'', OperationId, EnvironmentId, Mode, CatalogVersion
    FROM EnvironmentReceipts;');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Rooms_AccessCodeDigest] ON [Rooms] ([AccessCodeDigest]) WHERE [AccessCodeDigest] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    CREATE INDEX [IX_Rooms_Kind_ExpiresAtUtc] ON [Rooms] ([Kind], [ExpiresAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202200036_AddTemporaryRoomPersistence'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261202200036_AddTemporaryRoomPersistence', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203012249_AddTemporaryRoomClosure'
)
BEGIN
    ALTER TABLE [Rooms] ADD [ClosedAtUtc] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203012249_AddTemporaryRoomClosure'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261203012249_AddTemporaryRoomClosure', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203031148_AddTemporaryRoomCreationSceneHash'
)
BEGIN
    ALTER TABLE [Rooms] ADD [CreationSceneHash] nvarchar(64) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203031148_AddTemporaryRoomCreationSceneHash'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261203031148_AddTemporaryRoomCreationSceneHash', N'10.0.9');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261207075217_AddModelAppearanceAndPhysics'
)
BEGIN
    ALTER TABLE [RoomEntities] ADD [ModelAppearanceJson] nvarchar(2048) NULL, [PhysicsJson] nvarchar(256) NULL;
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261207075217_AddModelAppearanceAndPhysics', N'10.0.9');
END;

COMMIT;
GO
