using System.Globalization;
using System.Text.Json;
using Npgsql;
using NpgsqlTypes;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
using Tablero.Api.Emulation;
using Tablero.Api.Errors;

namespace Tablero.Api.Sprints;

internal static class SprintEndpoints
{
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/teams/{teamId}/sprints", ListSprintsAsync);
        app.MapPost("/api/teams/{teamId}/sprints", CreateSprintAsync);
        app.MapGet("/api/teams/{teamId}/sprints/{sprintId}", GetSprintAsync);
        app.MapPatch("/api/teams/{teamId}/sprints/{sprintId}", UpdateSprintAsync);
        app.MapPost("/api/teams/{teamId}/sprints/{sprintId}/close", CloseSprintAsync);
    }

    private static async Task<IResult> ListSprintsAsync(
        string teamId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var effectiveUser = EmulationContext.ResolveEffectiveUser(httpContext, allowEmulation: true);
        var (lead, authError) = await TeamAccess.RequireLeadForUserAsync(effectiveUser, teamId, connection, cancellationToken);
        if (authError is not null)
        {
            return authError;
        }

        var (zone, zoneError) = RequestTimeZone.Resolve(httpContext, lead!.TimeZone);
        if (zoneError is not null)
        {
            return zoneError;
        }

        var sprints = new List<SprintResponse>();
        await using (var select = new NpgsqlCommand(
            $"SELECT {SprintQueries.Columns} FROM sprints WHERE team_id = @teamId ORDER BY number ASC", connection))
        {
            select.Parameters.AddWithValue("teamId", lead.TeamId);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                sprints.Add(SprintQueries.ToResponse(SprintQueries.ReadRow(reader), zone!));
            }
        }

        return Results.Json(sprints);
    }

    private static async Task<IResult> CreateSprintAsync(
        string teamId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var (lead, authError) = await TeamAccess.RequireLeadAsync(httpContext, teamId, connection, cancellationToken);
        if (authError is not null)
        {
            return authError;
        }

        var (zone, zoneError) = RequestTimeZone.Resolve(httpContext, lead!.TimeZone);
        if (zoneError is not null)
        {
            return zoneError;
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<SprintCreateDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        var errors = new List<ProblemError>();
        var startOk = SprintDates.TryParseDate(dto!.StartOn, out var startOn);
        if (!startOk)
        {
            errors.Add(new ProblemError("startOn", "startOn es obligatorio con formato YYYY-MM-DD."));
        }

        var endOk = SprintDates.TryParseDate(dto.EndOn, out var endOn);
        if (!endOk)
        {
            errors.Add(new ProblemError("endOn", "endOn es obligatorio con formato YYYY-MM-DD."));
        }

        if (startOk && endOk && endOn < startOn)
        {
            errors.Add(new ProblemError("endOn", "endOn debe ser mayor o igual que startOn."));
        }

        if (errors.Count > 0)
        {
            return ApiProblems.Validation(errors);
        }

        try
        {
            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            string? teamTimeZone;
            await using (var lockTeam = new NpgsqlCommand(
                "SELECT timezone FROM teams WHERE id = @teamId FOR UPDATE", connection, transaction))
            {
                lockTeam.Parameters.AddWithValue("teamId", lead.TeamId);
                teamTimeZone = (string?)await lockTeam.ExecuteScalarAsync(cancellationToken);
            }

            if (teamTimeZone is null)
            {
                return ApiProblems.NotFound("Equipo no encontrado.");
            }

            bool endsInFuture;
            await using (var check = new NpgsqlCommand(
                "SELECT ((@endOn::date + 1)::timestamp AT TIME ZONE @timezone) > now()", connection, transaction))
            {
                check.Parameters.Add(new NpgsqlParameter("endOn", NpgsqlDbType.Date) { Value = endOn });
                check.Parameters.AddWithValue("timezone", teamTimeZone);
                endsInFuture = (bool)(await check.ExecuteScalarAsync(cancellationToken))!;
            }

            if (!endsInFuture)
            {
                return ApiProblems.Create(
                    StatusCodes.Status422UnprocessableEntity,
                    "SPRINT_END_IN_PAST",
                    "Fecha de fin inválida",
                    "endOn debe ser una fecha futura: endsAt debe ser posterior a ahora.");
            }

            int nextNumber;
            var hasActive = false;
            var hasScheduled = false;
            await using (var status = new NpgsqlCommand(
                """
                SELECT COALESCE(MAX(number), 0) + 1,
                       COALESCE(bool_or(state = 'active'), false),
                       COALESCE(bool_or(state = 'scheduled'), false)
                FROM sprints
                WHERE team_id = @teamId
                """, connection, transaction))
            {
                status.Parameters.AddWithValue("teamId", lead.TeamId);
                await using var reader = await status.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                nextNumber = reader.GetInt32(0);
                hasActive = reader.GetBoolean(1);
                hasScheduled = reader.GetBoolean(2);
            }

            if (hasScheduled)
            {
                return ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "SPRINT_ALREADY_SCHEDULED",
                    "Ya existe un sprint programado",
                    "El equipo ya tiene un sprint programado.");
            }

            var state = hasActive ? "scheduled" : "active";
            SprintRow row;
            await using (var insert = new NpgsqlCommand(
                $"""
                INSERT INTO sprints (team_id, number, state, origin, start_on, end_on, ends_at, started_at, created_by)
                VALUES (@teamId, @number, @state, 'lead', @startOn, @endOn,
                        ((@endOn::date + 1)::timestamp AT TIME ZONE @timezone),
                        CASE WHEN @state = 'active' THEN now() ELSE NULL END,
                        @createdBy)
                RETURNING {SprintQueries.Columns}
                """, connection, transaction))
            {
                insert.Parameters.AddWithValue("teamId", lead.TeamId);
                insert.Parameters.AddWithValue("number", nextNumber);
                insert.Parameters.AddWithValue("state", state);
                insert.Parameters.Add(new NpgsqlParameter("startOn", NpgsqlDbType.Date) { Value = startOn });
                insert.Parameters.Add(new NpgsqlParameter("endOn", NpgsqlDbType.Date) { Value = endOn });
                insert.Parameters.AddWithValue("timezone", teamTimeZone);
                insert.Parameters.AddWithValue("createdBy", lead.User.UserId);
                await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                row = SprintQueries.ReadRow(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(lead.User.UserId),
                lead.TeamId,
                AuditEntities.Sprint,
                row.Id.ToString(),
                AuditAction.Create,
                before: null,
                after: SprintQueries.CreateAuditPayload(row),
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(SprintQueries.ToResponse(row, zone!), statusCode: StatusCodes.Status201Created);
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation
            && ex.ConstraintName == "ux_sprints_one_scheduled")
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "SPRINT_ALREADY_SCHEDULED",
                "Ya existe un sprint programado",
                "El equipo ya tiene un sprint programado.");
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation
            && ex.ConstraintName == "ux_sprints_one_active")
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "SPRINT_ALREADY_ACTIVE",
                "Ya existe un sprint activo",
                "El equipo ya tiene un sprint activo.");
        }
    }

    private static async Task<IResult> GetSprintAsync(
        string teamId,
        string sprintId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var effectiveUser = EmulationContext.ResolveEffectiveUser(httpContext, allowEmulation: true);
        var (lead, authError) = await TeamAccess.RequireLeadForUserAsync(effectiveUser, teamId, connection, cancellationToken);
        if (authError is not null)
        {
            return authError;
        }

        var (zone, zoneError) = RequestTimeZone.Resolve(httpContext, lead!.TimeZone);
        if (zoneError is not null)
        {
            return zoneError;
        }

        if (!Guid.TryParse(sprintId, out var sprintGuid))
        {
            return ApiProblems.NotFound("Sprint no encontrado.");
        }

        SprintRow? row = null;
        await using (var select = new NpgsqlCommand(
            $"SELECT {SprintQueries.Columns} FROM sprints WHERE id = @id AND team_id = @teamId", connection))
        {
            select.Parameters.AddWithValue("id", sprintGuid);
            select.Parameters.AddWithValue("teamId", lead.TeamId);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            if (await reader.ReadAsync(cancellationToken))
            {
                row = SprintQueries.ReadRow(reader);
            }
        }

        if (row is null)
        {
            return ApiProblems.NotFound("Sprint no encontrado.");
        }

        var cards = new List<CardResponse>();
        await using (var selectCards = new NpgsqlCommand(
            """
            SELECT c.id, c.sprint_id, c.title, c.description, c.assignee_id, u.email, c.column_key, c.position,
                   c.category_id, cat.name, c.blocked_reason, c.previous_column, c.created_by, c.created_at, c.updated_at
            FROM cards c
            LEFT JOIN users u ON u.id = c.assignee_id
            LEFT JOIN categories cat ON cat.id = c.category_id
            WHERE c.sprint_id = @sprintId
            ORDER BY c.column_key, c.position, c.id
            """, connection))
        {
            selectCards.Parameters.AddWithValue("sprintId", row.Id);
            await using var reader = await selectCards.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                cards.Add(new CardResponse(
                    reader.GetGuid(0),
                    reader.GetGuid(1),
                    reader.GetString(2),
                    reader.IsDBNull(3) ? null : reader.GetString(3),
                    reader.GetString(6),
                    reader.GetInt32(7),
                    reader.IsDBNull(4) ? null : reader.GetGuid(4),
                    reader.IsDBNull(5) ? null : reader.GetString(5),
                    reader.IsDBNull(8) ? null : reader.GetGuid(8),
                    reader.IsDBNull(9) ? null : reader.GetString(9),
                    reader.IsDBNull(10) ? null : reader.GetString(10),
                    reader.IsDBNull(11) ? null : reader.GetString(11),
                    reader.GetGuid(12),
                    RequestTimeZone.ToZone(reader.GetFieldValue<DateTimeOffset>(13), zone!),
                    RequestTimeZone.ToZone(reader.GetFieldValue<DateTimeOffset>(14), zone!)));
            }
        }

        return Results.Json(new SprintDetailResponse(SprintQueries.ToResponse(row, zone!), cards));
    }

    private static async Task<IResult> UpdateSprintAsync(
        string teamId,
        string sprintId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var (lead, authError) = await TeamAccess.RequireLeadAsync(httpContext, teamId, connection, cancellationToken);
        if (authError is not null)
        {
            return authError;
        }

        var (zone, zoneError) = RequestTimeZone.Resolve(httpContext, lead!.TimeZone);
        if (zoneError is not null)
        {
            return zoneError;
        }

        if (!Guid.TryParse(sprintId, out var sprintGuid))
        {
            return ApiProblems.NotFound("Sprint no encontrado.");
        }

        string rawBody;
        using (var bodyReader = new StreamReader(httpContext.Request.Body))
        {
            rawBody = await bodyReader.ReadToEndAsync(cancellationToken);
        }

        if (string.IsNullOrWhiteSpace(rawBody))
        {
            return ApiProblems.Validation([], "El cuerpo de la petición es obligatorio.");
        }

        JsonDocument document;
        try
        {
            document = JsonDocument.Parse(rawBody);
        }
        catch (JsonException)
        {
            return ApiProblems.Validation([], "El cuerpo debe ser un JSON válido.");
        }

        using (document)
        {
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object)
            {
                return ApiProblems.Validation([], "El cuerpo debe ser un objeto JSON.");
            }

            var hasStartOn = TryGetProperty(root, "startOn", out var startElement);
            DateOnly? requestedStartOn = null;
            if (hasStartOn)
            {
                if (startElement.ValueKind != JsonValueKind.String
                    || !SprintDates.TryParseDate(startElement.GetString(), out var parsedStart))
                {
                    return ApiProblems.Validation([new ProblemError("startOn", "startOn debe ser una fecha YYYY-MM-DD.")]);
                }

                requestedStartOn = parsedStart;
            }

            var hasEndOn = TryGetProperty(root, "endOn", out var endElement);
            DateOnly? requestedEndOn = null;
            var requestedEndOnNull = false;
            if (hasEndOn)
            {
                if (endElement.ValueKind == JsonValueKind.Null)
                {
                    requestedEndOnNull = true;
                }
                else if (endElement.ValueKind == JsonValueKind.String
                    && SprintDates.TryParseDate(endElement.GetString(), out var parsedEnd))
                {
                    requestedEndOn = parsedEnd;
                }
                else
                {
                    return ApiProblems.Validation([new ProblemError("endOn", "endOn debe ser una fecha YYYY-MM-DD o null.")]);
                }
            }

            if (!hasStartOn && !hasEndOn)
            {
                return ApiProblems.Validation([], "Debe indicar al menos startOn o endOn.");
            }

            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            string? teamTimeZone;
            await using (var lockTeam = new NpgsqlCommand(
                "SELECT timezone FROM teams WHERE id = @teamId FOR UPDATE", connection, transaction))
            {
                lockTeam.Parameters.AddWithValue("teamId", lead.TeamId);
                teamTimeZone = (string?)await lockTeam.ExecuteScalarAsync(cancellationToken);
            }

            if (teamTimeZone is null)
            {
                return ApiProblems.NotFound("Equipo no encontrado.");
            }

            SprintRow current;
            await using (var select = new NpgsqlCommand(
                $"SELECT {SprintQueries.Columns} FROM sprints WHERE id = @id AND team_id = @teamId FOR UPDATE",
                connection, transaction))
            {
                select.Parameters.AddWithValue("id", sprintGuid);
                select.Parameters.AddWithValue("teamId", lead.TeamId);
                await using var reader = await select.ExecuteReaderAsync(cancellationToken);
                if (!await reader.ReadAsync(cancellationToken))
                {
                    return ApiProblems.NotFound("Sprint no encontrado.");
                }

                current = SprintQueries.ReadRow(reader);
            }

            if (current.State == "closed")
            {
                return ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "SPRINT_CLOSED",
                    "El sprint está cerrado",
                    "Un sprint cerrado es de solo lectura.");
            }

            var finalStartOn = requestedStartOn ?? current.StartOn;
            DateOnly? finalEndOn;
            if (!hasEndOn)
            {
                finalEndOn = current.EndOn;
            }
            else if (requestedEndOnNull)
            {
                if (!(current.Origin == "system" && current.State == "active" && current.EndOn is null))
                {
                    return ApiProblems.Validation([
                        new ProblemError("endOn", "endOn solo puede ser null en el sprint temporal activo que aún no tiene fecha fin."),
                    ]);
                }

                if (hasStartOn)
                {
                    return ApiProblems.Validation([
                        new ProblemError("startOn", "No se puede cambiar startOn en el mismo PATCH que usa endOn=null."),
                    ]);
                }

                finalEndOn = null;
            }
            else
            {
                finalEndOn = requestedEndOn;
            }

            if (finalEndOn is null)
            {
                if (!(current.Origin == "system" && current.State == "active" && current.EndOn is null))
                {
                    return ApiProblems.Validation([new ProblemError("endOn", "endOn es obligatorio para este sprint.")]);
                }

                if (hasStartOn)
                {
                    return ApiProblems.Validation([
                        new ProblemError("startOn", "Un sprint temporal sin fecha fin no admite cambiar startOn."),
                    ]);
                }
            }
            else if (finalEndOn.Value < finalStartOn)
            {
                if (current.Origin == "system" && current.State == "active" && current.EndOn is null && !hasStartOn)
                {
                    // Sprint temporal sin fecha: fijar una fecha fin pasada ajusta start_on para
                    // respetar ck_sprints_dates (end_on >= start_on); el job lo cerrará en el siguiente tick.
                    finalStartOn = finalEndOn.Value;
                }
                else
                {
                    return ApiProblems.Validation([new ProblemError("endOn", "endOn debe ser mayor o igual que startOn.")]);
                }
            }

            SprintRow updated;
            await using (var update = new NpgsqlCommand(
                $"""
                UPDATE sprints
                SET start_on = @startOn,
                    end_on = @endOn,
                    ends_at = CASE WHEN @endOn IS NULL THEN NULL
                                   ELSE ((@endOn + 1)::timestamp AT TIME ZONE @timezone) END,
                    updated_at = now()
                WHERE id = @id
                RETURNING {SprintQueries.Columns}
                """, connection, transaction))
            {
                update.Parameters.Add(new NpgsqlParameter("startOn", NpgsqlDbType.Date) { Value = finalStartOn });
                update.Parameters.Add(new NpgsqlParameter("endOn", NpgsqlDbType.Date)
                {
                    Value = finalEndOn is null ? DBNull.Value : finalEndOn.Value,
                });
                update.Parameters.AddWithValue("timezone", teamTimeZone);
                update.Parameters.AddWithValue("id", current.Id);
                await using var reader = await update.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                updated = SprintQueries.ReadRow(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(lead.User.UserId),
                lead.TeamId,
                AuditEntities.Sprint,
                updated.Id.ToString(),
                AuditAction.Update,
                before: SprintQueries.UpdateAuditPayload(current),
                after: SprintQueries.UpdateAuditPayload(updated),
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(SprintQueries.ToResponse(updated, zone!));
        }
    }

    private static async Task<IResult> CloseSprintAsync(
        string teamId,
        string sprintId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        SprintClosureService closureService,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var (lead, authError) = await TeamAccess.RequireLeadAsync(httpContext, teamId, connection, cancellationToken);
        if (authError is not null)
        {
            return authError;
        }

        var (zone, zoneError) = RequestTimeZone.Resolve(httpContext, lead!.TimeZone);
        if (zoneError is not null)
        {
            return zoneError;
        }

        if (!Guid.TryParse(sprintId, out var sprintGuid))
        {
            return ApiProblems.NotFound("Sprint no encontrado.");
        }

        var outcome = await closureService.CloseActiveAsync(
            lead.TeamId,
            sprintGuid,
            AuditActor.User(lead.User.UserId),
            lead.User.UserId,
            cancellationToken);

        return outcome.Status switch
        {
            SprintCloseStatus.NotFound => ApiProblems.NotFound("Sprint no encontrado."),
            SprintCloseStatus.Closed => ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "SPRINT_CLOSED",
                "El sprint está cerrado",
                "Un sprint cerrado es de solo lectura."),
            SprintCloseStatus.NotActive => ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "SPRINT_NOT_ACTIVE",
                "El sprint no está activo",
                "Solo se puede cerrar el sprint activo del equipo."),
            SprintCloseStatus.NotDue => ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "SPRINT_NOT_ACTIVE",
                "El sprint no está vencido",
                "El cierre manual no exige que el sprint esté vencido."),
            _ => Results.Json(new SprintCloseResultResponse(
                SprintQueries.ToResponse(outcome.Closed!, zone!),
                SprintQueries.ToResponse(outcome.Active!, zone!),
                outcome.MovedCards)),
        };
    }

    private static bool TryGetProperty(JsonElement obj, string name, out JsonElement value)
    {
        foreach (var property in obj.EnumerateObject())
        {
            if (string.Equals(property.Name, name, StringComparison.OrdinalIgnoreCase))
            {
                value = property.Value;
                return true;
            }
        }

        value = default;
        return false;
    }
}
