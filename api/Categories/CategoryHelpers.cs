using Npgsql;
using NpgsqlTypes;
using Tablero.Api.Errors;

namespace Tablero.Api.Categories;

public static class CategoryHelpers
{
    public const string GlobalUniqueIndex = "ux_categories_global_name";
    public const string TeamUniqueIndex = "ux_categories_team_name";
    public const int MaxNameLength = 80;
    public const int MaxReasonLength = 500;

    public const string CategoryColumns = "id, team_id, name, is_active";
    public const string OptionColumns = "c.id, c.team_id, c.name, c.is_active";
    public const string RequestColumns =
        "id, team_id, name, reason, status, requested_by, created_at, resolved_by, resolved_at, category_id";

    public static (string? Name, IResult? Error) ValidateName(string? raw)
    {
        var name = raw?.Trim();
        if (string.IsNullOrEmpty(name))
        {
            return (null, ApiProblems.Validation([new ProblemError("name", "El nombre es obligatorio.")]));
        }

        if (name.Length > MaxNameLength)
        {
            return (null, ApiProblems.Validation([
                new ProblemError("name", $"El nombre no puede superar {MaxNameLength} caracteres."),
            ]));
        }

        return (name, null);
    }

    public static bool IsAvailable(string scope, bool isActive, bool activated) =>
        scope == "global" ? isActive && activated : isActive;

    public static CategoryResponse ReadCategory(NpgsqlDataReader reader)
    {
        var id = reader.GetGuid(0);
        var teamId = reader.IsDBNull(1) ? (Guid?)null : reader.GetGuid(1);
        var name = reader.GetString(2);
        var isActive = reader.GetBoolean(3);
        return new CategoryResponse(id, teamId is null ? "global" : "team", teamId, name, isActive);
    }

    public static CategoryOptionResponse ReadOption(NpgsqlDataReader reader)
    {
        var id = reader.GetGuid(0);
        var teamId = reader.IsDBNull(1) ? (Guid?)null : reader.GetGuid(1);
        var name = reader.GetString(2);
        var isActive = reader.GetBoolean(3);
        var scope = teamId is null ? "global" : "team";
        var activated = teamId is null && reader.GetBoolean(4);
        var available = IsAvailable(scope, isActive, activated);
        return new CategoryOptionResponse(id, scope, teamId, name, isActive, activated, available);
    }

    public static CategoryRequestResponse ReadRequest(NpgsqlDataReader reader) =>
        new(
            reader.GetGuid(0),
            reader.GetGuid(1),
            reader.GetString(2),
            reader.IsDBNull(3) ? null : reader.GetString(3),
            reader.GetString(4),
            reader.GetGuid(5),
            reader.GetFieldValue<DateTimeOffset>(6).UtcDateTime,
            reader.IsDBNull(7) ? null : reader.GetGuid(7),
            reader.IsDBNull(8) ? null : reader.GetFieldValue<DateTimeOffset>(8).UtcDateTime,
            reader.IsDBNull(9) ? null : reader.GetGuid(9));

    public static object CategoryAuditPayload(CategoryResponse category) =>
        new
        {
            name = category.Name,
            scope = category.Scope,
            teamId = category.TeamId,
            isActive = category.IsActive,
        };

    public static string ActivationEntityId(Guid teamId, Guid categoryId) => $"{teamId}:{categoryId}";

    /// <summary>
    /// Duplicado para crear/renombrar una categoría de equipo o aprobar una solicitud:
    /// categorías del equipo (todas, incluidas inactivas) ∪ globales activas y activadas.
    /// </summary>
    public static async Task<bool> ExistsTeamOrAvailableGlobalAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        Guid teamId,
        string name,
        Guid? excludeId,
        CancellationToken cancellationToken)
    {
        await using var select = new NpgsqlCommand(
            """
            SELECT 1
            FROM categories c
            WHERE lower(c.name) = lower(@name)
              AND (
                c.team_id = @teamId
                OR (
                  c.team_id IS NULL
                  AND c.is_active = true
                  AND EXISTS (
                    SELECT 1 FROM team_category_activations a
                    WHERE a.team_id = @teamId AND a.category_id = c.id
                  )
                )
              )
              AND (@excludeId IS NULL OR c.id <> @excludeId)
            LIMIT 1
            """, connection, transaction);
        select.Parameters.AddWithValue("name", name);
        select.Parameters.AddWithValue("teamId", teamId);
        select.Parameters.Add(new NpgsqlParameter("excludeId", NpgsqlDbType.Uuid)
        {
            Value = excludeId is null ? DBNull.Value : excludeId.Value,
        });
        return await select.ExecuteScalarAsync(cancellationToken) is not null;
    }

    /// <summary>Duplicado contra las categorías disponibles del equipo (para crear una solicitud).</summary>
    public static async Task<bool> ExistsAvailableAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        Guid teamId,
        string name,
        CancellationToken cancellationToken)
    {
        await using var select = new NpgsqlCommand(
            """
            SELECT 1
            FROM categories c
            WHERE lower(c.name) = lower(@name)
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
        select.Parameters.AddWithValue("name", name);
        select.Parameters.AddWithValue("teamId", teamId);
        return await select.ExecuteScalarAsync(cancellationToken) is not null;
    }

    public static IResult NameDuplicate() =>
        ApiProblems.Create(
            StatusCodes.Status409Conflict,
            "CATEGORY_NAME_DUPLICATE",
            "Nombre de categoría duplicado",
            "Ya existe una categoría con ese nombre en este ámbito.");

    public static IResult RequestNotPending() =>
        ApiProblems.Create(
            StatusCodes.Status409Conflict,
            "REQUEST_NOT_PENDING",
            "Solicitud ya resuelta",
            "La solicitud ya no está pendiente.");
}
