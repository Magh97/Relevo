using Npgsql;
using NpgsqlTypes;
using Tablero.Api.Audit;

namespace Tablero.Api.Sprints;

public enum SprintCloseStatus
{
    Success,
    NotFound,
    Closed,
    NotActive,
    NotDue,
}

public sealed record SprintCloseOutcome(
    SprintCloseStatus Status,
    SprintRow? Closed,
    SprintRow? Active,
    int MovedCards);

/// <summary>
/// Cierre de un sprint activo (reutilizable por el cierre manual y por el job de P-11).
/// Corre en una única transacción con bloqueo del equipo y de todos sus sprints.
/// </summary>
public sealed class SprintClosureService
{
    private readonly NpgsqlDataSource _dataSource;

    public SprintClosureService(NpgsqlDataSource dataSource)
    {
        _dataSource = dataSource;
    }

    public async Task<SprintCloseOutcome> CloseActiveAsync(
        Guid teamId,
        Guid sprintId,
        AuditActor actor,
        Guid? closedBy,
        CancellationToken cancellationToken,
        DateTimeOffset? now = null,
        bool requireDue = false)
    {
        var effectiveNow = (now ?? DateTimeOffset.UtcNow).ToUniversalTime();
        await using var connection = await _dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        string? teamTimeZone;
        await using (var selectTeam = new NpgsqlCommand(
            "SELECT timezone FROM teams WHERE id = @teamId FOR UPDATE", connection, transaction))
        {
            selectTeam.Parameters.AddWithValue("teamId", teamId);
            teamTimeZone = (string?)await selectTeam.ExecuteScalarAsync(cancellationToken);
        }

        if (teamTimeZone is null)
        {
            return new SprintCloseOutcome(SprintCloseStatus.NotFound, null, null, 0);
        }

        var sprints = new Dictionary<Guid, SprintRow>();
        await using (var selectSprints = new NpgsqlCommand(
            $"""
            SELECT {SprintQueries.Columns}
            FROM sprints
            WHERE team_id = @teamId
            ORDER BY number
            FOR UPDATE
            """, connection, transaction))
        {
            selectSprints.Parameters.AddWithValue("teamId", teamId);
            await using var reader = await selectSprints.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                var row = SprintQueries.ReadRow(reader);
                sprints[row.Id] = row;
            }
        }

        if (!sprints.TryGetValue(sprintId, out var target))
        {
            return new SprintCloseOutcome(SprintCloseStatus.NotFound, null, null, 0);
        }

        if (target.State == "closed")
        {
            return new SprintCloseOutcome(SprintCloseStatus.Closed, null, null, 0);
        }

        if (target.State != "active")
        {
            return new SprintCloseOutcome(SprintCloseStatus.NotActive, null, null, 0);
        }

        if (requireDue && !SprintAutoCloseRules.IsDue(target.EndsAtUtc, effectiveNow))
        {
            return new SprintCloseOutcome(SprintCloseStatus.NotDue, null, null, 0);
        }

        // 1) Cerrar el activo (libera el índice único de sprint activo por equipo).
        SprintRow closedRow;
        await using (var close = new NpgsqlCommand(
            $"""
            UPDATE sprints
            SET state = 'closed',
                closed_at = @now,
                closed_by = @closedBy,
                updated_at = @now
            WHERE id = @id
            RETURNING {SprintQueries.Columns}
            """, connection, transaction))
        {
            close.Parameters.Add(new NpgsqlParameter("now", NpgsqlDbType.TimestampTz) { Value = effectiveNow });
            close.Parameters.Add(new NpgsqlParameter("closedBy", NpgsqlDbType.Uuid)
            {
                Value = closedBy is null ? DBNull.Value : closedBy.Value,
            });
            close.Parameters.AddWithValue("id", target.Id);
            await using var reader = await close.ExecuteReaderAsync(cancellationToken);
            await reader.ReadAsync(cancellationToken);
            closedRow = SprintQueries.ReadRow(reader);
        }

