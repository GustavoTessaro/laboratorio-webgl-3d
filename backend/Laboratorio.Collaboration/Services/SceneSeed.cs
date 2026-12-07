using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Laboratorio.Collaboration.Contracts;

namespace Laboratorio.Collaboration.Services;

internal sealed record SceneSeed(EntityDto[] Entities, RoomLightingDto Lighting, RoomParticlesDto Particles, string Hash)
{
    public const int CurrentSchema = 2;
    private const int MaximumBytes = 192 * 1024;
    private static readonly JsonSerializerOptions Wire = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        PropertyNameCaseInsensitive = false,
        NumberHandling = JsonNumberHandling.Strict
    };
    private static readonly string[] Vector = ["x", "y", "z"];

    internal static SceneSeed? Parse(JsonElement? document)
    {
        if (document is null) return null;
        var raw = document.Value;
        if (Encoding.UTF8.GetByteCount(raw.GetRawText()) > MaximumBytes)
            throw new InvalidOperationException("A cena excede 192 KiB para criação compartilhada.");
        CheckTree(raw, 0);
        Require(raw, "format", "schemaVersion", "scene");
        var schema = raw.GetProperty("schemaVersion").GetInt32();
        if (raw.GetProperty("format").GetString() != "laboratorio-webgl-3d-scene" || schema is not (1 or CurrentSchema))
            throw new InvalidOperationException("Formato ou versão de cena incompatível.");
        var scene = raw.GetProperty("scene");
        Require(scene, "objects", "lighting", "particles");
        var objects = scene.GetProperty("objects");
        var effects = scene.GetProperty("particles");
        if (objects.ValueKind != JsonValueKind.Array || objects.GetArrayLength() > RoomLimits.Entities ||
            effects.ValueKind != JsonValueKind.Array || effects.GetArrayLength() > 4)
            throw new InvalidOperationException("A cena excede os limites de objetos ou partículas.");
        var entities = objects.EnumerateArray().Select(item => ValidateEntity(item, schema)).ToArray();
        if (entities.Select(x => x.Id).Distinct(StringComparer.Ordinal).Count() != entities.Length)
            throw new InvalidOperationException("Há objetos com IDs duplicados.");
        ModelCatalog.ValidateBudget(entities);

        var lighting = LightingSettings.Default.Settings;
        foreach (var group in scene.GetProperty("lighting").EnumerateObject())
            lighting = LightingSettings.Apply(lighting, group.Name, group.Value);
        var particles = ParticleSettings.Default.Effects;
        var ids = new HashSet<string>();
        foreach (var item in effects.EnumerateArray())
        {
            var id = item.GetProperty("id").GetString()?.ToLowerInvariant() ?? "";
            if (!ids.Add(id)) throw new InvalidOperationException("Há efeitos com IDs duplicados.");
            var patch = JsonSerializer.SerializeToElement(item.EnumerateObject().Where(x => x.Name != "id")
                .ToDictionary(x => x.Name, x => x.Value));
            particles = ParticleSettings.Apply(particles, new("add", id, patch));
        }
        var lights = new RoomLightingDto(0, lighting);
        var points = new RoomParticlesDto(0, particles);
        using var buffer = new MemoryStream();
        using (var writer = new Utf8JsonWriter(buffer))
            RoomPersistenceService.WriteCanonicalProperties(writer, JsonSerializer.SerializeToElement(new { entities, lights, points }));
        return new(entities, lights, points, Convert.ToHexString(SHA256.HashData(buffer.ToArray())));
    }

    private static EntityDto ValidateEntity(JsonElement input, int schema)
    {
        string[] fields = ["id", "name", "type", "color", "materialMode", "position", "rotation", "scale",
            "animation", "geometryParameters", "materialSettings", "trajectory"];
        if (schema == 1) Require(input, fields);
        else if (input.ValueKind != JsonValueKind.Object || fields.Any(key => !input.TryGetProperty(key, out _)) ||
            input.EnumerateObject().Any(property => !fields.Contains(property.Name)
                && property.Name is not ("modelAppearance" or "physics")))
            throw new InvalidOperationException("Estrutura do arquivo de cena inválida.");
        foreach (var name in new[] { "position", "rotation", "scale" }) Require(input.GetProperty(name), Vector);
        Require(input.GetProperty("animation"), "enabled", "axis", "speed");
        if (input.GetProperty("trajectory") is { ValueKind: JsonValueKind.Object } trajectory &&
            trajectory.TryGetProperty("points", out var points) && points.ValueKind != JsonValueKind.Null)
            foreach (var point in points.EnumerateArray()) Require(point, Vector);
        var entity = input.Deserialize<EntityDto>(Wire)!;
        if (!Guid.TryParseExact(entity.Id, "D", out var id)) throw new InvalidOperationException("ID de objeto inválido.");
        return RoomStateStore.CanonicalizeEntity(entity with
        {
            Id = id.ToString(),
            MaterialSettings = MaterialSettings.Normalize(entity.MaterialSettings)
        });
    }

    private static void Require(JsonElement node, params string[] keys)
    {
        if (node.ValueKind != JsonValueKind.Object || node.EnumerateObject().Count() != keys.Length ||
            keys.Any(key => !node.TryGetProperty(key, out _)))
            throw new InvalidOperationException("Estrutura do arquivo de cena inválida.");
    }

    private static void CheckTree(JsonElement node, int depth)
    {
        if (depth > 10) throw new InvalidOperationException("Estrutura de cena excessivamente complexa.");
        if (node.ValueKind == JsonValueKind.Object)
        {
            var keys = new HashSet<string>(StringComparer.Ordinal);
            foreach (var property in node.EnumerateObject())
            {
                if (property.Name is "__proto__" or "prototype" or "constructor" || !keys.Add(property.Name))
                    throw new InvalidOperationException("Propriedade inválida ou duplicada na cena.");
                CheckTree(property.Value, depth + 1);
            }
        }
        else if (node.ValueKind == JsonValueKind.Array)
        {
            if (node.GetArrayLength() > RoomLimits.Entities) throw new InvalidOperationException("Lista de cena excede os limites.");
            foreach (var child in node.EnumerateArray()) CheckTree(child, depth + 1);
        }
        else if (node.ValueKind == JsonValueKind.Number && (!node.TryGetDouble(out var number) || !double.IsFinite(number)))
            throw new InvalidOperationException("A cena contém um número inválido.");
    }
}
