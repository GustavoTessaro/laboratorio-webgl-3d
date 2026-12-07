using System.Reflection;
using Laboratorio.Collaboration.Hubs;
using Laboratorio.Collaboration.Data;
using Laboratorio.Collaboration.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.SignalR;

var builder = WebApplication.CreateBuilder(args);
var frontendOrigins = builder.Configuration
    .GetSection("FrontendOrigins")
    .Get<string[]>()
    ?? [];
if (builder.Environment.IsProduction() && frontendOrigins.Length == 0)
{
    throw new InvalidOperationException(
        "Configure FrontendOrigins com a origem HTTPS exata do frontend em produção.");
}

foreach (var origin in frontendOrigins)
{
    if (!Uri.TryCreate(origin, UriKind.Absolute, out var parsedOrigin) ||
        parsedOrigin.Scheme is not ("http" or "https") ||
        parsedOrigin.GetLeftPart(UriPartial.Authority) != origin ||
        origin.Contains('*') ||
        (builder.Environment.IsProduction() && parsedOrigin.Scheme != Uri.UriSchemeHttps))
    {
        throw new InvalidOperationException(
            $"Origem CORS inválida: '{origin}'. Configure apenas origens exatas, sem caminhos ou curingas.");
    }
}

builder.Services.AddCors(options => options.AddPolicy("Frontend", policy =>
{
    policy.WithOrigins(frontendOrigins)
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials();
}));
var capacity = builder.Configuration.GetSection("CollaborationCapacity").Get<CollaborationCapacity>() ?? new();
if (capacity.Connections is < 1 or > 100 || capacity.Participants < 1 || capacity.Participants > capacity.Connections ||
    capacity.PublicParticipantReserve is < 0 or > 30)
    throw new InvalidOperationException("Configure de 1 a 100 conexões e um limite de participantes compatível.");
builder.Services.AddSingleton(capacity);
var temporaryRooms = builder.Configuration.GetSection("TemporaryRooms").Get<TemporaryRoomOptions>() ?? new();
if (temporaryRooms.Rooms is < 1 or > 10 || temporaryRooms.ParticipantsPerRoom is < 1 or > 10)
    throw new InvalidOperationException("Configure de 1 a 10 salas temporárias e participantes por sala.");
builder.Services.AddSingleton(temporaryRooms);
builder.Services.AddSingleton<TemporaryRooms>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<CollaborationLimits>();
var chatOptions = builder.Configuration.GetSection("Chat").Get<ChatOptions>() ?? new ChatOptions();
builder.Services.AddSingleton(chatOptions);
builder.Services.AddSingleton<ChatService>();
builder.Services.AddSingleton<CollaborationLimitFilter>();
builder.Services.AddSignalR(options =>
{
    options.MaximumReceiveMessageSize = 256 * 1024;
    options.AddFilter<CollaborationLimitFilter>();
    options.AddFilter<RoomInvocationOrder>();
});
builder.Services.AddSingleton<RoomInvocationOrder>();
builder.Services.AddSingleton<RoomDirectory>();
builder.Services.AddSingleton<RoomStorageCleanup>();
var persistenceProvider = builder.Configuration["Persistence:Provider"]
    ?? (builder.Environment.IsDevelopment() ? "Sqlite" : "SqlServer");
var roomConnectionString = builder.Configuration.GetConnectionString("RoomDatabase");
switch (persistenceProvider.ToLowerInvariant())
{
    case "sqlite":
        Directory.CreateDirectory(Path.Combine(builder.Environment.ContentRootPath, "App_Data"));
        roomConnectionString ??= $"Data Source={Path.Combine(
            builder.Environment.ContentRootPath,
            "App_Data",
            "laboratorio-collaboration.db")}";
        builder.Services.AddDbContextFactory<RoomDbContext>(options => options.UseSqlite(roomConnectionString));
        break;
    case "sqlserver":
        if (string.IsNullOrWhiteSpace(roomConnectionString))
        {
            throw new InvalidOperationException(
                "Configure ConnectionStrings:RoomDatabase por ambiente para usar SQL Server.");
        }

        builder.Services.AddDbContextFactory<RoomDbContext>(options => options.UseSqlServer(
            roomConnectionString,
            sqlServer => sqlServer.EnableRetryOnFailure(
                maxRetryCount: 3,
                maxRetryDelay: TimeSpan.FromSeconds(5),
                errorNumbersToAdd: null)));
        break;
    default:
        throw new InvalidOperationException(
            $"Provedor de persistência desconhecido: {persistenceProvider}.");
}

