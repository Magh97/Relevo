using System.Globalization;
using Npgsql;
using Tablero.Api.Sprints;

namespace Tablero.Api.Cards;

public static class CardRules
{
    public const int MaxTitleLength = 120;
    public const int MaxDescriptionLength = 4000;
    public const int MaxBlockedReasonLength = 500;

    public static string? DescriptionError(string? description) =>
        description is not null && description.Length > MaxDescriptionLength
            ? $"La descripción no puede superar {MaxDescriptionLength} caracteres."
            : null;

    public static string? BlockedReasonError(string? reason) =>
        reason is not null && reason.Length > MaxBlockedReasonLength
            ? $"El motivo de bloqueo no puede superar {MaxBlockedReasonLength} caracteres."
            : null;

    public static readonly IReadOnlySet<string> Columns = new HashSet<string>(StringComparer.Ordinal)
    {
        "todo", "in_progress", "blocked", "completed",
    };

    public static readonly IReadOnlyList<string> ColumnOrder = ["todo", "in_progress", "blocked", "completed"];

    public static bool CanTransition(string from, string to, string? previousColumn)
    {
        if (!Columns.Contains(from) || !Columns.Contains(to))
        {
            return false;
        }

        if (from == "blocked")
        {
            return previousColumn is not null && to == previousColumn;
        }

        if (from == "completed")
        {
            return to != "blocked";
        }

        return true;
    }

    public static int InsertIndex(int otherCount, int? position) =>
        position is null ? otherCount : Math.Min(Math.Max(position.Value, 0), otherCount);

    public static int PositionForIndex(int index) => (index + 1) * 1000;
}

public sealed record CardData(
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
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc);

public sealed record CardAccessData(
    CardData Data,
    Guid TeamId,
    string SprintState,
    string TimeZone,
    string? Role);

public static class CardQueries
{
    public const string ResponseColumns =
        "c.id, c.sprint_id, c.title, c.description, c.assignee_id, u.email, c.column_key, c.position, " +
        "c.category_id, cat.name, c.blocked_reason, c.previous_column, c.created_by, c.created_at, c.updated_at";

    private const string ResponseFrom =
        "FROM cards c LEFT JOIN users u ON u.id = c.assignee_id LEFT JOIN categories cat ON cat.id = c.category_id";

    public static CardData ReadData(NpgsqlDataReader reader) =>
        new(
            reader.GetGuid(0),
            reader.GetGuid(1),
            reader.GetString(2),
            reader.IsDBNull(3) ? null : reader.GetString(3),
            reader.GetString(6),
            reader.GetInt32(7),
            reader.IsDBNull(4) ? null : reader.GetGuid(4),
            reader.IsDBNull(5) ? null : reader.GetString(5),
            reader.IsDBNull(8) ? null : reader.GetGuid(8),
            reader.IsDBNull(9) ? null : reader.GetString(9),
            reader.IsDBNull(10) ? null : reader.GetString(10),
            reader.IsDBNull(11) ? null : reader.GetString(11),
            reader.GetGuid(12),
            reader.GetFieldValue<DateTimeOffset>(13),
            reader.GetFieldValue<DateTimeOffset>(14));

    public static CardResponse ToResponse(CardData data, TimeZoneInfo zone) =>
        new(
            data.Id,
            data.SprintId,
            data.Title,
            data.Description,
            data.Column,
            data.Position,
            data.AssigneeId,
            data.AssigneeEmail,
            data.CategoryId,
            data.CategoryName,
            data.BlockedReason,
            data.PreviousColumn,
            data.CreatedBy,
            RequestTimeZone.ToZone(data.CreatedAtUtc, zone),
            RequestTimeZone.ToZone(data.UpdatedAtUtc, zone));

