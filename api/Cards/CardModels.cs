using Tablero.Api.Emulation;
using Tablero.Api.Sprints;

namespace Tablero.Api.Cards;

public sealed class CardCreateDto
{
    public string? Title { get; set; }
    public string? Description { get; set; }
    public string? AssigneeId { get; set; }
    public string? CategoryId { get; set; }
}

public sealed record BoardResponse(
    Guid TeamId,
    string Role,
    SprintResponse? Sprint,
    SprintResponse? NextSprint,
    IReadOnlyList<CardResponse> Cards,
    EmulationSessionResponse? Emulation);
