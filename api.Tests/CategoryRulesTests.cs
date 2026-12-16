using Tablero.Api.Categories;
using Xunit;

namespace Tablero.Api.Tests;

public class CategoryRulesTests
{
    [Fact]
    public void ValidateName_TrimsAndAcceptsUpTo80Chars()
    {
        var (name, error) = CategoryHelpers.ValidateName("  Ventas  ");
        Assert.Null(error);
        Assert.Equal("Ventas", name);

        var (longName, longError) = CategoryHelpers.ValidateName(new string('x', 80));
        Assert.Null(longError);
        Assert.Equal(80, longName!.Length);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx")]
    public void ValidateName_RejectsEmptyOrTooLong(string? raw)
    {
        var (name, error) = CategoryHelpers.ValidateName(raw);
        Assert.Null(name);
        Assert.NotNull(error);
    }

    [Theory]
    [InlineData("global", true, true, true)]
    [InlineData("global", true, false, false)]
    [InlineData("global", false, true, false)]
    [InlineData("global", false, false, false)]
    [InlineData("team", true, false, true)]
    [InlineData("team", false, false, false)]
    public void IsAvailable_ComputesGlobalAndTeamAvailability(string scope, bool isActive, bool activated, bool expected)
    {
        Assert.Equal(expected, CategoryHelpers.IsAvailable(scope, isActive, activated));
    }
}
