using System.Text.Json;
using System.Text.Json.Nodes;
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
    public const string InstanceSettings = "instance_settings";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        User, Team, Membership, Invitation, Sprint, Card, Category,
        TeamCategoryActivation, CategoryRequest, EmulationSession, InstanceSettings,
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
/// B2: serializa before/after con LISTA BLANCA de claves permitidas por entidad.
/// Las claves desconocidas se descartan (no rompen la mutación); además se rechazan
/// valores sensibles (hashes Argon2id, tokens, hashes SHA-256, etc.).
/// </summary>
public static class AuditPayloadGuard
{
    private static readonly IReadOnlyDictionary<string, HashSet<string>> AllowedKeysByEntity =
        new Dictionary<string, HashSet<string>>(StringComparer.Ordinal)
        {
            [AuditEntities.User] = Keys("email", "isAdmin", "isActive", "passwordChanged"),
            [AuditEntities.Team] = Keys("name", "timezone"),
            [AuditEntities.Membership] = Keys("teamId", "userId", "role", "leadKind"),
            [AuditEntities.Invitation] = Keys("teamId", "email", "status", "acceptedAt", "acceptedBy", "revokedAt"),
            [AuditEntities.Sprint] = Keys(
                "number", "state", "origin", "startOn", "endOn", "endsAt", "startedAt", "closedAt", "closedBy"),
            [AuditEntities.Card] = Keys(
                "sprintId", "title", "description", "column", "position", "assigneeId", "categoryId",
                "blockedReason", "previousColumn"),
            [AuditEntities.Category] = Keys("name", "scope", "teamId", "isActive"),
            [AuditEntities.TeamCategoryActivation] = Keys("teamId", "categoryId"),
            [AuditEntities.CategoryRequest] = Keys("teamId", "name", "status", "categoryId", "resolvedBy"),
            [AuditEntities.EmulationSession] = Keys("targetUserId", "startedAt", "endedAt"),
            [AuditEntities.InstanceSettings] = Keys("baseUrl", "setupCompleted"),
        };

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static IReadOnlyCollection<string> Entities => AllowedKeysByEntity.Keys.ToArray();

    public static bool IsAllowedKey(string entity, string key) =>
        AllowedKeysByEntity.TryGetValue(entity, out var keys) && keys.Contains(key);

    public static string? Serialize(string entity, object? payload)
    {
        if (!AllowedKeysByEntity.TryGetValue(entity, out var allowedKeys))
        {
            throw new ArgumentException($"Entidad de auditoría no permitida: {entity}", nameof(entity));
        }

        if (payload is null)
        {
            return null;
        }

        var node = JsonSerializer.SerializeToNode(payload, JsonOptions);
        var filtered = FilterNode(node, allowedKeys);
        var json = filtered?.ToJsonString(JsonOptions);
        if (json is null)
        {
            return null;
        }

        EnsureNoSensitiveValues(json);
        return json;
    }

    private static JsonNode? FilterNode(JsonNode? node, HashSet<string> allowedKeys)
    {
        switch (node)
        {
            case null:
                return null;

            case JsonObject obj:
                var result = new JsonObject();
                foreach (var property in obj)
                {
                    if (allowedKeys.Contains(property.Key))
                    {
                        result[property.Key] = FilterNode(property.Value, allowedKeys);
                    }
                }

                return result;

            case JsonArray array:
                var resultArray = new JsonArray();
                foreach (var item in array)
                {
                    resultArray.Add(FilterNode(item, allowedKeys));
                }

                return resultArray;

            default:
                return node.DeepClone();
        }
    }

    private static HashSet<string> Keys(params string[] keys) => new(keys, StringComparer.OrdinalIgnoreCase);

    private static void EnsureNoSensitiveValues(string json)
    {
        using var document = JsonDocument.Parse(json);
        WalkValues(document.RootElement);
    }

    private static void WalkValues(JsonElement element)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var property in element.EnumerateObject())
                {
                    WalkValues(property.Value);
                }

                break;

            case JsonValueKind.Array:
                foreach (var item in element.EnumerateArray())
                {
                    WalkValues(item);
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

        var beforeJson = AuditPayloadGuard.Serialize(entity, before);
        var afterJson = AuditPayloadGuard.Serialize(entity, after);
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
