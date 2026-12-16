using Tablero.Api.Cards;
using Xunit;

namespace Tablero.Api.Tests;

public class CardRulesTests
{
    [Theory]
    [InlineData("todo", "todo", null, true)]
    [InlineData("todo", "in_progress", null, true)]
    [InlineData("todo", "blocked", null, true)]
    [InlineData("todo", "completed", null, true)]
    [InlineData("in_progress", "todo", null, true)]
    [InlineData("in_progress", "in_progress", null, true)]
    [InlineData("in_progress", "blocked", null, true)]
    [InlineData("in_progress", "completed", null, true)]
    [InlineData("completed", "todo", null, true)]
    [InlineData("completed", "in_progress", null, true)]
    [InlineData("completed", "completed", null, true)]
    [InlineData("completed", "blocked", null, false)]
    [InlineData("blocked", "todo", "todo", true)]
    [InlineData("blocked", "in_progress", "in_progress", true)]
    [InlineData("blocked", "todo", "in_progress", false)]
    [InlineData("blocked", "in_progress", "todo", false)]
    [InlineData("blocked", "completed", "todo", false)]
    [InlineData("blocked", "blocked", "todo", false)]
    [InlineData("blocked", "todo", null, false)]
    [InlineData("todo", "nope", null, false)]
    public void CanTransition_MatchesColumnTransitionTable(string from, string to, string? previous, bool expected)
    {
        Assert.Equal(expected, CardRules.CanTransition(from, to, previous));
    }

    [Theory]
    [InlineData(3, null, 3)]
    [InlineData(3, 0, 0)]
    [InlineData(3, 2, 2)]
    [InlineData(3, 3, 3)]
    [InlineData(3, 99, 3)]
    [InlineData(0, 5, 0)]
    [InlineData(0, null, 0)]
    public void InsertIndex_ClampsPositionToDestinationColumn(int otherCount, int? position, int expected)
    {
        Assert.Equal(expected, CardRules.InsertIndex(otherCount, position));
    }

    [Theory]
    [InlineData(0, 1000)]
    [InlineData(1, 2000)]
    [InlineData(2, 3000)]
    public void PositionForIndex_UsesStepsOf1000(int index, int expected)
    {
        Assert.Equal(expected, CardRules.PositionForIndex(index));
    }
}
