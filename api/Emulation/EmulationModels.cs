namespace Tablero.Api.Emulation;

public sealed class EmulationStartDto
{
    public string? TargetUserId { get; set; }
}

public sealed record EmulationSessionResponse(
    Guid Id,
    Guid AdminUserId,
    Guid TargetUserId,
    string TargetEmail,
    DateTime StartedAt,
    DateTime? EndedAt);
