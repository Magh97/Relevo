using Tablero.Api.Sprints;
using Xunit;

namespace Tablero.Api.Tests;

public class SprintRulesTests
{
    [Theory]
    [InlineData("2026-12-16", true)]
    [InlineData("2027-01-15", true)]
    [InlineData("2026-12-16T00:00:00Z", false)]
    [InlineData("2026-02-30", false)]
    [InlineData("16/12/2026", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void TryParseDate_RequiresYyyyMmDd(string? raw, bool expected)
    {
        Assert.Equal(expected, SprintDates.TryParseDate(raw, out _));
    }

    [Fact]
    public void ToZone_EmitsTeamOffsetAtThatInstant()
    {
        var endsAtUtc = DateTimeOffset.Parse("2027-01-16T06:00:00Z");

        var mexico = TimeZoneInfo.FindSystemTimeZoneById("America/Mexico_City");
        var mexicoLocal = RequestTimeZone.ToZone(endsAtUtc, mexico);
        Assert.Equal("2027-01-16T00:00:00-06:00", mexicoLocal.ToString("yyyy-MM-ddTHH:mm:sszzz"));

        var newYork = TimeZoneInfo.FindSystemTimeZoneById("America/New_York");
        var newYorkLocal = RequestTimeZone.ToZone(endsAtUtc, newYork);
        Assert.Equal("2027-01-16T01:00:00-05:00", newYorkLocal.ToString("yyyy-MM-ddTHH:mm:sszzz"));
    }

    [Fact]
    public void ToZone_ResolvesDstOffset()
    {
        var summerUtc = DateTimeOffset.Parse("2027-07-16T06:00:00Z");
        var newYork = TimeZoneInfo.FindSystemTimeZoneById("America/New_York");

        var local = RequestTimeZone.ToZone(summerUtc, newYork);
        Assert.Equal("2027-07-16T02:00:00-04:00", local.ToString("yyyy-MM-ddTHH:mm:sszzz"));
    }
}
