using Laboratorio.Collaboration.Contracts;
using Laboratorio.Collaboration.Hubs;
using Microsoft.AspNetCore.SignalR;

namespace Laboratorio.Collaboration.Services;

public sealed class LockLeaseCleanupService(
    RoomDirectory rooms,
    IHubContext<LaboratoryHub> hubContext,
    ILogger<LockLeaseCleanupService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(2));
        while (await timer.WaitForNextTickAsync(stoppingToken))
            await SweepOnceAsync(stoppingToken);
    }

    internal async Task SweepOnceAsync(CancellationToken stoppingToken)
    {
        await Task.WhenAll(rooms.RoomIds().Select(id => SweepAsync(id, stoppingToken)));
        rooms.EvictIdle();
    }

    private async Task SweepAsync(string id, CancellationToken stoppingToken)
    {
        using var use = rooms.Existing(id);
        if (use is null || !use.Room.Load.IsCompletedSuccessfully || !use.Room.Order.Wait(0)) return;
        try
        {
            if (use.Room.Persistence.TerminationReason is { } reason)
                await rooms.RetireAsync(use.Room, reason);
            else
                await ExpireAsync(use.Room.Store, stoppingToken);
        }
        finally { use.Room.Order.Release(); }
    }

    private async Task ExpireAsync(RoomStateStore store, CancellationToken stoppingToken)
    {
        var discardedPreviews = new HashSet<string>(StringComparer.Ordinal);
        foreach (var expiredLock in store.ExpireLocks(id => { discardedPreviews.Add(id); }))
        {
            try
            {
                if (discardedPreviews.Contains(expiredLock.EntityId))
                    await LaboratoryHub.BroadcastConfirmedAsync(
                        hubContext.Clients.Group(store.RoomId), store, expiredLock.EntityId, stoppingToken);
                await hubContext.Clients.Group(store.RoomId)
                    .SendAsync("LockChanged", new EditLockDto(
                        expiredLock.EntityId,
                        string.Empty,
                        string.Empty), stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception exception)
            {
                logger.LogWarning(exception, "Falha ao notificar expiração de bloqueio {EntityId}", expiredLock.EntityId);
            }
        }
    }
}
