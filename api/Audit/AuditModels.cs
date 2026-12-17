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

/// <summary>B3: límites de filtros de GET /api/audit.</summary>
public static class AuditQueryRules
{
    public const int MaxEntityIdLength = 100;
    public const int MaxPage = 10000;
    public const int MaxPageSize = 200;

    public static bool IsValidEntityIdLength(string? entityId) =>
        entityId is null || entityId.Length <= MaxEntityIdLength;

    public static bool IsValidPage(int page) => page >= 1 && page <= MaxPage;

    public static bool IsValidPageSize(int pageSize) => pageSize >= 1 && pageSize <= MaxPageSize;
}