builder.Services.AddSingleton(serviceProvider => new RoomPersistenceProvider(
    serviceProvider.GetRequiredService<IDbContextFactory<RoomDbContext>>(),
    builder.Configuration.GetValue<bool?>("Persistence:ApplyMigrationsOnStartup")
        ?? builder.Environment.IsDevelopment(),
    serviceProvider.GetRequiredService<ILogger<RoomPersistenceProvider>>()));
builder.Services.AddHostedService(serviceProvider =>
    serviceProvider.GetRequiredService<RoomPersistenceProvider>());
builder.Services.AddHostedService<LockLeaseCleanupService>();

var app = builder.Build();
var temporaryService = app.Services.GetRequiredService<TemporaryRooms>();
if (temporaryRooms.Enabled && !temporaryService.IsEnabled)
    app.Logger.LogWarning("Salas temporárias indisponíveis. Configure uma chave aleatória de 32 bytes em Base64.");
app.UseCors("Frontend");
app.Use(async (context, next) =>
{
    // Browser WebSockets do not enforce CORS; apply the same allowlist before SignalR.
    if (context.Request.Path.StartsWithSegments("/hubs/laboratory") &&
        context.Request.Headers.TryGetValue("Origin", out var requestOrigin) &&
        (requestOrigin.Count != 1 || !frontendOrigins.Contains(requestOrigin[0], StringComparer.Ordinal)))
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return;
    }
    if (HttpMethods.IsPost(context.Request.Method) &&
        context.Request.Path.Equals("/hubs/laboratory/negotiate", StringComparison.OrdinalIgnoreCase))
    {
        var limits = context.RequestServices.GetRequiredService<CollaborationLimits>();
        if (limits.IsFull)
        {
            context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            await context.Response.WriteAsync(CollaborationLimits.ConnectionsFull);
            return;
        }
        var delay = limits.CheckNegotiation(CollaborationLimitFilter.Origin(context));
        if (delay > 0)
        {
            context.Response.StatusCode = StatusCodes.Status429TooManyRequests;
            context.Response.Headers.RetryAfter = ((delay + 999) / 1000).ToString();
            await context.Response.WriteAsync($"[ROOM:rate:{delay}] Aguarde antes de tentar outra conexão.");
            return;
        }
    }
    await next(context);
});
app.MapGet("/", () => Results.Ok(new
{
    service = "Laboratório WebGL 3D Collaboration",
    protocolVersion = Laboratorio.Collaboration.Contracts.CollaborationProtocol.Version,
    version = typeof(Program).Assembly.GetName().Version?.ToString(3),
    revision = typeof(Program).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion,
    room = "laboratorio-principal",
    temporaryRoomsEnabled = temporaryService.IsEnabled,
    temporaryRoomCreationEnabled = temporaryService.AcceptsNewRooms,
    temporarySceneSeedVersion = SceneSeed.CurrentSchema,
    sceneSchemaVersion = SceneSeed.CurrentSchema,
    temporaryRoomParticipantCapacity = temporaryRooms.ParticipantsPerRoom,
    chatVersion = chatOptions.Enabled ? 1 : (int?)null,
}));
app.MapGet("/health/live", () => Results.Ok(new { status = "alive" }));
app.MapGet("/health/ready", (RoomPersistenceProvider persistence, HttpContext context) =>
{
    context.Response.Headers.CacheControl = "no-store";
    var ready = persistence.IsReady;
    return Results.Json(new { status = ready ? "ready" : "unavailable" },
        statusCode: ready ? StatusCodes.Status200OK : StatusCodes.Status503ServiceUnavailable);
});
app.MapHub<LaboratoryHub>("/hubs/laboratory");
app.Run();

public partial class Program { }
