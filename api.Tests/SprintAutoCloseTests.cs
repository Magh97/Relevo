using Tablero.Api.Sprints;
using Xunit;

namespace Tablero.Api.Tests;

public class SprintAutoCloseTests
{
    private sealed class FakeTimeProvider : TimeProvider
    {
        private DateTimeOffset _now;

        public FakeTimeProvider(DateTimeOffset now) => _now = now;

        public override DateTimeOffset GetUtcNow() => _now;

        public void SetUtcNow(DateTimeOffset now) => _now = now;
    }

    [Fact]
    public void CstExample_EndsAtIsMidnightNextDayLocalInUtc_AndDueAtExactInstant()
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById("America/Mexico_City");
        var endsAt = SprintAutoCloseRules.ComputeEndsAtUtc(new DateOnly(2026, 12, 15), zone);
        Assert.Equal(new DateTimeOffset(2026, 12, 16, 6, 0, 0, TimeSpan.Zero), endsAt);

        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 12, 16, 5, 59, 59, TimeSpan.Zero));
        Assert.False(SprintAutoCloseRules.IsDue(endsAt, clock.GetUtcNow()));

        clock.SetUtcNow(new DateTimeOffset(2026, 12, 16, 6, 0, 0, TimeSpan.Zero));
        Assert.True(SprintAutoCloseRules.IsDue(endsAt, clock.GetUtcNow()));
    }

    [Fact]
    public void NewYorkExample_EndsAtIsFiveUtc()
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById("America/New_York");
        var endsAt = SprintAutoCloseRules.ComputeEndsAtUtc(new DateOnly(2026, 12, 15), zone);
        Assert.Equal(new DateTimeOffset(2026, 12, 16, 5, 0, 0, TimeSpan.Zero), endsAt);

        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 12, 16, 4, 59, 59, TimeSpan.Zero));
        Assert.False(SprintAutoCloseRules.IsDue(endsAt, clock.GetUtcNow()));
        clock.SetUtcNow(new DateTimeOffset(2026, 12, 16, 5, 0, 0, TimeSpan.Zero));
        Assert.True(SprintAutoCloseRules.IsDue(endsAt, clock.GetUtcNow()));
    }

    [Fact]
    public void TemporalWithoutEndsAt_IsNeverDue()
    {
        var now = new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        Assert.False(SprintAutoCloseRules.IsDue(null, now));
    }

    [Fact]
    public async Task Processor_DoesNotCloseBeforeEndsAt()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 12, 16, 5, 59, 59, TimeSpan.Zero));
        var now = clock.GetUtcNow();
        var candidate = new DueSprint(Guid.NewGuid(), Guid.NewGuid(), new DateTimeOffset(2026, 12, 16, 6, 0, 0, TimeSpan.Zero));
        var calls = 0;
        var processor = new SprintAutoCloseProcessor();

        var closed = await processor.ProcessAsync(
            now,
            [candidate],
            (_, _, _, _) => { calls++; return Task.FromResult(new ClosureStep(true, null, null)); },
            onError: null);

        Assert.Empty(closed);
        Assert.Equal(0, calls);
    }

    [Fact]
    public async Task Processor_ClosesExactlyAtEndsAt()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 12, 16, 6, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow();
        var sprintId = Guid.NewGuid();
        var candidate = new DueSprint(Guid.NewGuid(), sprintId, now);
        var calls = 0;
        var processor = new SprintAutoCloseProcessor();

        var closed = await processor.ProcessAsync(
            now,
            [candidate],
            (_, _, _, _) => { calls++; return Task.FromResult(new ClosureStep(true, null, null)); },
            onError: null);

        Assert.Equal(new[] { sprintId }, closed);
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task Processor_SkipsNullEndsAtCandidate()
    {
        var now = new DateTimeOffset(2026, 12, 16, 6, 0, 0, TimeSpan.Zero);
        var calls = 0;
        var processor = new SprintAutoCloseProcessor();

        var closed = await processor.ProcessAsync(
            now,
            [new DueSprint(Guid.NewGuid(), Guid.NewGuid(), null)],
            (_, _, _, _) => { calls++; return Task.FromResult(new ClosureStep(true, null, null)); },
            onError: null);

        Assert.Empty(closed);
        Assert.Equal(0, calls);
    }

    [Fact]
    public async Task Processor_ChainsTwoDueSprintsInSameTick()
    {
        var now = new DateTimeOffset(2026, 12, 16, 6, 0, 0, TimeSpan.Zero);
        var teamId = Guid.NewGuid();
        var first = Guid.NewGuid();
        var second = Guid.NewGuid();
        var future = Guid.NewGuid();
        var calls = new List<Guid>();
        var processor = new SprintAutoCloseProcessor();

        var closed = await processor.ProcessAsync(
            now,
            [new DueSprint(teamId, first, now)],
            (_, sprintId, _, _) =>
            {
                calls.Add(sprintId);
                if (sprintId == first)
                {
                    return Task.FromResult(new ClosureStep(true, second, now.AddSeconds(-1)));
                }

                if (sprintId == second)
                {
                    return Task.FromResult(new ClosureStep(true, future, now.AddSeconds(30)));
                }

                return Task.FromResult(new ClosureStep(false, null, null));
            },
            onError: null);

        Assert.Equal(new[] { first, second }, closed);
        Assert.Equal(new[] { first, second }, calls);
    }

    [Fact]
    public async Task Processor_StopsAtFiftyClosuresPerTeamPerTick()
    {
        var now = new DateTimeOffset(2026, 12, 16, 6, 0, 0, TimeSpan.Zero);
        var teamId = Guid.NewGuid();
        var calls = 0;
        var processor = new SprintAutoCloseProcessor();

        var closed = await processor.ProcessAsync(
            now,
            [new DueSprint(teamId, Guid.NewGuid(), now)],
            (_, _, _, _) =>
            {
                calls++;
                return Task.FromResult(new ClosureStep(true, Guid.NewGuid(), now));
            },
            onError: null);

        Assert.Equal(50, calls);
        Assert.Equal(50, closed.Count);
    }

    [Fact]
    public async Task Processor_ErrorInOneTeamDoesNotAbortTick()
    {
        var now = new DateTimeOffset(2026, 12, 16, 6, 0, 0, TimeSpan.Zero);
        var badTeam = Guid.NewGuid();
        var goodTeam = Guid.NewGuid();
        var goodSprint = Guid.NewGuid();
        var errors = new List<Guid>();
        var processor = new SprintAutoCloseProcessor();

        var closed = await processor.ProcessAsync(
            now,
            [
                new DueSprint(badTeam, Guid.NewGuid(), now),
                new DueSprint(goodTeam, goodSprint, now),
            ],
            (teamId, _, _, _) =>
            {
                if (teamId == badTeam)
                {
                    throw new InvalidOperationException("fallo simulado");
                }

                return Task.FromResult(new ClosureStep(true, null, null));
            },
            (teamId, _) => errors.Add(teamId));

        Assert.Equal(new[] { goodSprint }, closed);
        Assert.Equal(new[] { badTeam }, errors);
    }

    [Theory]
    [InlineData(null, 30)]
    [InlineData("", 30)]
    [InlineData("abc", 30)]
    [InlineData("30", 30)]
    [InlineData("45", 45)]
    [InlineData("1", 1)]
    [InlineData("0", 1)]
    [InlineData("-5", 1)]
    public void ResolveIntervalSeconds_DefaultsTo30AndClampsToMinimum1(string? raw, int expected)
    {
        Assert.Equal(expected, SprintAutoCloseJob.ResolveIntervalSeconds(raw));
    }
}
