using System.Text.Json;

namespace Laboratorio.Collaboration.Contracts;

internal static class RoomLimits
{
    public static readonly int Entities = ReadEntityLimit();
    public static string CapacityMessage =>
        $"A cena atingiu o limite de {Entities} objetos. Exclua um objeto antes de adicionar outro.";

    private static int ReadEntityLimit()
    {
        using var resource = typeof(RoomLimits).Assembly.GetManifestResourceStream("RoomLimits.json")!;
        using var document = JsonDocument.Parse(resource);
        return document.RootElement.GetProperty("entities").GetInt32();
    }
}
