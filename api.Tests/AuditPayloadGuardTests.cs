using Tablero.Api.Audit;
using Xunit;

namespace Tablero.Api.Tests;

public class AuditPayloadGuardTests
{
    [Fact]
    public void Serialize_ReturnsNullForNullPayload()
    {
        Assert.Null(AuditPayloadGuard.Serialize(null));
    }

    [Fact]
    public void Serialize_AllowsWhitelistedFieldsAndPasswordChangedFlag()
    {
        var json = AuditPayloadGuard.Serialize(new { passwordChanged = true });
        Assert.Equal("{\"passwordChanged\":true}", json);

        var userJson = AuditPayloadGuard.Serialize(new { email = "a@example.com", isAdmin = false, isActive = true });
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
    public void Serialize_RejectsForbiddenKeys(string forbiddenKey)
    {
        var payload = new Dictionary<string, object?> { [forbiddenKey] = "x" };
        Assert.Throws<InvalidOperationException>(() => AuditPayloadGuard.Serialize(payload));
    }

    [Fact]
    public void Serialize_RejectsNestedForbiddenKeys()
    {
        var payload = new { user = new Dictionary<string, object?> { ["token_hash"] = "abc" } };
        Assert.Throws<InvalidOperationException>(() => AuditPayloadGuard.Serialize(payload));
    }

    [Theory]
    [InlineData("$argon2id$v=19$m=65536,t=3,p=1$c2FsdA$aGFzaA")]
    [InlineData("!PLACEHOLDER_ARGON2ID_HASH!SET_VIA_P04_OR_ADMIN")]
    [InlineData("tablero_session=abc")]
    [InlineData("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")]
    public void Serialize_RejectsSensitiveValues(string forbiddenValue)
    {
        Assert.Throws<InvalidOperationException>(() => AuditPayloadGuard.Serialize(new { value = forbiddenValue }));
    }

    [Fact]
    public void Entities_ContainsTheTenAllowedEntities()
    {
        Assert.Equal(10, AuditEntities.All.Count);
        Assert.Contains("user", AuditEntities.All);
        Assert.Contains("emulation_session", AuditEntities.All);
    }
}