    public static async Task<CardData?> SelectCardDataAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction? transaction,
        Guid cardId,
        CancellationToken cancellationToken)
    {
        await using var select = new NpgsqlCommand(
            $"SELECT {ResponseColumns} {ResponseFrom} WHERE c.id = @id", connection, transaction);
        select.Parameters.AddWithValue("id", cardId);
        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        return await reader.ReadAsync(cancellationToken) ? ReadData(reader) : null;
    }

    public static async Task<CardAccessData?> SelectAccessAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction? transaction,
        Guid cardId,
        Guid userId,
        bool forUpdate,
        CancellationToken cancellationToken)
    {
        var lockClause = forUpdate ? " FOR UPDATE OF c" : string.Empty;
        await using var select = new NpgsqlCommand(
            $"""
            SELECT {ResponseColumns},
                   s.team_id, s.state, t.timezone, m.role
            FROM cards c
            JOIN sprints s ON s.id = c.sprint_id
            JOIN teams t ON t.id = s.team_id
            LEFT JOIN users u ON u.id = c.assignee_id
            LEFT JOIN categories cat ON cat.id = c.category_id
            LEFT JOIN memberships m ON m.team_id = s.team_id AND m.user_id = @userId
            WHERE c.id = @cardId{lockClause}
            """, connection, transaction);
        select.Parameters.AddWithValue("cardId", cardId);
        select.Parameters.AddWithValue("userId", userId);
        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            return null;
        }

        var data = ReadData(reader);
        var teamId = reader.GetGuid(15);
        var state = reader.GetString(16);
        var timeZone = reader.GetString(17);
        var role = reader.IsDBNull(18) ? null : reader.GetString(18);
        return new CardAccessData(data, teamId, state, timeZone, role);
    }

    public static async Task<bool> IsCategoryAvailableAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction? transaction,
        Guid teamId,
        Guid categoryId,
        CancellationToken cancellationToken)
    {
        await using var select = new NpgsqlCommand(
            """
            SELECT 1
            FROM categories c
            WHERE c.id = @categoryId
              AND c.is_active = true
              AND (
                c.team_id = @teamId
                OR (
                  c.team_id IS NULL
                  AND EXISTS (
                    SELECT 1 FROM team_category_activations a
                    WHERE a.team_id = @teamId AND a.category_id = c.id
                  )
                )
              )
            LIMIT 1
            """, connection, transaction);
        select.Parameters.AddWithValue("categoryId", categoryId);
        select.Parameters.AddWithValue("teamId", teamId);
        return await select.ExecuteScalarAsync(cancellationToken) is not null;
    }

    public static async Task<bool> IsEligibleAssigneeAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction? transaction,
        Guid teamId,
        Guid userId,
        CancellationToken cancellationToken)
    {
        await using var select = new NpgsqlCommand(
            """
            SELECT 1
            FROM users u
            JOIN memberships m ON m.user_id = u.id
            WHERE u.id = @userId
              AND u.is_active = true
              AND m.team_id = @teamId
            LIMIT 1
            """, connection, transaction);
        select.Parameters.AddWithValue("userId", userId);
        select.Parameters.AddWithValue("teamId", teamId);
        return await select.ExecuteScalarAsync(cancellationToken) is not null;
    }

    public static object CreateAuditPayload(CardData data) =>
        new
        {
            sprintId = data.SprintId,
            title = data.Title,
            description = data.Description,
            column = data.Column,
            position = data.Position,
            assigneeId = data.AssigneeId,
            categoryId = data.CategoryId,
            blockedReason = data.BlockedReason,
            previousColumn = data.PreviousColumn,
        };

    public static object UpdateAuditPayload(CardData data) =>
        new
        {
            title = data.Title,
            description = data.Description,
            categoryId = data.CategoryId,
            assigneeId = data.AssigneeId,
        };

    public static object MoveAuditPayload(CardData data) =>
        new
        {
            column = data.Column,
            position = data.Position,
            blockedReason = data.BlockedReason,
            previousColumn = data.PreviousColumn,
        };
}
