using System.Text.RegularExpressions;
using Laboratorio.Collaboration.Contracts;

namespace Laboratorio.Collaboration.Services;

internal static class ExtendedEntitySettings
{
    private static readonly PhysicsDto PhysicsDefaults = new();
    private static readonly ModelAppearanceDto AppearanceDefaults = new();
    private static readonly MaterialSettingsDto MaterialDefaults = new();

    internal static (ModelAppearanceDto? Appearance, PhysicsDto? Physics) Normalize(
        EntityDto entity, TrajectoryDto? trajectory, MaterialSettingsDto? material)
    {
        var physics = entity.Physics;
        if (physics is not null && (!InRange(physics.Gravity, 0, 30) || !InRange(physics.Restitution, 0, 1) ||
            (physics.Enabled && (trajectory?.Enabled == true || material?.Shader?.Id == "wave" && material.Kind == "shader"))))
            throw new InvalidOperationException("Configuração física incompatível.");

        var appearance = entity.ModelAppearance;
        if (appearance is not null)
        {
            if (ModelCatalog.Find(entity.Type) is null || appearance.Tint is null ||
                !Regex.IsMatch(appearance.Tint, @"\A#[0-9a-fA-F]{6}\z", RegexOptions.CultureInvariant) ||
                !InRange(appearance.Opacity, 0, 1))
                throw new InvalidOperationException("Aparência do modelo inválida.");

            var replacement = appearance.Material;
            if (replacement is not null)
            {
                if (replacement.Shader?.Id == "wave" ||
                    (replacement.Kind == "shader" ? replacement.TextureId is not null : replacement.Shader is not null))
                    throw new InvalidOperationException("Combinação de textura ou shader incompatível com o modelo.");

                var kind = replacement.Kind;
                var candidate = replacement with { Kind = kind == "original" ? "standard" : kind };
                var normalized = MaterialSettings.Normalize(candidate) ?? new MaterialSettingsDto();
                var emissive = kind is "phong" or "standard";
                var textured = normalized.TextureId is not null;
                replacement = MaterialDefaults with
                {
                    Kind = kind,
                    Side = kind == "original" ? MaterialDefaults.Side : normalized.Side,
                    Specular = kind == "phong" ? normalized.Specular : MaterialDefaults.Specular,
                    Shininess = kind == "phong" ? normalized.Shininess : MaterialDefaults.Shininess,
                    Roughness = kind == "standard" ? normalized.Roughness : MaterialDefaults.Roughness,
                    Metalness = kind == "standard" ? normalized.Metalness : MaterialDefaults.Metalness,
                    Emissive = emissive ? normalized.Emissive : MaterialDefaults.Emissive,
                    EmissiveIntensity = emissive ? normalized.EmissiveIntensity : MaterialDefaults.EmissiveIntensity,
                    TextureId = normalized.TextureId,
                    RepeatU = textured ? normalized.RepeatU : MaterialDefaults.RepeatU,
                    RepeatV = textured ? normalized.RepeatV : MaterialDefaults.RepeatV,
                    OffsetU = textured ? normalized.OffsetU : MaterialDefaults.OffsetU,
                    OffsetV = textured ? normalized.OffsetV : MaterialDefaults.OffsetV,
                    TextureRotation = textured ? normalized.TextureRotation : MaterialDefaults.TextureRotation,
                    Shader = normalized.Shader
                };
                if (kind == "original" && replacement.TextureId is null) replacement = null;
            }
            appearance = appearance with { Tint = appearance.Tint.ToLowerInvariant(), Material = replacement };
        }
        return (appearance == AppearanceDefaults ? null : appearance, physics == PhysicsDefaults ? null : physics);
    }

    private static bool InRange(double value, double min, double max) =>
        double.IsFinite(value) && value >= min && value <= max;
}
