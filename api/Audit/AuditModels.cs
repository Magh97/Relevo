using System.Text.Json;

namespace Tablero.Api.Audit;

public sealed record AuditEntryResponse(
    long Id,
    DateTime OccurredAt,
    string ActorKind,
    Guid? ActorUserId,
    string? ActorEmail,
    Guid? TeamId,
    string Entity,
    string EntityId,
    string Action,
    JsonElement? Before,
    JsonElement? After);

public sealed record AuditPageResponse(
    IReadOnlyList<AuditEntryResponse> Items,
    int Page,
    int PageSize,
    long Total);
