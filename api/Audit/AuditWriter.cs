using System.Text.Json;
using Npgsql;
using NpgsqlTypes;

namespace Tablero.Api.Audit;

public static class AuditEntities
{
    public const string User = "user";
    public const string Team = "team";
    public const string Membership = "membership";
    public const string Invitation = "invitation";
    public const string Sprint = "sprint";
    public const string Card = "card";
    public const string Category = "category";
    public const string TeamCategoryActivation = "team_category_activation";
    public const string CategoryRequest = "category_request";
    public const string EmulationSession = "emulation_session";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        User, Team, Membership, Invitation, Sprint, Card, Category,
        TeamCategoryActivation, CategoryRequest, EmulationSession,
    };
}

public enum AuditAction
{
    Create,
    Update,
    Delete,
}

public readonly record struct AuditActor(string Kind, Guid? UserId)
{
    public static AuditActor User(Guid userId) => new("user", userId);

    public static AuditActor System() => new("system", null);
}

/// <summary>
/// Serializa before/after y rechaza cualquier campo o valor sensible (lista negra).
/// Los llamadores construyen objetos nuevos solo con los campos de la lista blanca.
/// </summary>
public static class AuditPayloadGuard
{
    private static readonly HashSet<string> ForbiddenKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        "password", "password_hash", "passwordHash", "token", "token_hash", "tokenHash", "session", "session_id", "sessionId",
    };

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static string? Serialize(object? payload)
    {
        if (payload is null)
        {
            return null;
        }

        var json = JsonSerializer.Serialize(payload, JsonOptions);
        EnsureNoSecrets(json);
        return json;
    }

    private static void EnsureNoSecrets(string json)
    {
        using var document = JsonDocument.Parse(json);
        Walk(document.RootElement);
    }

    private static void Walk(JsonElement element)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var property in element.EnumerateObject())
                {
                    if (ForbiddenKeys.Contains(property.Name))
                    {
                        throw new InvalidOperationException($"La auditoría no admite el campo '{property.Name}'.");
                    }

                    Walk(property.Value);
                }

                break;

            case JsonValueKind.Array:
                foreach (var item in element.EnumerateArray())
                {
                    Walk(item);
                }

                break;

            case JsonValueKind.String:
                var value = element.GetString() ?? string.Empty;
                if (value.Contains("$argon2", StringComparison.OrdinalIgnoreCase)
                    || value.Contains("PLACEHOLDER_ARGON2ID", StringComparison.OrdinalIgnoreCase)
                    || value.Contains("tablero_session", StringComparison.OrdinalIgnoreCase)
                    || value.Contains("token_hash", StringComparison.OrdinalIgnoreCase)
                    || value.Contains("password_hash", StringComparison.OrdinalIgnoreCase)
                    || value.Contains("passwordHash", StringComparison.Ordinal)
                    || IsSha256Hex(value))
                {
                    throw new InvalidOperationException("La auditoría no admite valores sensibles.");
                }

                break;
        }
    }

    private static bool IsSha256Hex(string value) =>
        value.Length == 64 && value.All(c => c is (>= '0' and <= '9') or (>= 'a' and <= 'f') or (>= 'A' and <= 'F'));
}

/// <summary>Escribe una fila en audit_log dentro de la transacción de la mutación auditada.</summary>
public static class AuditWriter
{
    public static async Task WriteAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        AuditActor actor,
        Guid? teamId,
        string entity,
        string entityId,
        AuditAction action,
        object? before,
        object? after,
        CancellationToken cancellationToken)
    {
        if (!AuditEntities.All.Contains(entity))
        {
            throw new ArgumentException($"Entidad de auditoría no permitida: {entity}", nameof(entity));
        }

        if (actor.Kind == "user" && actor.UserId is null)
        {
            throw new ArgumentException("El actor de tipo user requiere actor_user_id.", nameof(actor));
        }

        if (actor.Kind == "system" && actor.UserId is not null)
        {
            throw new ArgumentException("El actor system no admite actor_user_id.", nameof(actor));
        }

        if (action == AuditAction.Create && before is not null)
        {
            throw new ArgumentException("action=create exige before=null.", nameof(before));
        }

        if (action == AuditAction.Update && (before is null || after is null))
        {
            throw new ArgumentException("action=update exige before y after.", nameof(before));
        }

        if (action == AuditAction.Delete && after is not null)
        {
            throw new ArgumentException("action=delete exige after=null.", nameof(after));
        }

        var beforeJson = AuditPayloadGuard.Serialize(before);
        var afterJson = AuditPayloadGuard.Serialize(after);
        var actionDb = action switch
        {
            AuditAction.Create => "create",
            AuditAction.Update => "update",
            AuditAction.Delete => "delete",
            _ => throw new ArgumentOutOfRangeException(nameof(action)),
        };

        await using var insert = new NpgsqlCommand(
            """
            INSERT INTO audit_log (actor_kind, actor_user_id, team_id, entity, entity_id, action, before, after)
            VALUES (@actorKind, @actorUserId, @teamId, @entity, @entityId, @action, @before, @after)
            """, connection, transaction);
        insert.Parameters.AddWithValue("actorKind", actor.Kind);
        insert.Parameters.Add(new NpgsqlParameter("actorUserId", NpgsqlDbType.Uuid)
        {
            Value = actor.UserId is null ? DBNull.Value : actor.UserId.Value,
        });
        insert.Parameters.Add(new NpgsqlParameter("teamId", NpgsqlDbType.Uuid)
        {
            Value = teamId is null ? DBNull.Value : teamId.Value,
        });
        insert.Parameters.AddWithValue("entity", entity);
        insert.Parameters.AddWithValue("entityId", entityId);
        insert.Parameters.AddWithValue("action", actionDb);
        insert.Parameters.Add(new NpgsqlParameter("before", NpgsqlDbType.Jsonb)
        {
            Value = beforeJson is null ? DBNull.Value : beforeJson,
        });
        insert.Parameters.Add(new NpgsqlParameter("after", NpgsqlDbType.Jsonb)
        {
            Value = afterJson is null ? DBNull.Value : afterJson,
        });
        await insert.ExecuteNonQueryAsync(cancellationToken);
    }
}
