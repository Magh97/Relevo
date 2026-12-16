using Tablero.Api.Admin;
using Xunit;

namespace Tablero.Api.Tests;

public class AdminHelpersTests
{
    [Theory]
    [InlineData("America/Mexico_City", true)]
    [InlineData("UTC", true)]
    [InlineData("Europe/Madrid", true)]
    [InlineData("Mars/Olympus", false)]
    [InlineData("America/No_Existe", false)]
    [InlineData("", false)]
    [InlineData("   ", false)]
    [InlineData("America/Mexico City", false)]
    public void IsTimeZoneValid_ValidatesIanaIds(string timezone, bool expected)
    {
        Assert.Equal(expected, AdminHelpers.IsTimeZoneValid(timezone));
    }

    [Fact]
    public void ValidateTeamName_TrimsAndAcceptsUpTo80Chars()
    {
        var (name, error) = AdminHelpers.ValidateTeamName("  Equipo Demo  ");
        Assert.Null(error);
        Assert.Equal("Equipo Demo", name);

        var (longName, longError) = AdminHelpers.ValidateTeamName(new string('x', 80));
        Assert.Null(longError);
        Assert.Equal(80, longName!.Length);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void ValidateTeamName_RejectsEmpty(string? raw)
    {
        var (name, error) = AdminHelpers.ValidateTeamName(raw);
        Assert.Null(name);
        Assert.NotNull(error);
    }

    [Fact]
    public void ValidateTeamName_RejectsMoreThan80Chars()
    {
        var (name, error) = AdminHelpers.ValidateTeamName(new string('x', 81));
        Assert.Null(name);
        Assert.NotNull(error);
    }

    [Fact]
    public void NormalizeEmail_TrimsAndLowercases()
    {
        Assert.Equal("lead@demo.local", AdminHelpers.NormalizeEmail("  Lead@Demo.Local "));
    }

    [Theory]
    [InlineData("nuevo@example.com", true)]
    [InlineData("no-es-email", false)]
    [InlineData("a@b", false)]
    [InlineData("con espacio@example.com", false)]
    public void IsValidEmail_ValidatesFormat(string email, bool expected)
    {
        Assert.Equal(expected, AdminHelpers.IsValidEmail(email));
    }
}
