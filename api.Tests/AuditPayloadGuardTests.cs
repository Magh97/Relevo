using System.Text.Json;
using Tablero.Api.Audit;
using Xunit;

namespace Tablero.Api.Tests;

public class AuditPayloadGuardTests
{
    [Fact]
    public void Serialize_ReturnsNullForNullPayload()
    {
        Assert.Null(AuditPayloadGuard.Serialize(AuditEntities.User, null));
    }

    [Fact]
    public void Serialize_AllowsWhitelistedFieldsAndPasswordChangedFlag()
    {
        var json = AuditPayloadGuard.Serialize(AuditEntities.User, new { passwordChanged = true });
        Assert.Equal("{\"passwordChanged\":true}", json);

        var userJson = AuditPayloadGuard.Serialize(
            AuditEntities.User,
            new { email = "a@example.com", isAdmin = false, isActive = true });
        Assert.Equal("{\"email\":\"a@example.com\",\"isAdmin\":false,\"isActive\":true}", userJson);
    }

    [Theory]
    [InlineData("password")]
    [InlineData("password_hash")]
    [InlineData("passwordHash")]
    [InlineData("token")]
    [InlineData("token_hash")]
    [InlineData("tokenHash")]
    [InlineData("session")]
    [InlineData("session_id")]
    [InlineData("secret")]
    [InlineData("extra")]
    public void Serialize_DiscardsUnknownAndSensitiveKeys(string unknownKey)
    {
        var payload = new Dictionary<string, object?>
        {
            ["email"] = "a@example.com",
            [unknownKey] = "x",
        };

        var json = AuditPayloadGuard.Serialize(AuditEntities.User, payload);
        Assert.Equal("{\"email\":\"a@example.com\"}", json);
    }

    [Fact]
    public void Serialize_DiscardsNestedUnknownKeys()
    {
        var payload = new Dictionary<string, object?>
        {
            ["email"] = "a@example.com",
            ["user"] = new Dictionary<string, object?> { ["token_hash"] = "abc" },
        };

        var json = AuditPayloadGuard.Serialize(AuditEntities.User, payload);
        Assert.Equal("{\"email\":\"a@example.com\"}", json);
    }

    [Theory]
    [InlineData("$argon2id$v=19$m=65536,t=3,p=1$c2FsdA$aGFzaA")]
    [InlineData("!PLACEHOLDER_ARGON2ID_HASH!SET_VIA_P04_OR_ADMIN")]
    [InlineData("tablero_session=abc")]
    [InlineData("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")]
    public void Serialize_RejectsSensitiveValuesInWhitelistedKeys(string forbiddenValue)
    {
        Assert.Throws<InvalidOperationException>(() =>
            AuditPayloadGuard.Serialize(AuditEntities.Team, new { name = forbiddenValue }));
    }

    [Fact]
    public void Serialize_UnknownEntityThrows()
    {
        Assert.Throws<ArgumentException>(() =>
            AuditPayloadGuard.Serialize("nope", new { email = "a@example.com" }));
    }

    [Theory]
    [InlineData("user", "email,isAdmin,isActive,passwordChanged")]
    [InlineData("team", "name,timezone")]
    [InlineData("membership", "teamId,userId,role,leadKind")]
    [InlineData("invitation", "teamId,email,status,acceptedAt,acceptedBy,revokedAt")]
    [InlineData("sprint", "number,state,origin,startOn,endOn,endsAt,startedAt,closedAt,closedBy")]
    [InlineData("team_category_activation", "teamId,categoryId")]
    [InlineData("category_request", "teamId,name,status,categoryId,resolvedBy")]
    [InlineData("emulation_session", "targetUserId,startedAt,endedAt")]
    [InlineData("instance_settings", "baseUrl,setupCompleted")]
    public void Whitelist_MatchesRealSnapshotKeysPerEntity(string entity, string expectedKeys)
    {
        foreach (var key in expectedKeys.Split(','))
        {
            Assert.True(AuditPayloadGuard.IsAllowedKey(entity, key), $"{entity} debería permitir {key}");
        }
    }