        // 2) Siguiente: el programado pasa a activo; si no existe, se crea el temporal.
        var scheduled = sprints.Values.FirstOrDefault(row => row.State == "scheduled");
        SprintRow newActive;
        if (scheduled is not null)
        {
            await using (var activate = new NpgsqlCommand(
                $"""
                UPDATE sprints
                SET state = 'active',
                    started_at = @now,
                    start_on = (@now AT TIME ZONE @timezone)::date,
                    updated_at = @now
                WHERE id = @id
                RETURNING {SprintQueries.Columns}
                """, connection, transaction))
            {
                activate.Parameters.Add(new NpgsqlParameter("now", NpgsqlDbType.TimestampTz) { Value = effectiveNow });
                activate.Parameters.AddWithValue("timezone", teamTimeZone);
                activate.Parameters.AddWithValue("id", scheduled.Id);
                await using var reader = await activate.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                newActive = SprintQueries.ReadRow(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                actor,
                teamId,
                AuditEntities.Sprint,
                scheduled.Id.ToString(),
                AuditAction.Update,
                before: new
                {
                    state = scheduled.State,
                    startOn = SprintDates.FormatDate(scheduled.StartOn),
                    startedAt = scheduled.StartedAtUtc?.UtcDateTime,
                },
                after: new
                {
                    state = newActive.State,
                    startOn = SprintDates.FormatDate(newActive.StartOn),
                    startedAt = newActive.StartedAtUtc?.UtcDateTime,
                },
                cancellationToken);
        }
        else
        {
            var nextNumber = (sprints.Count == 0 ? 0 : sprints.Values.Max(row => row.Number)) + 1;
            await using (var insert = new NpgsqlCommand(
                $"""
                INSERT INTO sprints (team_id, number, state, origin, start_on, end_on, ends_at, started_at, created_by)
                VALUES (@teamId, @number, 'active', 'system', (@now AT TIME ZONE @timezone)::date, NULL, NULL, @now, NULL)
                RETURNING {SprintQueries.Columns}
                """, connection, transaction))
            {
                insert.Parameters.Add(new NpgsqlParameter("now", NpgsqlDbType.TimestampTz) { Value = effectiveNow });
                insert.Parameters.AddWithValue("teamId", teamId);
                insert.Parameters.AddWithValue("number", nextNumber);
                insert.Parameters.AddWithValue("timezone", teamTimeZone);
                await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                newActive = SprintQueries.ReadRow(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                actor,
                teamId,
                AuditEntities.Sprint,
                newActive.Id.ToString(),
                AuditAction.Create,
                before: null,
                after: SprintQueries.CreateAuditPayload(newActive),
                cancellationToken);
        }

        // 3) Arrastrar las tarjetas no completadas en la misma columna.
        var movedCardIds = new List<Guid>();
        await using (var moveCards = new NpgsqlCommand(
            """
            UPDATE cards
            SET sprint_id = @nextId
            WHERE sprint_id = @activeId AND column_key <> 'completed'
            RETURNING id
            """, connection, transaction))
        {
            moveCards.Parameters.AddWithValue("nextId", newActive.Id);
            moveCards.Parameters.AddWithValue("activeId", target.Id);
            await using var reader = await moveCards.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                movedCardIds.Add(reader.GetGuid(0));
            }
        }

        // 4) Auditar el cierre del activo y una fila por tarjeta movida.
        await AuditWriter.WriteAsync(
            connection,
            transaction,
            actor,
            teamId,
            AuditEntities.Sprint,
            target.Id.ToString(),
            AuditAction.Update,
            before: new
            {
                state = target.State,
                closedAt = target.ClosedAtUtc?.UtcDateTime,
                closedBy = target.ClosedBy,
            },
            after: new
            {
                state = closedRow.State,
                closedAt = closedRow.ClosedAtUtc?.UtcDateTime,
                closedBy = closedRow.ClosedBy,
            },
            cancellationToken);

        foreach (var cardId in movedCardIds)
        {
            await AuditWriter.WriteAsync(
                connection,
                transaction,
                actor,
                teamId,
                AuditEntities.Card,
                cardId.ToString(),
                AuditAction.Update,
                before: new { sprintId = target.Id },
                after: new { sprintId = newActive.Id },
                cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return new SprintCloseOutcome(SprintCloseStatus.Success, closedRow, newActive, movedCardIds.Count);
    }
}
