using Tablero.Api.Security;
using Xunit;

namespace Tablero.Api.Tests;

public class Argon2idPasswordHasherTests
{
    private readonly Argon2idPasswordHasher _hasher = new();

    [Fact]
    public void Hash_ProducesPhcArgon2idFormat()
    {
        var hash = _hasher.Hash("correct horse battery staple");

        Assert.StartsWith("$argon2id$v=19$m=65536,t=3,p=1$", hash);

        var parts = hash.Split('$');
        Assert.Equal(6, parts.Length);
        Assert.Equal("argon2id", parts[1]);
        Assert.Equal("v=19", parts[2]);
        Assert.Equal("m=65536,t=3,p=1", parts[3]);
        // 16 bytes de sal -> 22 chars base64 sin padding; 32 bytes de hash -> 43 chars.
        Assert.Equal(22, parts[4].Length);
        Assert.Equal(43, parts[5].Length);
        Assert.DoesNotContain("=", parts[4]);
        Assert.DoesNotContain("=", parts[5]);
    }

    [Fact]
    public void Hash_UsesRandomSalt()
    {
        var first = _hasher.Hash("same-password-123");
        var second = _hasher.Hash("same-password-123");

        Assert.NotEqual(first, second);
    }

    [Fact]
    public void Verify_ReturnsTrueForCorrectPassword()
    {
        var hash = _hasher.Hash("s3cret-password!");

        Assert.True(_hasher.Verify(hash, "s3cret-password!"));
    }

    [Fact]
    public void Verify_ReturnsFalseForWrongPassword()
    {
        var hash = _hasher.Hash("s3cret-password!");

        Assert.False(_hasher.Verify(hash, "s3cret-password?"));
        Assert.False(_hasher.Verify(hash, ""));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("!PLACEHOLDER_ARGON2ID_HASH!SET_VIA_P04_OR_ADMIN")]
    [InlineData("no-es-un-hash")]
    [InlineData("$argon2i$v=19$m=65536,t=3,p=1$c2FsdHNhbHRzYWx0c2FsdA$aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaGhhc2g")]
    [InlineData("$argon2id$v=19$m=0,t=3,p=1$c2FsdHNhbHRzYWx0c2FsdA$aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaGhhc2g")]
    [InlineData("$argon2id$v=19$m=65536,t=3,p=1$***$***")]
    public void Verify_ReturnsFalseForMalformedOrForeignHash(string? encodedHash)
    {
        Assert.False(_hasher.Verify(encodedHash, "password"));
    }
}
