using Microsoft.EntityFrameworkCore;

namespace Laboratorio.Collaboration.Data;

public sealed class RoomDbContext(DbContextOptions<RoomDbContext> options) : DbContext(options)
{
    public DbSet<RoomRecord> Rooms => Set<RoomRecord>();
    public DbSet<RoomEntityRecord> RoomEntities => Set<RoomEntityRecord>();
    public DbSet<EntityCreationReceipt> EntityCreationReceipts => Set<EntityCreationReceipt>();
    public DbSet<EnvironmentReceipt> EnvironmentReceipts => Set<EnvironmentReceipt>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<EntityCreationReceipt>(entity =>
        {
            entity.ToTable("EntityCreationReceipts");
            entity.HasKey(item => new { item.RoomId, item.OperationId });
            entity.HasIndex(item => new { item.RoomId, item.EntityId }).IsUnique();
            entity.Property(item => item.RoomId).HasMaxLength(128);
            entity.Property(item => item.EntityId).HasMaxLength(36).IsRequired();
            entity.Property(item => item.PayloadHash).HasMaxLength(64).IsRequired();
        });
        modelBuilder.Entity<EnvironmentReceipt>(entity =>
        {
            entity.ToTable("RoomEnvironmentReceipts");
            entity.HasKey(item => new { item.RoomId, item.OperationId });
            entity.Property(item => item.RoomId).HasMaxLength(128);
            entity.HasOne<RoomRecord>().WithMany().HasForeignKey(item => item.RoomId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.Property(item => item.EnvironmentId).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Mode).HasMaxLength(7).IsRequired();
        });
        modelBuilder.Entity<RoomRecord>(entity =>
        {
            entity.ToTable("Rooms");
            entity.HasKey(room => room.RoomId);
            entity.Property(room => room.RoomId).HasMaxLength(128);
            entity.Property(room => room.UpdatedAtUtc).IsRequired();
            entity.Property(room => room.Kind).HasConversion<string>().HasMaxLength(9)
                .HasDefaultValue(RoomKind.Public);
            entity.Property(room => room.Name).HasMaxLength(64).HasDefaultValue("Laboratório principal");
            entity.Property(room => room.AccessCodeDigest).HasMaxLength(32).IsFixedLength();
            entity.Property(room => room.ManagementCredentialDigest).HasMaxLength(32).IsFixedLength();
            entity.Property(room => room.CreationSceneHash).HasMaxLength(64);
            entity.HasIndex(room => room.AccessCodeDigest).IsUnique()
                .HasFilter("[AccessCodeDigest] IS NOT NULL");
            entity.HasIndex(room => new { room.Kind, room.ExpiresAtUtc });
            entity.Property(room => room.LightingJson).HasMaxLength(2048);
            entity.Property(room => room.ParticlesJson).HasMaxLength(2048);
        });

        modelBuilder.Entity<RoomEntityRecord>(entity =>
        {
            entity.ToTable("RoomEntities");
            entity.HasKey(item => new { item.RoomId, item.Id });
            entity.Property(item => item.RoomId).HasMaxLength(128);
            entity.Property(item => item.Id).HasMaxLength(36);
            entity.Property(item => item.Name).HasMaxLength(64).IsRequired();
            entity.Property(item => item.Type).HasMaxLength(16).IsRequired();
            entity.Property(item => item.GeometryParametersJson).HasMaxLength(1024);
            entity.Property(item => item.Color).HasMaxLength(7).IsRequired();
            entity.Property(item => item.MaterialMode).HasMaxLength(16).IsRequired();
            entity.Property(item => item.MaterialSettingsJson).HasMaxLength(1024);
            entity.Property(item => item.AnimationAxis).HasMaxLength(1).IsRequired();
            entity.Property(item => item.TrajectoryJson).HasMaxLength(2048);
            entity.Property(item => item.ModelAppearanceJson).HasMaxLength(2048);
            entity.Property(item => item.PhysicsJson).HasMaxLength(256);
            entity.Property(item => item.LastEditor).HasMaxLength(32);
            entity.HasOne<RoomRecord>()
                .WithMany()
                .HasForeignKey(item => item.RoomId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}

public sealed class EnvironmentReceipt
{
    public string RoomId { get; init; } = string.Empty;
    public Guid OperationId { get; set; }
    public string EnvironmentId { get; set; } = string.Empty;
    public string Mode { get; set; } = string.Empty;
    public int CatalogVersion { get; set; }
}

public enum RoomKind { Public, Temporary }

public sealed class RoomRecord
{
    public string RoomId { get; init; } = string.Empty;
    public RoomKind Kind { get; init; }
    public string Name { get; set; } = "Laboratório principal";
    public DateTime? CreatedAtUtc { get; init; }
    public DateTime? ExpiresAtUtc { get; init; }
    public DateTime? ClosedAtUtc { get; set; }
    public string? CreationSceneHash { get; init; }
    public DateTime? EmptySinceUtc { get; set; }
    public byte[]? AccessCodeDigest { get; init; }
    public byte[]? ManagementCredentialDigest { get; init; }
    public DateTime UpdatedAtUtc { get; set; }
    public string? LightingJson { get; set; }
    public string? ParticlesJson { get; set; }
}

public sealed class RoomEntityRecord
{
    public string RoomId { get; set; } = string.Empty;
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    public string? GeometryParametersJson { get; set; }
    public string Color { get; set; } = string.Empty;
    public string MaterialMode { get; set; } = string.Empty;
    public string? MaterialSettingsJson { get; set; }
    public double PositionX { get; set; }
    public double PositionY { get; set; }
    public double PositionZ { get; set; }
    public double RotationX { get; set; }
    public double RotationY { get; set; }
    public double RotationZ { get; set; }
    public double ScaleX { get; set; }
    public double ScaleY { get; set; }
    public double ScaleZ { get; set; }
    public bool AnimationEnabled { get; set; }
    public string AnimationAxis { get; set; } = string.Empty;
    public double AnimationSpeed { get; set; }
    public string? TrajectoryJson { get; set; }
    public string? ModelAppearanceJson { get; set; }
    public string? PhysicsJson { get; set; }
    public string? LastEditor { get; set; }
}
