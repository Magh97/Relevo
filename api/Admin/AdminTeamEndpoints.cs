using Npgsql;
using Tablero.Api.Errors;

namespace Tablero.Api.Admin;

internal static class AdminTeamEndpoints
{
    public static void Map(RouteGroupBuilder admin)
    {
        admin.MapGet("/teams", ListTeamsAsync);
        admin.MapPost("/teams", CreateTeamAsync);
        admin.MapPatch("/teams/{teamId}", UpdateTeamAsync);
        admin.MapPost("/teams/{teamId}/leads", AssignLeadAsync);
        admin.MapDelete("/teams/{teamId}/leads/{userId}", RevokeLeadAsync);
    }

    private static async Task<IResult> ListTeamsAsync(NpgsqlDataSource dataSource, CancellationToken cancellationToken)
    {
        var teams = new List<TeamResponse>();
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var select = new NpgsqlCommand(
            "SELECT id, name, timezone, created_at FROM teams ORDER BY lower(name), id", connection);
        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            teams.Add(AdminHelpers.ReadTeam(reader));
        }

        return Results.Json(teams);
    }

    private static async Task<IResult> CreateTeamAsync(
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var (dto, bodyError) = await ApiJson.ReadBodyAsync<TeamCreateDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        var (name, nameError) = AdminHelpers.ValidateTeamName(dto!.Name);
        if (nameError is not null)
        {
            return nameError;
        }

        if (string.IsNullOrWhiteSpace(dto.Timezone))
        {
            return ApiProblems.Validation([new ProblemError("timezone", "La zona horaria es obligatoria.")]);
        }

        var timezone = dto.Timezone.Trim();
        if (!AdminHelpers.IsTimeZoneValid(timezone))
        {
            return ApiProblems.Create(
                StatusCodes.Status422UnprocessableEntity,
                "INVALID_TIMEZONE",
                "Zona horaria inválida",
                "La zona horaria debe ser un identificador IANA válido.");
        }

        try
        {
            await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
            await using var insert = new NpgsqlCommand(
                """
                INSERT INTO teams (name, timezone)
                VALUES (@name, @timezone)
                RETURNING id, name, timezone, created_at
                """, connection);
            insert.Parameters.AddWithValue("name", name!);
            insert.Parameters.AddWithValue("timezone", timezone);

            await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
            await reader.ReadAsync(cancellationToken);
            return Results.Json(AdminHelpers.ReadTeam(reader), statusCode: StatusCodes.Status201Created);
        }
        catch (PostgresException ex) when (AdminHelpers.IsUniqueViolation(ex, AdminHelpers.TeamNameUniqueIndex))
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "TEAM_NAME_DUPLICATE",
                "Nombre de equipo duplicado",
                "Ya existe un equipo con ese nombre.");
        }
    }

    private static async Task<IResult> UpdateTeamAsync(
        string teamId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        if (!AdminHelpers.TryParseGuid(teamId, out var teamGuid))
        {
            return ApiProblems.NotFound("Equipo no encontrado.");
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<TeamUpdateDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        if (dto!.Name is null && dto.Timezone is null)
        {
            return ApiProblems.Validation([], "Debe indicar al menos name o timezone.");
        }

        string? newName = null;
        if (dto.Name is not null)
        {
            var (name, nameError) = AdminHelpers.ValidateTeamName(dto.Name);
            if (nameError is not null)
            {
                return nameError;
            }

            newName = name;
        }

        string? newTimezone = null;
        if (dto.Timezone is not null)
        {
            if (string.IsNullOrWhiteSpace(dto.Timezone) || !AdminHelpers.IsTimeZoneValid(dto.Timezone.Trim()))
            {
                return ApiProblems.Create(
                    StatusCodes.Status422UnprocessableEntity,
                    "INVALID_TIMEZONE",
                    "Zona horaria inválida",
                    "La zona horaria debe ser un identificador IANA válido.");
            }

            newTimezone = dto.Timezone.Trim();
        }

        try
        {
            await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            Guid id;
            string currentName;
            string currentTimezone;
            DateTime createdAt;

            await using (var select = new NpgsqlCommand(
                "SELECT id, name, timezone, created_at FROM teams WHERE id = @id FOR UPDATE", connection, transaction))
            {
                select.Parameters.AddWithValue("id", teamGuid);
                await using var reader = await select.ExecuteReaderAsync(cancellationToken);
                if (!await reader.ReadAsync(cancellationToken))
                {
                    return ApiProblems.NotFound("Equipo no encontrado.");
                }

                id = reader.GetGuid(0);
                currentName = reader.GetString(1);
                currentTimezone = reader.GetString(2);
                createdAt = reader.GetFieldValue<DateTimeOffset>(3).UtcDateTime;
            }

            var finalName = newName ?? currentName;
            var finalTimezone = newTimezone ?? currentTimezone;

            await using (var update = new NpgsqlCommand(
                "UPDATE teams SET name = @name, timezone = @timezone, updated_at = now() WHERE id = @id",
                connection, transaction))
            {
                update.Parameters.AddWithValue("name", finalName);
                update.Parameters.AddWithValue("timezone", finalTimezone);
                update.Parameters.AddWithValue("id", id);
                await update.ExecuteNonQueryAsync(cancellationToken);
            }

            if (!string.Equals(finalTimezone, currentTimezone, StringComparison.Ordinal))
            {
                // Misma transacción: recalcula el instante de cierre de los sprints activos/programados.
                await using var recalculate = new NpgsqlCommand(
                    """
                    UPDATE sprints
                    SET ends_at = ((end_on + 1)::timestamp AT TIME ZONE @timezone),
                        updated_at = now()
                    WHERE team_id = @teamId
                      AND state IN ('active', 'scheduled')
                      AND end_on IS NOT NULL
                    """, connection, transaction);
                recalculate.Parameters.AddWithValue("timezone", finalTimezone);
                recalculate.Parameters.AddWithValue("teamId", id);
                await recalculate.ExecuteNonQueryAsync(cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(new TeamResponse(id, finalName, finalTimezone, createdAt));
        }
        catch (PostgresException ex) when (AdminHelpers.IsUniqueViolation(ex, AdminHelpers.TeamNameUniqueIndex))
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "TEAM_NAME_DUPLICATE",
                "Nombre de equipo duplicado",
                "Ya existe un equipo con ese nombre.");
        }
    }

    private static async Task<IResult> AssignLeadAsync(
        string teamId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        if (!AdminHelpers.TryParseGuid(teamId, out var teamGuid))
        {
            return ApiProblems.NotFound("Equipo no encontrado.");
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<LeadAssignDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        if (string.IsNullOrWhiteSpace(dto!.UserId))
        {
            return ApiProblems.Validation([new ProblemError("userId", "El userId es obligatorio.")]);
        }

        if (!AdminHelpers.TryParseGuid(dto.UserId, out var userGuid))
        {
            return ApiProblems.Validation([new ProblemError("userId", "El userId debe ser un UUID válido.")]);
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        await using (var teamExists = new NpgsqlCommand(
            "SELECT 1 FROM teams WHERE id = @teamId", connection, transaction))
        {
            teamExists.Parameters.AddWithValue("teamId", teamGuid);
            if (await teamExists.ExecuteScalarAsync(cancellationToken) is null)
            {
                return ApiProblems.NotFound("Equipo no encontrado.");
            }
        }

        bool isAdmin;
        bool isActive;
        await using (var selectUser = new NpgsqlCommand(
            "SELECT is_admin, is_active FROM users WHERE id = @userId FOR UPDATE", connection, transaction))
        {
            selectUser.Parameters.AddWithValue("userId", userGuid);
            await using var reader = await selectUser.ExecuteReaderAsync(cancellationToken);
            if (!await reader.ReadAsync(cancellationToken))
            {
                return ApiProblems.NotFound("Usuario no encontrado.");
            }

            isAdmin = reader.GetBoolean(0);
            isActive = reader.GetBoolean(1);
        }

        if (isAdmin)
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "ADMIN_NOT_MEMBER",
                "Una cuenta admin no puede ser miembro",
                "Una cuenta administradora no puede ser lead ni miembro de un equipo.");
        }

        if (!isActive)
        {
            return ApiProblems.Create(
                StatusCodes.Status422UnprocessableEntity,
                "USER_INACTIVE",
                "Usuario inactivo",
                "Un usuario inactivo no puede ser asignado como lead.");
        }

        Guid? membershipId = null;
        string? currentRole = null;
        await using (var selectMembership = new NpgsqlCommand(
            "SELECT id, role FROM memberships WHERE team_id = @teamId AND user_id = @userId FOR UPDATE",
            connection, transaction))
        {
            selectMembership.Parameters.AddWithValue("teamId", teamGuid);
            selectMembership.Parameters.AddWithValue("userId", userGuid);
            await using var reader = await selectMembership.ExecuteReaderAsync(cancellationToken);
            if (await reader.ReadAsync(cancellationToken))
            {
                membershipId = reader.GetGuid(0);
                currentRole = reader.GetString(1);
            }
        }

        if (currentRole == "lead")
        {
            return Results.Json(new MembershipResponse(userGuid, teamGuid, "lead"));
        }

        if (membershipId is not null)
        {
            await using var promote = new NpgsqlCommand(
                "UPDATE memberships SET role = 'lead', updated_at = now() WHERE id = @id",
                connection, transaction);
            promote.Parameters.AddWithValue("id", membershipId.Value);
            await promote.ExecuteNonQueryAsync(cancellationToken);
        }
        else
        {
            await using var insert = new NpgsqlCommand(
                "INSERT INTO memberships (team_id, user_id, role) VALUES (@teamId, @userId, 'lead')",
                connection, transaction);
            insert.Parameters.AddWithValue("teamId", teamGuid);
            insert.Parameters.AddWithValue("userId", userGuid);
            await insert.ExecuteNonQueryAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return Results.Json(new MembershipResponse(userGuid, teamGuid, "lead"));
    }

    private static async Task<IResult> RevokeLeadAsync(
        string teamId,
        string userId,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        if (!AdminHelpers.TryParseGuid(teamId, out var teamGuid)
            || !AdminHelpers.TryParseGuid(userId, out var userGuid))
        {
            return ApiProblems.NotFound("Membresía lead no encontrada.");
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        await using (var lockTeam = new NpgsqlCommand(
            "SELECT 1 FROM teams WHERE id = @teamId FOR UPDATE", connection, transaction))
        {
            lockTeam.Parameters.AddWithValue("teamId", teamGuid);
            if (await lockTeam.ExecuteScalarAsync(cancellationToken) is null)
            {
                return ApiProblems.NotFound("Equipo no encontrado.");
            }
        }

        Guid membershipId;
        await using (var selectMembership = new NpgsqlCommand(
            """
            SELECT id FROM memberships
            WHERE team_id = @teamId AND user_id = @userId AND role = 'lead'
            FOR UPDATE
            """, connection, transaction))
        {
            selectMembership.Parameters.AddWithValue("teamId", teamGuid);
            selectMembership.Parameters.AddWithValue("userId", userGuid);
            var found = await selectMembership.ExecuteScalarAsync(cancellationToken);
            if (found is null)
            {
                return ApiProblems.NotFound("Membresía lead no encontrada.");
            }

            membershipId = (Guid)found;
        }

        await using (var countLeads = new NpgsqlCommand(
            "SELECT count(*) FROM memberships WHERE team_id = @teamId AND role = 'lead'",
            connection, transaction))
        {
            countLeads.Parameters.AddWithValue("teamId", teamGuid);
            var leadCount = Convert.ToInt64(await countLeads.ExecuteScalarAsync(cancellationToken));
            if (leadCount <= 1)
            {
                return ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "LAST_LEAD_REQUIRED",
                    "El equipo debe conservar al menos un lead",
                    "No se puede revocar al único lead del equipo.");
            }
        }

        await using (var delete = new NpgsqlCommand(
            "DELETE FROM memberships WHERE id = @id", connection, transaction))
        {
            delete.Parameters.AddWithValue("id", membershipId);
            await delete.ExecuteNonQueryAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return Results.NoContent();
    }
}
