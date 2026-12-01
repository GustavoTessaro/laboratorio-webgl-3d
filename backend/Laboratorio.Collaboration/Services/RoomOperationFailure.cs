namespace Laboratorio.Collaboration.Services;

internal static class RoomOperationFailure
{
    private const string Key = "RoomOperationCode";

    public static InvalidOperationException Domain(string code, string message, Exception? inner = null)
    {
        var error = new InvalidOperationException(message, inner);
        error.Data[Key] = code;
        return error;
    }

    public static string Code(InvalidOperationException error) =>
        error.Data[Key] as string ?? "validation";
}
