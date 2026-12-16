using Npgsql;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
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
        admin.MapPost("/teams/{teamId}/leads/{userId}/promote", PromoteLeadAsync);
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
        var actor = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (actor is null)
        {
            return ApiProblems.AuthRequired();
        }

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
            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            TeamResponse team;
            await using (var insert = new NpgsqlCommand(
                """
                INSERT INTO teams (name, timezone)
                VALUES (@name, @timezone)
                RETURNING id, name, timezone, created_at
                """, connection, transaction))
            {
                insert.Parameters.AddWithValue("name", name!);
                insert.Parameters.AddWithValue("timezone", timezone);

                await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                team = AdminHelpers.ReadTeam(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(actor.UserId),
                teamId: null,
                AuditEntities.Team,
                team.Id.ToString(),
                AuditAction.Create,
                before: null,
                after: new { name = team.Name, timezone = team.Timezone },
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(team, statusCode: StatusCodes.Status201Created);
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
        var actor = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (actor is null)
        {
            return ApiProblems.AuthRequired();
        }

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

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(actor.UserId),
                teamId: null,
                AuditEntities.Team,
                id.ToString(),
                AuditAction.Update,
                before: new { name = currentName, timezone = currentTimezone },
                after: new { name = finalName, timezone = finalTimezone },
                cancellationToken);

            if (!string.Equals(finalTimezone, currentTimezone, StringComparison.Ordinal))
            {
                // Misma transacción: recalcula el instante de cierre de los sprints activos/programados
                // y audita una fila por sprint afectado con {endsAt} antes/después.
                var previousEnds = new Dictionary<Guid, DateTime>();
                await using (var selectSprints = new NpgsqlCommand(
                    """
                    SELECT id, ends_at
                    FROM sprints
                    WHERE team_id = @teamId
                      AND state IN ('active', 'scheduled')
                      AND end_on IS NOT NULL
                    ORDER BY id
                    FOR UPDATE
                    """, connection, transaction))
                {
                    selectSprints.Parameters.AddWithValue("teamId", id);
                    await using var reader = await selectSprints.ExecuteReaderAsync(cancellationToken);
                    while (await reader.ReadAsync(cancellationToken))
                    {
                        previousEnds[reader.GetGuid(0)] = reader.GetFieldValue<DateTimeOffset>(1).UtcDateTime;
                    }
                }

                if (previousEnds.Count > 0)
                {
                    var updatedEnds = new List<(Guid Id, DateTime EndsAt)>();
                    await using (var recalculate = new NpgsqlCommand(
                        """
                        UPDATE sprints
                        SET ends_at = ((end_on + 1)::timestamp AT TIME ZONE @timezone),
                            updated_at = now()
                        WHERE team_id = @teamId
                          AND state IN ('active', 'scheduled')
                          AND end_on IS NOT NULL
                        RETURNING id, ends_at
                        """, connection, transaction))
                    {
                        recalculate.Parameters.AddWithValue("timezone", finalTimezone);
                        recalculate.Parameters.AddWithValue("teamId", id);
                        await using var reader = await recalculate.ExecuteReaderAsync(cancellationToken);
                        while (await reader.ReadAsync(cancellationToken))
                        {
                            updatedEnds.Add((reader.GetGuid(0), reader.GetFieldValue<DateTimeOffset>(1).UtcDateTime));
                        }
                    }

                    foreach (var (sprintId, endsAt) in updatedEnds)
                    {
                        await AuditWriter.WriteAsync(
                            connection,
                            transaction,
                            AuditActor.User(actor.UserId),
                            teamId: id,
                            AuditEntities.Sprint,
                            sprintId.ToString(),
                            AuditAction.Update,
                            before: new { endsAt = previousEnds[sprintId] },
                            after: new { endsAt },
                            cancellationToken);
                    }
                }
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
        var actor = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (actor is null)
        {
            return ApiProblems.AuthRequired();
        }

        if (!AdminHelpers.TryParseGuid(teamId, out var teamGuid))
        {
            return ApiProblems.NotFound("Equipo no encontrado.");
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<LeadAssignDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        var errors = new List<ProblemError>();
        var userGuid = Guid.Empty;
        if (string.IsNullOrWhiteSpace(dto!.UserId))
        {
            errors.Add(new ProblemError("userId", "El userId es obligatorio."));
        }
        else if (!AdminHelpers.TryParseGuid(dto.UserId, out userGuid))
        {
            errors.Add(new ProblemError("userId", "El userId debe ser un UUID válido."));
        }

        var kind = dto.Kind;
        if (kind is not ("principal" or "sucesor"))
        {
            errors.Add(new ProblemError("kind", "kind es obligatorio y debe ser 'principal' o 'sucesor'."));
        }

        if (errors.Count > 0)
        {
            return ApiProblems.Validation(errors);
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

        Guid? targetMembershipId = null;
        string? targetRole = null;
        string? targetLeadKind = null;
        await using (var selectTarget = new NpgsqlCommand(
            "SELECT id, role, lead_kind FROM memberships WHERE team_id = @teamId AND user_id = @userId FOR UPDATE",
            connection, transaction))
        {
            selectTarget.Parameters.AddWithValue("teamId", teamGuid);
            selectTarget.Parameters.AddWithValue("userId", userGuid);
            await using var reader = await selectTarget.ExecuteReaderAsync(cancellationToken);
            if (await reader.ReadAsync(cancellationToken))
            {
                targetMembershipId = reader.GetGuid(0);
                targetRole = reader.GetString(1);
                targetLeadKind = reader.IsDBNull(2) ? null : reader.GetString(2);
            }
        }

        var leads = new List<(Guid Id, Guid UserId, string? LeadKind)>();
        await using (var selectLeads = new NpgsqlCommand(
            "SELECT id, user_id, lead_kind FROM memberships WHERE team_id = @teamId AND role = 'lead' FOR UPDATE",
            connection, transaction))
        {
            selectLeads.Parameters.AddWithValue("teamId", teamGuid);
            await using var reader = await selectLeads.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                leads.Add((reader.GetGuid(0), reader.GetGuid(1), reader.IsDBNull(2) ? null : reader.GetString(2)));
            }
        }

        var principal = leads.FirstOrDefault(l => l.LeadKind == "principal");
        var successor = leads.FirstOrDefault(l => l.LeadKind == "sucesor");
        var hasPrincipal = principal != default;
        var hasSuccessor = successor != default;

        if (kind == "principal")
        {
            if (hasPrincipal)
            {
                return ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "PRIMARY_LEAD_ALREADY_ASSIGNED",
                    "El equipo ya tiene Lead principal",
                    "Solo puede existir un Lead principal por equipo.");
            }

            if (targetMembershipId is not null)
            {
                await using (var update = new NpgsqlCommand(
                    "UPDATE memberships SET role = 'lead', lead_kind = 'principal', updated_at = now() WHERE id = @id",
                    connection, transaction))
                {
                    update.Parameters.AddWithValue("id", targetMembershipId.Value);
                    await update.ExecuteNonQueryAsync(cancellationToken);
                }

                await AuditWriter.WriteAsync(
                    connection,
                    transaction,
                    AuditActor.User(actor.UserId),
                    teamId: teamGuid,
                    AuditEntities.Membership,
                    targetMembershipId.Value.ToString(),
                    AuditAction.Update,
                    before: AdminHelpers.MembershipAuditPayload(teamGuid, userGuid, targetRole!, targetLeadKind),
                    after: AdminHelpers.MembershipAuditPayload(teamGuid, userGuid, "lead", "principal"),
                    cancellationToken);
            }
            else
            {
                Guid newMembershipId;
                await using (var insert = new NpgsqlCommand(
                    """
                    INSERT INTO memberships (team_id, user_id, role, lead_kind)
                    VALUES (@teamId, @userId, 'lead', 'principal')
                    RETURNING id
                    """, connection, transaction))
                {
                    insert.Parameters.AddWithValue("teamId", teamGuid);
                    insert.Parameters.AddWithValue("userId", userGuid);
                    newMembershipId = (Guid)(await insert.ExecuteScalarAsync(cancellationToken))!;
                }

                await AuditWriter.WriteAsync(
                    connection,
                    transaction,
                    AuditActor.User(actor.UserId),
                    teamId: teamGuid,
                    AuditEntities.Membership,
                    newMembershipId.ToString(),
                    AuditAction.Create,
                    before: null,
                    after: AdminHelpers.MembershipAuditPayload(teamGuid, userGuid, "lead", "principal"),
                    cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(new MembershipResponse(userGuid, teamGuid, "lead", "principal"));
        }

        if (!hasPrincipal)
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "PRIMARY_LEAD_REQUIRED",
                "El equipo no tiene Lead principal",
                "Debe existir un Lead principal antes de asignar un sucesor.");
        }

        if (principal.UserId == userGuid)
        {
            return ApiProblems.Validation([
                new ProblemError("userId", "El Lead principal actual no puede ser el sucesor."),
            ]);
        }

        if (hasSuccessor)
        {
            if (successor.UserId == userGuid)
            {
                return Results.Json(new MembershipResponse(userGuid, teamGuid, "lead", "sucesor"));
            }

            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "SUCCESSOR_ALREADY_ASSIGNED",
                "El equipo ya tiene un sucesor",
                "Solo puede existir un sucesor en preparación por equipo.");
        }

        if (targetMembershipId is not null)
        {
            await using (var update = new NpgsqlCommand(
                "UPDATE memberships SET role = 'lead', lead_kind = 'sucesor', updated_at = now() WHERE id = @id",
                connection, transaction))
            {
                update.Parameters.AddWithValue("id", targetMembershipId.Value);
                await update.ExecuteNonQueryAsync(cancellationToken);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(actor.UserId),
                teamId: teamGuid,
                AuditEntities.Membership,
                targetMembershipId.Value.ToString(),
                AuditAction.Update,
                before: AdminHelpers.MembershipAuditPayload(teamGuid, userGuid, targetRole!, targetLeadKind),
                after: AdminHelpers.MembershipAuditPayload(teamGuid, userGuid, "lead", "sucesor"),
                cancellationToken);
        }
        else
        {
            Guid newMembershipId;
            await using (var insert = new NpgsqlCommand(
                """
                INSERT INTO memberships (team_id, user_id, role, lead_kind)
                VALUES (@teamId, @userId, 'lead', 'sucesor')
                RETURNING id
                """, connection, transaction))
            {
                insert.Parameters.AddWithValue("teamId", teamGuid);
                insert.Parameters.AddWithValue("userId", userGuid);
                newMembershipId = (Guid)(await insert.ExecuteScalarAsync(cancellationToken))!;
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(actor.UserId),
                teamId: teamGuid,
                AuditEntities.Membership,
                newMembershipId.ToString(),
                AuditAction.Create,
                before: null,
                after: AdminHelpers.MembershipAuditPayload(teamGuid, userGuid, "lead", "sucesor"),
                cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return Results.Json(new MembershipResponse(userGuid, teamGuid, "lead", "sucesor"));
    }

    private static async Task<IResult> RevokeLeadAsync(
        string teamId,
        string userId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var actor = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (actor is null)
        {
            return ApiProblems.AuthRequired();
        }

        if (!AdminHelpers.TryParseGuid(teamId, out var teamGuid))
        {
            return ApiProblems.NotFound("Equipo no encontrado.");
        }

        if (!AdminHelpers.TryParseGuid(userId, out var userGuid))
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

        var leads = new List<(Guid Id, Guid UserId, string? LeadKind)>();
        await using (var selectLeads = new NpgsqlCommand(
            "SELECT id, user_id, lead_kind FROM memberships WHERE team_id = @teamId AND role = 'lead' FOR UPDATE",
            connection, transaction))
        {
            selectLeads.Parameters.AddWithValue("teamId", teamGuid);
            await using var reader = await selectLeads.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                leads.Add((reader.GetGuid(0), reader.GetGuid(1), reader.IsDBNull(2) ? null : reader.GetString(2)));
            }
        }

        var targetIndex = leads.FindIndex(l => l.UserId == userGuid);
        if (targetIndex < 0)
        {
            return ApiProblems.NotFound("Membresía lead no encontrada.");
        }

        var target = leads[targetIndex];
        if (target.LeadKind == "sucesor")
        {
            await using (var delete = new NpgsqlCommand(
                "DELETE FROM memberships WHERE id = @id", connection, transaction))
            {
                delete.Parameters.AddWithValue("id", target.Id);
                await delete.ExecuteNonQueryAsync(cancellationToken);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(actor.UserId),
                teamId: teamGuid,
                AuditEntities.Membership,
                target.Id.ToString(),
                AuditAction.Delete,
                before: AdminHelpers.MembershipAuditPayload(teamGuid, target.UserId, "lead", "sucesor"),
                after: null,
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Results.NoContent();
        }

        var successor = leads.FirstOrDefault(l => l.LeadKind == "sucesor");
        if (successor == default)
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "PRIMARY_LEAD_REQUIRED",
                "El equipo no tiene sucesor",
                "No se puede retirar al Lead principal sin un sucesor en preparación.");
        }

        // Primero se borra al principal (libera el cupo único de principal) y luego se promueve al sucesor.
        await using (var delete = new NpgsqlCommand(
            "DELETE FROM memberships WHERE id = @id", connection, transaction))
        {
            delete.Parameters.AddWithValue("id", target.Id);
            await delete.ExecuteNonQueryAsync(cancellationToken);
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(actor.UserId),
            teamId: teamGuid,
            AuditEntities.Membership,
            target.Id.ToString(),
            AuditAction.Delete,
            before: AdminHelpers.MembershipAuditPayload(teamGuid, target.UserId, "lead", "principal"),
            after: null,
            cancellationToken);

        await using (var update = new NpgsqlCommand(
            "UPDATE memberships SET lead_kind = 'principal', updated_at = now() WHERE id = @id",
            connection, transaction))
        {
            update.Parameters.AddWithValue("id", successor.Id);
            await update.ExecuteNonQueryAsync(cancellationToken);
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(actor.UserId),
            teamId: teamGuid,
            AuditEntities.Membership,
            successor.Id.ToString(),
            AuditAction.Update,
            before: AdminHelpers.MembershipAuditPayload(teamGuid, successor.UserId, "lead", "sucesor"),
            after: AdminHelpers.MembershipAuditPayload(teamGuid, successor.UserId, "lead", "principal"),
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> PromoteLeadAsync(
        string teamId,
        string userId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var actor = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (actor is null)
        {
            return ApiProblems.AuthRequired();
        }

        if (!AdminHelpers.TryParseGuid(teamId, out var teamGuid))
        {
            return ApiProblems.NotFound("Equipo no encontrado.");
        }

        if (!AdminHelpers.TryParseGuid(userId, out var userGuid))
        {
            return ApiProblems.NotFound("El usuario no es el sucesor actual del equipo.");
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

        var leads = new List<(Guid Id, Guid UserId, string? LeadKind)>();
        await using (var selectLeads = new NpgsqlCommand(
            "SELECT id, user_id, lead_kind FROM memberships WHERE team_id = @teamId AND role = 'lead' FOR UPDATE",
            connection, transaction))
        {
            selectLeads.Parameters.AddWithValue("teamId", teamGuid);
            await using var reader = await selectLeads.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                leads.Add((reader.GetGuid(0), reader.GetGuid(1), reader.IsDBNull(2) ? null : reader.GetString(2)));
            }
        }

        var successorIndex = leads.FindIndex(l => l.UserId == userGuid && l.LeadKind == "sucesor");
        if (successorIndex < 0)
        {
            return ApiProblems.NotFound("El usuario no es el sucesor actual del equipo.");
        }

        var successor = leads[successorIndex];
        var principal = leads.FirstOrDefault(l => l.LeadKind == "principal");
        if (principal == default)
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "PRIMARY_LEAD_REQUIRED",
                "El equipo no tiene Lead principal",
                "No se puede promover al sucesor sin un Lead principal vigente.");
        }

        await using (var delete = new NpgsqlCommand(
            "DELETE FROM memberships WHERE id = @id", connection, transaction))
        {
            delete.Parameters.AddWithValue("id", principal.Id);
            await delete.ExecuteNonQueryAsync(cancellationToken);
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(actor.UserId),
            teamId: teamGuid,
            AuditEntities.Membership,
            principal.Id.ToString(),
            AuditAction.Delete,
            before: AdminHelpers.MembershipAuditPayload(teamGuid, principal.UserId, "lead", "principal"),
            after: null,
            cancellationToken);

        await using (var update = new NpgsqlCommand(
            "UPDATE memberships SET lead_kind = 'principal', updated_at = now() WHERE id = @id",
            connection, transaction))
        {
            update.Parameters.AddWithValue("id", successor.Id);
            await update.ExecuteNonQueryAsync(cancellationToken);
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(actor.UserId),
            teamId: teamGuid,
            AuditEntities.Membership,
            successor.Id.ToString(),
            AuditAction.Update,
            before: AdminHelpers.MembershipAuditPayload(teamGuid, successor.UserId, "lead", "sucesor"),
            after: AdminHelpers.MembershipAuditPayload(teamGuid, successor.UserId, "lead", "principal"),
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.Json(new MembershipResponse(successor.UserId, teamGuid, "lead", "principal"));
    }
}
