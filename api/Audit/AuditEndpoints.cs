using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Npgsql;
using Tablero.Api.Auth;
using Tablero.Api.Errors;

namespace Tablero.Api.Audit;

internal static class AuditEndpoints
{
    private const int DefaultPage = 1;
    private const int DefaultPageSize = 50;

    private static readonly Regex OffsetSuffix = new(
        @"(?:Z|[+-]\d{2}:\d{2})$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public static void Map(WebApplication app)
    {
        app.MapGet("/api/audit", GetAuditAsync);
    }

    private static async Task<IResult> GetAuditAsync(
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var user = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (user is null)
        {
            return ApiProblems.AuthRequired();
        }

        if (!user.IsAdmin)
        {
            return ApiProblems.Forbidden();
        }

        var query = httpContext.Request.Query;
        var errors = new List<ProblemError>();

        DateTime? from = null;
        if (query.TryGetValue("from", out var fromValues))
        {
            if (TryParseIsoWithOffset(fromValues.ToString(), out var parsedFrom))
            {
                from = parsedFrom.UtcDateTime;
            }
            else
            {
                errors.Add(new ProblemError("from", "Debe ser una fecha ISO-8601 con offset (p. ej. 2026-12-16T00:00:00Z)."));
            }
        }

        DateTime? to = null;
        if (query.TryGetValue("to", out var toValues))
        {
            if (TryParseIsoWithOffset(toValues.ToString(), out var parsedTo))
            {
                to = parsedTo.UtcDateTime;
            }
            else
            {
                errors.Add(new ProblemError("to", "Debe ser una fecha ISO-8601 con offset (p. ej. 2026-12-16T00:00:00Z)."));
            }
        }

        string? entity = null;
        if (query.TryGetValue("entity", out var entityValues))
        {
            var raw = entityValues.ToString();
            if (AuditEntities.All.Contains(raw))
            {
                entity = raw;
            }
            else
            {
                errors.Add(new ProblemError("entity", "Entidad de auditoría no válida."));
            }
        }

        string? entityId = null;
        if (query.TryGetValue("entityId", out var entityIdValues))
        {
            var rawEntityId = entityIdValues.ToString();
            if (AuditQueryRules.IsValidEntityIdLength(rawEntityId))
            {
                entityId = rawEntityId;
            }
            else
            {
                errors.Add(new ProblemError("entityId", $"Debe tener como máximo {AuditQueryRules.MaxEntityIdLength} caracteres."));
            }
        }

        Guid? teamId = null;
        if (query.TryGetValue("teamId", out var teamIdValues))
        {
            if (Guid.TryParse(teamIdValues.ToString(), out var parsedTeamId))
            {
                teamId = parsedTeamId;
            }
            else
            {
                errors.Add(new ProblemError("teamId", "Debe ser un UUID válido."));
            }
        }

        Guid? actorId = null;
        if (query.TryGetValue("actorId", out var actorIdValues))
        {
            if (Guid.TryParse(actorIdValues.ToString(), out var parsedActorId))
            {
                actorId = parsedActorId;
            }
            else
            {
                errors.Add(new ProblemError("actorId", "Debe ser un UUID válido."));
            }
        }

        var page = DefaultPage;
        if (query.TryGetValue("page", out var pageValues))
        {
            if (int.TryParse(pageValues.ToString(), NumberStyles.None, CultureInfo.InvariantCulture, out var parsedPage)
                && AuditQueryRules.IsValidPage(parsedPage))
            {
                page = parsedPage;
            }
            else
            {
                errors.Add(new ProblemError("page", $"Debe ser un entero entre 1 y {AuditQueryRules.MaxPage}."));
            }
        }

        var pageSize = DefaultPageSize;
        if (query.TryGetValue("pageSize", out var pageSizeValues))
        {
            if (int.TryParse(pageSizeValues.ToString(), NumberStyles.None, CultureInfo.InvariantCulture, out var parsedPageSize)
                && AuditQueryRules.IsValidPageSize(parsedPageSize))
            {
                pageSize = parsedPageSize;
            }
            else
            {
                errors.Add(new ProblemError("pageSize", "Debe ser un entero entre 1 y 200."));
            }
        }

        if (errors.Count > 0)
        {
            return ApiProblems.Validation(errors);
        }

        var where = new StringBuilder();
        void AddCondition(string condition)
        {
            where.Append(where.Length == 0 ? " WHERE " : " AND ").Append(condition);
        }

        if (from is not null)
        {
            AddCondition("a.occurred_at >= @from");
        }

        if (to is not null)
        {
            AddCondition("a.occurred_at < @to");
        }

        if (entity is not null)
        {
            AddCondition("a.entity = @entity");
        }

        if (entityId is not null)
        {
            AddCondition("a.entity_id = @entityId");
        }

        if (teamId is not null)
        {
            AddCondition("a.team_id = @teamId");
        }

        if (actorId is not null)
        {
            AddCondition("a.actor_user_id = @actorId");
        }

        var whereSql = where.ToString();

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);

        long total;
        await using (var count = new NpgsqlCommand($"SELECT count(*) FROM audit_log a{whereSql}", connection))
        {
            AddFilterParameters(count, from, to, entity, entityId, teamId, actorId);
            total = Convert.ToInt64(await count.ExecuteScalarAsync(cancellationToken));
        }

        var offset = ((long)page - 1) * pageSize;
        var items = new List<AuditEntryResponse>();
        await using (var select = new NpgsqlCommand(
            $"""
            SELECT a.id, a.occurred_at, a.actor_kind, a.actor_user_id, u.email, a.team_id,
                   a.entity, a.entity_id, a.action, a.before, a.after
            FROM audit_log a
            LEFT JOIN users u ON u.id = a.actor_user_id
            {whereSql}
            ORDER BY a.occurred_at DESC, a.id DESC
            LIMIT @limit OFFSET @offset
            """, connection))
        {
            AddFilterParameters(select, from, to, entity, entityId, teamId, actorId);
            select.Parameters.AddWithValue("limit", pageSize);
            select.Parameters.AddWithValue("offset", offset);

            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                items.Add(new AuditEntryResponse(
                    reader.GetInt64(0),
                    reader.GetFieldValue<DateTimeOffset>(1).UtcDateTime,
                    reader.GetString(2),
                    reader.IsDBNull(3) ? null : reader.GetGuid(3),
                    reader.IsDBNull(4) ? null : reader.GetString(4),
                    reader.IsDBNull(5) ? null : reader.GetGuid(5),
                    reader.GetString(6),
                    reader.GetString(7),
                    reader.GetString(8),
                    ReadJson(reader, 9),
                    ReadJson(reader, 10)));
            }
        }

