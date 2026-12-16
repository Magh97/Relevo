namespace Tablero.Api.Sprints;

public sealed class SprintCreateDto
{
    public string? StartOn { get; set; }
    public string? EndOn { get; set; }
}

public sealed record SprintResponse(
    Guid Id,
    Guid TeamId,
    int Number,
    string State,
    string Origin,
    DateOnly StartOn,
    DateOnly? EndOn,
    DateTimeOffset? EndsAt,
    DateTimeOffset? StartedAt,
    DateTimeOffset? ClosedAt,
    Guid? ClosedBy,
    DateTimeOffset CreatedAt);

public sealed record SprintDetailResponse(SprintResponse Sprint, IReadOnlyList<CardResponse> Cards);

public sealed record SprintCloseResultResponse(SprintResponse Closed, SprintResponse Active, int MovedCards);

public sealed record CardResponse(
    Guid Id,
    Guid SprintId,
    string Title,
    string? Description,
    string Column,
    int Position,
    Guid? AssigneeId,
    string? AssigneeEmail,
    Guid? CategoryId,
    string? CategoryName,
    string? BlockedReason,
    string? PreviousColumn,
    Guid CreatedBy,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

/// <summary>Fila de sprints con instantes en UTC (sin zona de salida aplicada).</summary>
public sealed record SprintRow(
    Guid Id,
    Guid TeamId,
    int Number,
    string State,
    string Origin,
    DateOnly StartOn,
    DateOnly? EndOn,
    DateTimeOffset? EndsAtUtc,
    DateTimeOffset? StartedAtUtc,
    DateTimeOffset? ClosedAtUtc,
    Guid? ClosedBy,
    DateTimeOffset CreatedAtUtc);