    [Fact]
    public void Serialize_RealPayloadsPreserveExpectedKeysAndDropExtras()
    {
        Assert.Equal(
            "{\"name\":\"Ventas\",\"scope\":\"team\",\"teamId\":\"t1\",\"isActive\":true}",
            AuditPayloadGuard.Serialize(AuditEntities.Category, new
            {
                name = "Ventas",
                scope = "team",
                teamId = "t1",
                isActive = true,
                tokenHash = "x",
            }));

        Assert.Equal(
            "{\"sprintId\":\"s1\",\"title\":\"T\",\"description\":null,\"column\":\"todo\",\"position\":1000," +
            "\"assigneeId\":null,\"categoryId\":null,\"blockedReason\":null,\"previousColumn\":null}",
            AuditPayloadGuard.Serialize(AuditEntities.Card, new
            {
                sprintId = "s1",
                title = "T",
                description = (string?)null,
                column = "todo",
                position = 1000,
                assigneeId = (string?)null,
                categoryId = (string?)null,
                blockedReason = (string?)null,
                previousColumn = (string?)null,
                extra = "drop",
            }));

        Assert.Equal(
            "{\"teamId\":\"t1\",\"email\":\"a@example.com\",\"status\":\"revoked\",\"revokedAt\":\"2026-12-16T10:00:00Z\"}",
            AuditPayloadGuard.Serialize(AuditEntities.Invitation, new
            {
                teamId = "t1",
                email = "a@example.com",
                status = "revoked",
                revokedAt = "2026-12-16T10:00:00Z",
                token = "drop",
            }));

        Assert.Equal(
            "{\"number\":2,\"state\":\"active\",\"origin\":\"lead\",\"startOn\":\"2026-12-16\"," +
            "\"endOn\":\"2026-12-20\",\"endsAt\":\"2026-12-21T06:00:00Z\"}",
            AuditPayloadGuard.Serialize(AuditEntities.Sprint, new
            {
                number = 2,
                state = "active",
                origin = "lead",
                startOn = "2026-12-16",
                endOn = "2026-12-20",
                endsAt = "2026-12-21T06:00:00Z",
                secret = "drop",
            }));

        Assert.Equal(
            "{\"targetUserId\":\"u1\",\"startedAt\":\"2026-12-16T10:00:00Z\"}",
            AuditPayloadGuard.Serialize(AuditEntities.EmulationSession, new
            {
                targetUserId = "u1",
                startedAt = "2026-12-16T10:00:00Z",
                extra = "drop",
            }));

        Assert.Equal(
            "{\"teamId\":\"t1\",\"categoryId\":\"c1\"}",
            AuditPayloadGuard.Serialize(
                AuditEntities.TeamCategoryActivation,
                new { teamId = "t1", categoryId = "c1", extra = "drop" }));

        Assert.Equal(
            "{\"status\":\"approved\",\"categoryId\":\"c1\",\"resolvedBy\":\"u1\"}",
            AuditPayloadGuard.Serialize(AuditEntities.CategoryRequest, new
            {
                status = "approved",
                categoryId = "c1",
                resolvedBy = "u1",
                extra = "drop",
            }));

        Assert.Equal(
            "{\"state\":\"closed\",\"closedAt\":\"2026-12-16T10:00:00Z\",\"closedBy\":\"u1\"}",
            AuditPayloadGuard.Serialize(AuditEntities.Sprint, new
            {
                state = "closed",
                closedAt = "2026-12-16T10:00:00Z",
                closedBy = "u1",
                token = "drop",
            }));

        var membership = JsonSerializer.Deserialize<JsonElement>(AuditPayloadGuard.Serialize(
            AuditEntities.Membership,
            new { teamId = "t1", userId = "u1", role = "lead", leadKind = "principal", extra = "drop" }));
        Assert.True(membership.TryGetProperty("leadKind", out var leadKind));
        Assert.Equal("principal", leadKind.GetString());
        Assert.False(membership.TryGetProperty("extra", out _));

        var team = JsonSerializer.Deserialize<JsonElement>(AuditPayloadGuard.Serialize(
            AuditEntities.Team,
            new { name = "Ventas", timezone = "America/Mexico_City", password = "drop" }));
        Assert.True(team.TryGetProperty("name", out _));
        Assert.False(team.TryGetProperty("password", out _));

        var ids = JsonSerializer.Deserialize<JsonElement>(AuditPayloadGuard.Serialize(
            AuditEntities.Invitation,
            new
            {
                teamId = "t1",
                email = "a@example.com",
                status = "accepted",
                acceptedAt = "2026-12-16T10:00:00Z",
                acceptedBy = "u1",
            }));
        Assert.Equal("u1", ids.GetProperty("acceptedBy").GetString());
    }

    [Fact]
    public void Entities_ContainsTheElevenAllowedEntities()
    {
        Assert.Equal(11, AuditEntities.All.Count);
        Assert.Equal(11, AuditPayloadGuard.Entities.Count);
        Assert.Contains("user", AuditEntities.All);
        Assert.Contains("emulation_session", AuditEntities.All);
        Assert.Contains("instance_settings", AuditEntities.All);
    }

    [Fact]
    public void Serialize_InstanceSettingsKeepsOnlySafeKeysAndDropsSecrets()
    {
        var json = AuditPayloadGuard.Serialize(AuditEntities.InstanceSettings, new
        {
            baseUrl = "https://tablero.example.com",
            setupCompleted = true,
            setupToken = "secret-token",
            password = "secret-password",
            passwordHash = "secret-hash",
        });

        Assert.Equal("{\"baseUrl\":\"https://tablero.example.com\",\"setupCompleted\":true}", json);
    }
}