        return Results.Json(new AuditPageResponse(items, page, pageSize, total));
    }

    private static void AddFilterParameters(
        NpgsqlCommand command,
        DateTime? from,
        DateTime? to,
        string? entity,
        string? entityId,
        Guid? teamId,
        Guid? actorId)
    {
        if (from is not null)
        {
            command.Parameters.AddWithValue("from", from.Value);
        }

        if (to is not null)
        {
            command.Parameters.AddWithValue("to", to.Value);
        }

        if (entity is not null)
        {
            command.Parameters.AddWithValue("entity", entity);
        }

        if (entityId is not null)
        {
            command.Parameters.AddWithValue("entityId", entityId);
        }

        if (teamId is not null)
        {
            command.Parameters.AddWithValue("teamId", teamId.Value);
        }

        if (actorId is not null)
        {
            command.Parameters.AddWithValue("actorId", actorId.Value);
        }
    }

    private static bool TryParseIsoWithOffset(string? raw, out DateTimeOffset value)
    {
        value = default;
        if (string.IsNullOrWhiteSpace(raw) || !OffsetSuffix.IsMatch(raw))
        {
            return false;
        }

        return DateTimeOffset.TryParse(raw, CultureInfo.InvariantCulture, DateTimeStyles.None, out value);
    }

    private static JsonElement? ReadJson(NpgsqlDataReader reader, int ordinal)
    {
        if (reader.IsDBNull(ordinal))
        {
            return null;
        }

        using var document = JsonDocument.Parse(reader.GetString(ordinal));
        return document.RootElement.Clone();
    }
}
