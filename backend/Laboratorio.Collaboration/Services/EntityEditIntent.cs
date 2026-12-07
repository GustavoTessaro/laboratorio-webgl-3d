using Laboratorio.Collaboration.Contracts;

namespace Laboratorio.Collaboration.Services;

internal static class EntityEditIntent
{
    public static EntityDto Merge(EntityDto before, EntityDto after, EntityDto confirmed, bool final)
    {
        var modelingPreview = before.Type == after.Type && after.Type == confirmed.Type &&
            after.Type is "lathe" or "extrude" && before.Name == after.Name;
        var trajectoryPreview = before.Trajectory is { Type: "bezier" or "catmull" } prior &&
            after.Trajectory is { } next && confirmed.Trajectory is { } current &&
            (prior with { Points = null }) == (next with { Points = null }) &&
            (current with { Points = null }) == (next with { Points = null });
        var geometry = MergeGroup("geometria", (before.Type, before.Name, before.GeometryParameters),
            (after.Type, after.Name, after.GeometryParameters), (confirmed.Type, confirmed.Name, confirmed.GeometryParameters),
            modelingPreview);
        var motion = MergeGroup("trajetória e gravidade", (before.Trajectory, before.Physics),
            (after.Trajectory, after.Physics), (confirmed.Trajectory, confirmed.Physics),
            trajectoryPreview && before.Physics == after.Physics);
        return confirmed with
        {
            Type = geometry.Type,
            Name = geometry.Name,
            GeometryParameters = geometry.GeometryParameters,
            Position = MergeGroup("posição", before.Position, after.Position, confirmed.Position, true),
            Rotation = MergeGroup("rotação", before.Rotation, after.Rotation, confirmed.Rotation, true),
            Scale = MergeGroup("escala", before.Scale, after.Scale, confirmed.Scale, true),
            Color = MergeGroup("cor", before.Color, after.Color, confirmed.Color),
            MaterialMode = MergeGroup("modo de exibição", before.MaterialMode, after.MaterialMode, confirmed.MaterialMode),
            MaterialSettings = MergeGroup("material, textura ou shader", before.MaterialSettings, after.MaterialSettings, confirmed.MaterialSettings),
            Animation = MergeGroup("rotação automática", before.Animation, after.Animation, confirmed.Animation),
            Trajectory = motion.Trajectory,
            Physics = motion.Physics,
            ModelAppearance = MergeGroup("aparência do modelo", before.ModelAppearance, after.ModelAppearance, confirmed.ModelAppearance)
        };

        T MergeGroup<T>(string label, T baseline, T requested, T current, bool allowPreview = false)
        {
            var equal = EqualityComparer<T>.Default;
            if (equal.Equals(baseline, requested)) return current;
            if (!final && !allowPreview)
                throw new InvalidOperationException($"O grupo {label} não aceita esta prévia.");
            if (equal.Equals(current, baseline) || equal.Equals(current, requested)) return requested;
            throw RoomOperationFailure.Domain("conflict", $"Conflito em {label}. A alteração confirmada por outro participante foi preservada.");
        }
    }
}
