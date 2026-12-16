using System.Security.Cryptography;
using System.Text;
using Tablero.Api.Auth;
using Tablero.Api.Security;
using Xunit;

namespace Tablero.Api.Tests;

public class SessionTokensTests
{
    [Fact]
    public void Generate_Returns32RandomBytesEncodedAsBase64Url()
    {
        var first = SessionTokens.Generate();
        var second = SessionTokens.Generate();

        Assert.Equal(43, first.Length);
        Assert.Matches("^[A-Za-z0-9_-]+$", first);
        Assert.NotEqual(first, second);
    }

    [Fact]
    public void Hash_ReturnsLowercaseSha256HexAndIsStable()
    {
        const string token = "fixed-token";
        var expected = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant();

        Assert.Equal(64, expected.Length);
        Assert.Equal(expected, SessionTokens.Hash(token));
        Assert.Equal(expected, SessionTokens.Hash(token));
        Assert.NotEqual(SessionTokens.Hash("otro-token"), expected);
    }
}

public class SessionCookieTests
{
    [Fact]
    public void BuildAuthCookie_ContainsContractAttributes()
    {
        var cookie = SessionCookie.BuildAuthCookie("token-abc", secure: false);

        Assert.Equal("tablero_session=token-abc; HttpOnly; SameSite=Lax; Path=/", cookie);
        Assert.DoesNotContain("Secure", cookie);
    }

    [Fact]
    public void BuildAuthCookie_AddsSecureWhenEnabled()
    {
        var cookie = SessionCookie.BuildAuthCookie("token-abc", secure: true);

        Assert.EndsWith("; Secure", cookie);
    }

    [Fact]
    public void BuildExpiredCookie_ExpiresTheCookie()
    {
        var cookie = SessionCookie.BuildExpiredCookie(secure: false);

        Assert.StartsWith("tablero_session=;", cookie);
        Assert.Contains("HttpOnly", cookie);
        Assert.Contains("SameSite=Lax", cookie);
        Assert.Contains("Max-Age=0", cookie);
    }
}
