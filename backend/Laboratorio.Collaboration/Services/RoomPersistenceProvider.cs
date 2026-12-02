using Laboratorio.Collaboration.Data;
using Microsoft.EntityFrameworkCore;

namespace Laboratorio.Collaboration.Services;

public sealed class RoomPersistenceProvider(
    IDbContextFactory<RoomDbContext> factory,
    bool applyMigrations,
    ILogger<RoomPersistenceProvider> logger) : BackgroundService
{
    private volatile bool _ready;
    internal bool IsReady => _ready;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var context = await factory.CreateDbContextAsync(stoppingToken);
                await VerifySchemaAsync(context, applyMigrations, stoppingToken);
                _ready = true;
                return;
            }
            catch (Exception error) when (RoomPersistenceService.IsTransientDatabaseFailure(error))
            {
                logger.LogWarning("Persistência indisponível. A inicialização será repetida.");
                await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);
            }
        }
    }

    internal static async Task VerifySchemaAsync(RoomDbContext context, bool migrate, CancellationToken cancellationToken)
    {
        if (migrate)
            await context.Database.MigrateAsync(cancellationToken);
        else if ((await context.Database.GetPendingMigrationsAsync(cancellationToken)).Any())
            throw new InvalidOperationException("Aplique as migrations pendentes antes de iniciar a colaboração.");
    }
}
