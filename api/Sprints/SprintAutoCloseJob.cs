using Npgsql;
using NpgsqlTypes;
using Tablero.Api.Audit;

namespace Tablero.Api.Sprints;

/// <summary>
/// Job de autocierre (ADR-03/AD-14): BackgroundService dentro de la API.
/// Primer tick inmediato al arrancar y luego uno cada AUTOCLOSE_INTERVAL_SECONDS (default 30, mínimo 1).
/// </summary>
public sealed class SprintAutoCloseJob : BackgroundService
{
    private readonly TimeProvider _timeProvider;
    private readonly NpgsqlDataSource _dataSource;
    private readonly SprintClosureService _closureService;
    private readonly ILogger<SprintAutoCloseJob> _logger;
    private readonly SprintAutoCloseProcessor _processor = new();
    private readonly TimeSpan _interval;

    public SprintAutoCloseJob(
        TimeProvider timeProvider,
        NpgsqlDataSource dataSource,
        SprintClosureService closureService,
        IConfiguration configuration,
        ILogger<SprintAutoCloseJob> logger)
    {
        _timeProvider = timeProvider;
        _dataSource = dataSource;
        _closureService = closureService;
        _logger = logger;
        _interval = TimeSpan.FromSeconds(ResolveIntervalSeconds(configuration["AUTOCLOSE_INTERVAL_SECONDS"]));
    }

    public TimeSpan Interval => _interval;

    public static int ResolveIntervalSeconds(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return 30;
        }

        if (!int.TryParse(raw.Trim(), out var parsed))
        {
            return 30;
        }

        return parsed < 1 ? 1 : parsed;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("SprintAutoCloseJob iniciado; intervalo {IntervalSeconds} s", _interval.TotalSeconds);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await RunTickAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error inesperado en el tick de autocierre de sprints");
            }

            try
            {
                await Task.Delay(_interval, _timeProvider, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    public async Task<int> RunTickAsync(CancellationToken cancellationToken = default)
    {
        var now = _timeProvider.GetUtcNow();
        var candidates = new List<DueSprint>();

        await using (var connection = await _dataSource.OpenConnectionAsync(cancellationToken))
        await using (var select = new NpgsqlCommand(
            """
            SELECT id, team_id, ends_at
            FROM sprints
            WHERE state = 'active'
              AND ends_at IS NOT NULL
              AND ends_at <= @now
            ORDER BY ends_at ASC, id ASC
            """, connection))
        {
            select.Parameters.Add(new NpgsqlParameter("now", NpgsqlDbType.TimestampTz) { Value = now });
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                candidates.Add(new DueSprint(
                    reader.GetGuid(1),
                    reader.GetGuid(0),
                    reader.GetFieldValue<DateTimeOffset>(2)));
            }
        }

        var closed = await _processor.ProcessAsync(
            now,
            candidates,
            async (teamId, sprintId, tickNow, ct) =>
            {
                var outcome = await _closureService.CloseActiveAsync(
                    teamId,
                    sprintId,
                    AuditActor.System(),
                    closedBy: null,
                    ct,
                    now: tickNow,
                    requireDue: true);

                if (outcome.Status == SprintCloseStatus.Success && outcome.Active is not null)
                {
                    _logger.LogInformation(
                        "Autocierre: sprint {SprintId} del equipo {TeamId} cerrado; nuevo activo {NextSprintId}",
                        sprintId,
                        teamId,
                        outcome.Active.Id);
                    return new ClosureStep(true, outcome.Active.Id, outcome.Active.EndsAtUtc);
                }

                _logger.LogInformation(
                    "Autocierre omitido para sprint {SprintId} del equipo {TeamId}: {Status}",
                    sprintId,
                    teamId,
                    outcome.Status);
                return new ClosureStep(false, null, null);
            },
            (teamId, ex) => _logger.LogError(ex, "Error autocerrando los sprints del equipo {TeamId}", teamId),
            cancellationToken);

        if (closed.Count > 0)
        {
            _logger.LogInformation("Tick de autocierre: {ClosedCount} sprint(s) cerrado(s)", closed.Count);
        }

        return closed.Count;
    }
}
