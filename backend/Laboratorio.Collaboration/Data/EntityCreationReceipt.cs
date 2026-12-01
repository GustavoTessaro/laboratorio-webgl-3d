namespace Laboratorio.Collaboration.Data;

public sealed class EntityCreationReceipt
{
    public string RoomId { get; set; } = string.Empty;
    public Guid OperationId { get; set; }
    public string EntityId { get; set; } = string.Empty;
    public string PayloadHash { get; set; } = string.Empty;
}
