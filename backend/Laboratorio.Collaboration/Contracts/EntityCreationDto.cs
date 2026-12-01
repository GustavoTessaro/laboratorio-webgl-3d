namespace Laboratorio.Collaboration.Contracts;

public sealed record EntityCreationDto(Guid OperationId, EntityDto Entity);
public sealed record InitialCreationDto(Guid OperationId, string EntityId);
public sealed record EntityCreationResultDto(string Status);
