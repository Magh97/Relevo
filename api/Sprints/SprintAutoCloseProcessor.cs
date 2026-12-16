namespace Tablero.Api.Sprints;

public static class SprintAutoCloseRules
{
    public const int MaxClosuresPerTeamPerTick = 50;

    public static bool IsDue(DateTimeOffset? endsAtUtc, DateTimeOffset nowUtc) =>
        endsAtUtc is not null && endsAtUtc.Value.ToUniversalTime() <= nowUtc.ToUniversalTime();

    /// <summary>
    /// 00:00 del día siguiente a endOn en la zona del equipo, convertido a UTC
    /// (equivale a ((end_on + 1)::timestamp AT TIME ZONE zone) de PostgreSQL).
    /// </summary>
    public static DateTimeOffset ComputeEndsAtUtc(DateOnly endOn, TimeZoneInfo zone)
    {
        var localNextDay = endOn.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified);
        var utc = TimeZoneInfo.ConvertTimeToUtc(localNextDay, zone);
        return new DateTimeOffset(utc, TimeSpan.Zero);
    }
}

public sealed record DueSprint(Guid TeamId, Guid SprintId, DateTimeOffset? EndsAtUtc);

public sealed record ClosureStep(bool Closed, Guid? NewActiveId, DateTimeOffset? NewActiveEndsAtUtc);

/// <summary>
/// Lógica testeable del tick de autocierre: decide qué vence (ends_at <= now, nunca null)
/// y encadena el cierre del nuevo activo si también está vencido, con tope por equipo.
/// </summary>
public sealed class SprintAutoCloseProcessor
{
    public async Task<IReadOnlyList<Guid>> ProcessAsync(
        DateTimeOffset nowUtc,
        IEnumerable<DueSprint> candidates,
        Func<Guid, Guid, DateTimeOffset, CancellationToken, Task<ClosureStep>> close,
        Action<Guid, Exception>? onError,
        CancellationToken cancellationToken = default)
    {
        var closed = new List<Guid>();

        foreach (var candidate in candidates)
        {
            if (!SprintAutoCloseRules.IsDue(candidate.EndsAtUtc, nowUtc))
            {
                continue;
            }

            Guid? currentSprintId = candidate.SprintId;
            var closuresForTeam = 0;

            while (currentSprintId is not null
                && closuresForTeam < SprintAutoCloseRules.MaxClosuresPerTeamPerTick)
            {
                ClosureStep step;
                try
                {
                    step = await close(candidate.TeamId, currentSprintId.Value, nowUtc, cancellationToken);
                }
                catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
                {
                    throw;
                }
                catch (Exception ex)
                {
                    onError?.Invoke(candidate.TeamId, ex);
                    break;
                }

                if (!step.Closed)
                {
                    break;
                }

                closed.Add(currentSprintId.Value);
                closuresForTeam++;

                if (step.NewActiveId is not null
                    && SprintAutoCloseRules.IsDue(step.NewActiveEndsAtUtc, nowUtc))
                {
                    currentSprintId = step.NewActiveId;
                }
                else
                {
                    break;
                }
            }
        }

        return closed;
    }
}
