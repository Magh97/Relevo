using System.Text.Json;
using Microsoft.AspNetCore.RateLimiting;
using Npgsql;
using Tablero.Api.Admin;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
using Tablero.Api.Errors;
using Tablero.Api.Security;

namespace Tablero.Api.Invitations;

internal static class InvitationEndpoints
{
    private const int MinPasswordLength = 12;
    private const string DefaultPublicBaseUrl = "http://localhost:8080";

    public static void Map(WebApplication app)
    {
        app.MapGet("/api/invitations/{token}", GetPublicInvitationAsync);
        app.MapPost("/api/invitations/{token}/accept", AcceptInvitationAsync)
            .RequireRateLimiting(AuthRateLimits.AcceptPolicy);
        app.MapGet("/api/teams/{teamId}/invitations", ListInvitationsAsync);
        app.MapPost("/api/teams/{teamId}/invitations", CreateInvitationAsync);
        app.MapDelete("/api/teams/{teamId}/invitations/{invitationId}", RevokeInvitationAsync);
        app.MapDelete("/api/teams/{teamId}/members/{userId}", RemoveMemberAsync);
    }

    private static async Task<(AuthUser? User, Guid TeamId, IResult? Error)> RequireLeadAsync(
        HttpContext httpContext,
        string teamId,
        NpgsqlConnection connection,
        CancellationToken cancellationToken)
    {
        var user = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (user is null)
        {
            return (null, Guid.Empty, ApiProblems.AuthRequired());
        }

        if (!Guid.TryParse(teamId, out var teamGuid))
        {
            return (null, Guid.Empty, ApiProblems.NotFound("Equipo no encontrado."));
        }

        string? role;
        await using (var select = new NpgsqlCommand(
            "SELECT role FROM memberships WHERE team_id = @teamId AND user_id = @userId", connection))
        {
            select.Parameters.AddWithValue("teamId", teamGuid);
            select.Parameters.AddWithValue("userId", user.UserId);
            role = (string?)await select.ExecuteScalarAsync(cancellationToken);
        }

        if (role is null)
        {
            return (null, Guid.Empty, ApiProblems.NotFound("Equipo no encontrado."));
        }

        if (role != "lead")
        {
            return (null, Guid.Empty, ApiProblems.Forbidden("Solo un lead del equipo puede realizar esta acción."));
        }

        return (user, teamGuid, null);
    }

    private static InvitationResponse ReadInvitation(NpgsqlDataReader reader) =>
        new(
            reader.GetGuid(0),
            reader.GetGuid(1),
            reader.GetString(2),
            reader.GetString(3),
            reader.GetFieldValue<DateTimeOffset>(4).UtcDateTime,
            reader.GetFieldValue<DateTimeOffset>(5).UtcDateTime,
            reader.IsDBNull(6) ? null : reader.GetFieldValue<DateTimeOffset>(6).UtcDateTime,
            reader.IsDBNull(7) ? null : reader.GetFieldValue<DateTimeOffset>(7).UtcDateTime);

    private static async Task<IResult> ListInvitationsAsync(
        string teamId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var auth = await RequireLeadAsync(httpContext, teamId, connection, cancellationToken);
        if (auth.Error is not null)
        {
            return auth.Error;
        }

        var invitations = new List<InvitationResponse>();
        await using var select = new NpgsqlCommand(
            """
            SELECT i.id, i.team_id, i.email,
                   CASE WHEN i.accepted_at IS NOT NULL THEN 'accepted'
                        WHEN i.revoked_at IS NOT NULL THEN 'revoked'
                        WHEN i.expires_at <= now() THEN 'expired'
                        ELSE 'pending' END,
                   i.expires_at, i.created_at, i.accepted_at, i.revoked_at
            FROM invitations i
            WHERE i.team_id = @teamId
            ORDER BY i.created_at DESC, i.id
            """, connection);
        select.Parameters.AddWithValue("teamId", auth.TeamId);

        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            invitations.Add(ReadInvitation(reader));
        }

        return Results.Json(invitations);
    }

    private static async Task<IResult> CreateInvitationAsync(
        string teamId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        IConfiguration configuration,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var auth = await RequireLeadAsync(httpContext, teamId, connection, cancellationToken);
        if (auth.Error is not null)
        {
            return auth.Error;
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<InvitationCreateDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        if (string.IsNullOrWhiteSpace(dto!.Email))
        {
            return ApiProblems.Validation([new ProblemError("email", "El email es obligatorio.")]);
        }

        var email = AdminHelpers.NormalizeEmail(dto.Email);
        if (!AdminHelpers.IsValidEmail(email))
        {
            return ApiProblems.Validation([new ProblemError("email", "El email no tiene un formato válido.")]);
        }

        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        await using (var lockTeam = new NpgsqlCommand(
            "SELECT 1 FROM teams WHERE id = @teamId FOR UPDATE", connection, transaction))
        {
            lockTeam.Parameters.AddWithValue("teamId", auth.TeamId);
            if (await lockTeam.ExecuteScalarAsync(cancellationToken) is null)
            {
                return ApiProblems.NotFound("Equipo no encontrado.");
            }
        }

        Guid? existingUserId = null;
        var existingIsAdmin = false;
        await using (var selectUser = new NpgsqlCommand(
            "SELECT id, is_admin FROM users WHERE lower(email) = @email FOR UPDATE", connection, transaction))
        {
            selectUser.Parameters.AddWithValue("email", email);
            await using var reader = await selectUser.ExecuteReaderAsync(cancellationToken);
            if (await reader.ReadAsync(cancellationToken))
            {
                existingUserId = reader.GetGuid(0);
                existingIsAdmin = reader.GetBoolean(1);
            }
        }

        if (existingUserId is not null)
        {
            if (existingIsAdmin)
            {
                return ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "ADMIN_CANNOT_JOIN",
                    "Una cuenta admin no puede unirse a un equipo",
                    "Las cuentas administradoras no pueden ser miembros de un equipo.");
            }

            await using var memberCheck = new NpgsqlCommand(
                "SELECT 1 FROM memberships WHERE team_id = @teamId AND user_id = @userId LIMIT 1",
                connection, transaction);
            memberCheck.Parameters.AddWithValue("teamId", auth.TeamId);
            memberCheck.Parameters.AddWithValue("userId", existingUserId.Value);
            if (await memberCheck.ExecuteScalarAsync(cancellationToken) is not null)
            {
                return ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "ALREADY_MEMBER",
                    "Ya es miembro del equipo",
                    "La cuenta ya pertenece a este equipo.");
            }
        }

        await using (var pending = new NpgsqlCommand(
            """
            SELECT 1 FROM invitations
            WHERE team_id = @teamId
              AND lower(email) = @email
              AND accepted_at IS NULL
              AND revoked_at IS NULL
              AND expires_at > now()
            LIMIT 1
            """, connection, transaction))
        {
            pending.Parameters.AddWithValue("teamId", auth.TeamId);
            pending.Parameters.AddWithValue("email", email);
            if (await pending.ExecuteScalarAsync(cancellationToken) is not null)
            {
                return ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "INVITATION_PENDING",
                    "Invitación pendiente",
                    "Ya existe una invitación pendiente para ese email en este equipo.");
            }
        }

        var token = SessionTokens.Generate();
        var tokenHash = SessionTokens.Hash(token);

        InvitationResponse invitation;
        await using (var insert = new NpgsqlCommand(
            """
            INSERT INTO invitations (team_id, email, token_hash, invited_by, expires_at)
            VALUES (@teamId, @email, @tokenHash, @invitedBy, now() + interval '7 days')
            RETURNING id, team_id, email, 'pending'::text, expires_at, created_at, accepted_at, revoked_at
            """, connection, transaction))
        {
            insert.Parameters.AddWithValue("teamId", auth.TeamId);
            insert.Parameters.AddWithValue("email", email);
            insert.Parameters.AddWithValue("tokenHash", tokenHash);
            insert.Parameters.AddWithValue("invitedBy", auth.User!.UserId);

            await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
            await reader.ReadAsync(cancellationToken);
            invitation = ReadInvitation(reader);
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(auth.User!.UserId),
            teamId: auth.TeamId,
            AuditEntities.Invitation,
            invitation.Id.ToString(),
            AuditAction.Create,
            before: null,
            after: new { teamId = auth.TeamId, email = invitation.Email, status = invitation.Status },
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        var baseUrl = configuration["PUBLIC_BASE_URL"];
        if (string.IsNullOrWhiteSpace(baseUrl))
        {
            baseUrl = DefaultPublicBaseUrl;
        }

        baseUrl = baseUrl.Trim().TrimEnd('/');
        var inviteUrl = $"{baseUrl}/invite/{token}";
        return Results.Json(new InvitationCreatedResponse(invitation, inviteUrl), statusCode: StatusCodes.Status201Created);
    }

    private static async Task<IResult> RevokeInvitationAsync(
        string teamId,
        string invitationId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var auth = await RequireLeadAsync(httpContext, teamId, connection, cancellationToken);
        if (auth.Error is not null)
        {
            return auth.Error;
        }

        if (!Guid.TryParse(invitationId, out var invitationGuid))
        {
            return ApiProblems.NotFound("Invitación no encontrada.");
        }

        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        Guid id;
        string? email = null;
        string? status = null;
        await using (var select = new NpgsqlCommand(
            """
            SELECT i.id, i.email,
                   CASE WHEN i.accepted_at IS NOT NULL THEN 'accepted'
                        WHEN i.revoked_at IS NOT NULL THEN 'revoked'
                        WHEN i.expires_at <= now() THEN 'expired'
                        ELSE 'pending' END
            FROM invitations i
            WHERE i.id = @invitationId AND i.team_id = @teamId
            FOR UPDATE
            """, connection, transaction))
        {
            select.Parameters.AddWithValue("invitationId", invitationGuid);
            select.Parameters.AddWithValue("teamId", auth.TeamId);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            if (await reader.ReadAsync(cancellationToken))
            {
                id = reader.GetGuid(0);
                email = reader.GetString(1);
                status = reader.GetString(2);
            }
            else
            {
                id = Guid.Empty;
            }
        }

        if (status is null)
        {
            return ApiProblems.NotFound("Invitación no encontrada.");
        }

        if (status == "accepted")
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "INVITATION_USED",
                "Invitación ya utilizada",
                "Esta invitación ya fue aceptada.");
        }

        if (status != "pending")
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "INVITATION_NOT_PENDING",
                "Invitación no pendiente",
                "La invitación ya está revocada o expirada.");
        }

        DateTime revokedAt;
        await using (var update = new NpgsqlCommand(
            "UPDATE invitations SET revoked_at = now() WHERE id = @id AND revoked_at IS NULL RETURNING revoked_at",
            connection, transaction))
        {
            update.Parameters.AddWithValue("id", id);
            await using var reader = await update.ExecuteReaderAsync(cancellationToken);
            await reader.ReadAsync(cancellationToken);
            revokedAt = reader.GetFieldValue<DateTimeOffset>(0).UtcDateTime;
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(auth.User!.UserId),
            teamId: auth.TeamId,
            AuditEntities.Invitation,
            id.ToString(),
            AuditAction.Update,
            before: new { teamId = auth.TeamId, email = email!, status = "pending" },
            after: new { teamId = auth.TeamId, email = email!, status = "revoked", revokedAt },
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> GetPublicInvitationAsync(
        string token,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var tokenHash = SessionTokens.Hash(token);

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var select = new NpgsqlCommand(
            """
            SELECT i.email, t.name,
                   CASE WHEN i.accepted_at IS NOT NULL THEN 'accepted'
                        WHEN i.revoked_at IS NOT NULL THEN 'revoked'
                        WHEN i.expires_at <= now() THEN 'expired'
                        ELSE 'pending' END,
                   i.expires_at,
                   EXISTS (SELECT 1 FROM users u WHERE lower(u.email) = lower(i.email)),
                   EXISTS (SELECT 1 FROM users u
                           JOIN memberships m ON m.user_id = u.id
                           WHERE lower(u.email) = lower(i.email) AND m.team_id = i.team_id)
            FROM invitations i
            JOIN teams t ON t.id = i.team_id
            WHERE i.token_hash = @tokenHash
            """, connection);
        select.Parameters.AddWithValue("tokenHash", tokenHash);

        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            return ApiProblems.NotFound("Invitación no encontrada.");
        }

        var response = new InvitationPublicResponse(
            reader.GetString(0),
            reader.GetString(1),
            reader.GetString(2),
            reader.GetFieldValue<DateTimeOffset>(3).UtcDateTime,
            reader.GetBoolean(4),
            reader.GetBoolean(5));
        return Results.Json(response);
    }

    private static async Task<IResult> AcceptInvitationAsync(
        string token,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        Argon2idPasswordHasher passwordHasher,
        AuthService authService,
        IConfiguration configuration,
        CancellationToken cancellationToken)
    {
        InvitationAcceptDto? dto = null;
        using (var bodyReader = new StreamReader(httpContext.Request.Body))
        {
            var rawBody = await bodyReader.ReadToEndAsync(cancellationToken);
            if (!string.IsNullOrWhiteSpace(rawBody))
            {
                try
                {
                    dto = JsonSerializer.Deserialize<InvitationAcceptDto>(rawBody, JsonSerializerOptions.Web);
                }
                catch (JsonException)
                {
                    return ApiProblems.Validation([], "El cuerpo debe ser un JSON válido.");
                }
            }
        }

        dto ??= new InvitationAcceptDto();

        var tokenHash = SessionTokens.Hash(token);

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        Guid invitationId;
        Guid teamId;
        string email;
        string status;
        await using (var select = new NpgsqlCommand(
            """
            SELECT i.id, i.team_id, i.email,
                   CASE WHEN i.accepted_at IS NOT NULL THEN 'accepted'
                        WHEN i.revoked_at IS NOT NULL THEN 'revoked'
                        WHEN i.expires_at <= now() THEN 'expired'
                        ELSE 'pending' END
            FROM invitations i
            WHERE i.token_hash = @tokenHash
            FOR UPDATE
            """, connection, transaction))
        {
            select.Parameters.AddWithValue("tokenHash", tokenHash);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            if (!await reader.ReadAsync(cancellationToken))
            {
                return ApiProblems.NotFound("Invitación no encontrada.");
            }

            invitationId = reader.GetGuid(0);
            teamId = reader.GetGuid(1);
            email = reader.GetString(2);
            status = reader.GetString(3);
        }

        if (status != "pending")
        {
            return status switch
            {
                "accepted" => ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "INVITATION_USED",
                    "Invitación ya utilizada",
                    "Esta invitación ya fue aceptada."),
                "revoked" => ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "INVITATION_REVOKED",
                    "Invitación revocada",
                    "Esta invitación fue revocada."),
                _ => ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "INVITATION_EXPIRED",
                    "Invitación expirada",
                    "Esta invitación ha expirado."),
            };
        }

        Guid? existingUserId = null;
        string existingEmail = email;
        var existingIsAdmin = false;
        await using (var selectUser = new NpgsqlCommand(
            "SELECT id, email, is_admin FROM users WHERE lower(email) = lower(@email) FOR UPDATE",
            connection, transaction))
        {
            selectUser.Parameters.AddWithValue("email", email);
            await using var reader = await selectUser.ExecuteReaderAsync(cancellationToken);
            if (await reader.ReadAsync(cancellationToken))
            {
                existingUserId = reader.GetGuid(0);
                existingEmail = reader.GetString(1);
                existingIsAdmin = reader.GetBoolean(2);
            }
        }

        if (existingUserId is null)
        {
            var errors = new List<ProblemError>();
            if (string.IsNullOrEmpty(dto.Password))
            {
                errors.Add(new ProblemError("password", "La contraseña es obligatoria para crear la cuenta."));
            }
            else if (dto.Password.Length < MinPasswordLength)
            {
                errors.Add(new ProblemError("password", $"La contraseña debe tener al menos {MinPasswordLength} caracteres."));
            }

            if (errors.Count > 0)
            {
                return ApiProblems.Validation(errors);
            }

            var normalizedEmail = AdminHelpers.NormalizeEmail(email);
            var passwordHash = passwordHasher.Hash(dto.Password!);

            Guid newUserId;
            string storedEmail;
            await using (var insertUser = new NpgsqlCommand(
                """
                INSERT INTO users (email, password_hash, is_admin, is_active)
                VALUES (@email, @passwordHash, false, true)
                RETURNING id, email
                """, connection, transaction))
            {
                insertUser.Parameters.AddWithValue("email", normalizedEmail);
                insertUser.Parameters.AddWithValue("passwordHash", passwordHash);
                await using var reader = await insertUser.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                newUserId = reader.GetGuid(0);
                storedEmail = reader.GetString(1);
            }

            Guid newMembershipId;
            await using (var insertMembership = new NpgsqlCommand(
                "INSERT INTO memberships (team_id, user_id, role) VALUES (@teamId, @userId, 'member') RETURNING id",
                connection, transaction))
            {
                insertMembership.Parameters.AddWithValue("teamId", teamId);
                insertMembership.Parameters.AddWithValue("userId", newUserId);
                newMembershipId = (Guid)(await insertMembership.ExecuteScalarAsync(cancellationToken))!;
            }

            DateTime acceptedAt;
            await using (var updateInvitation = new NpgsqlCommand(
                "UPDATE invitations SET accepted_at = now(), accepted_by = @userId WHERE id = @invitationId RETURNING accepted_at",
                connection, transaction))
            {
                updateInvitation.Parameters.AddWithValue("userId", newUserId);
                updateInvitation.Parameters.AddWithValue("invitationId", invitationId);
                await using var reader = await updateInvitation.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                acceptedAt = reader.GetFieldValue<DateTimeOffset>(0).UtcDateTime;
            }

            var sessionToken = SessionTokens.Generate();
            var sessionTokenHash = SessionTokens.Hash(sessionToken);
            await using (var insertSession = new NpgsqlCommand(
                """
                INSERT INTO sessions (user_id, token_hash, expires_at)
                VALUES (@userId, @tokenHash, now() + interval '12 hours')
                """, connection, transaction))
            {
                insertSession.Parameters.AddWithValue("userId", newUserId);
                insertSession.Parameters.AddWithValue("tokenHash", sessionTokenHash);
                await insertSession.ExecuteNonQueryAsync(cancellationToken);
            }

            var acceptActor = AuditActor.User(newUserId);
            await AuditWriter.WriteAsync(
                connection,
                transaction,
                acceptActor,
                teamId: null,
                AuditEntities.User,
                newUserId.ToString(),
                AuditAction.Create,
                before: null,
                after: new { email = storedEmail, isAdmin = false, isActive = true },
                cancellationToken);
            await AuditWriter.WriteAsync(
                connection,
                transaction,
                acceptActor,
                teamId: teamId,
                AuditEntities.Membership,
                newMembershipId.ToString(),
                AuditAction.Create,
                before: null,
                after: AdminHelpers.MembershipAuditPayload(teamId, newUserId, "member", null),
                cancellationToken);
            await AuditWriter.WriteAsync(
                connection,
                transaction,
                acceptActor,
                teamId: teamId,
                AuditEntities.Invitation,
                invitationId.ToString(),
                AuditAction.Update,
                before: new { teamId, email, status = "pending" },
                after: new { teamId, email, status = "accepted", acceptedAt, acceptedBy = newUserId },
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);

            var cookieSecure = !bool.TryParse(configuration["COOKIE_SECURE"], out var configuredSecure) || configuredSecure;
            httpContext.Response.Headers.Append("Set-Cookie", SessionCookie.BuildAuthCookie(sessionToken, cookieSecure));
            var me = await authService.GetMeAsync(
                new AuthUser(Guid.Empty, newUserId, storedEmail, false),
                cancellationToken);
            return Results.Json(me);
        }

        var currentUser = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (currentUser is null)
        {
            return ApiProblems.AuthRequired("Debe iniciar sesión con la cuenta del email invitado para aceptar.");
        }

        if (!string.Equals(currentUser.Email, email, StringComparison.OrdinalIgnoreCase))
        {
            return ApiProblems.Create(
                StatusCodes.Status401Unauthorized,
                "EMAIL_MISMATCH",
                "Sesión de otro usuario",
                "La sesión activa no corresponde al email de la invitación.");
        }

        if (existingIsAdmin)
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "ADMIN_CANNOT_JOIN",
                "Una cuenta admin no puede unirse a un equipo",
                "Las cuentas administradoras no pueden ser miembros de un equipo.");
        }

        await using (var memberCheck = new NpgsqlCommand(
            "SELECT 1 FROM memberships WHERE team_id = @teamId AND user_id = @userId LIMIT 1",
            connection, transaction))
        {
            memberCheck.Parameters.AddWithValue("teamId", teamId);
            memberCheck.Parameters.AddWithValue("userId", existingUserId.Value);
            if (await memberCheck.ExecuteScalarAsync(cancellationToken) is not null)
            {
                return ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "ALREADY_MEMBER",
                    "Ya es miembro del equipo",
                    "La cuenta ya pertenece a este equipo.");
            }
        }

        Guid existingMembershipId;
        await using (var insertMembership = new NpgsqlCommand(
            "INSERT INTO memberships (team_id, user_id, role) VALUES (@teamId, @userId, 'member') RETURNING id",
            connection, transaction))
        {
            insertMembership.Parameters.AddWithValue("teamId", teamId);
            insertMembership.Parameters.AddWithValue("userId", existingUserId.Value);
            existingMembershipId = (Guid)(await insertMembership.ExecuteScalarAsync(cancellationToken))!;
        }

        DateTime existingAcceptedAt;
        await using (var updateInvitation = new NpgsqlCommand(
            "UPDATE invitations SET accepted_at = now(), accepted_by = @userId WHERE id = @invitationId RETURNING accepted_at",
            connection, transaction))
        {
            updateInvitation.Parameters.AddWithValue("userId", existingUserId.Value);
            updateInvitation.Parameters.AddWithValue("invitationId", invitationId);
            await using var reader = await updateInvitation.ExecuteReaderAsync(cancellationToken);
            await reader.ReadAsync(cancellationToken);
            existingAcceptedAt = reader.GetFieldValue<DateTimeOffset>(0).UtcDateTime;
        }

        var existingActor = AuditActor.User(currentUser.UserId);
        await AuditWriter.WriteAsync(
            connection,
            transaction,
            existingActor,
            teamId: teamId,
            AuditEntities.Membership,
            existingMembershipId.ToString(),
            AuditAction.Create,
            before: null,
            after: AdminHelpers.MembershipAuditPayload(teamId, existingUserId.Value, "member", null),
            cancellationToken);
        await AuditWriter.WriteAsync(
            connection, transaction, existingActor, teamId: teamId, AuditEntities.Invitation,
            invitationId.ToString(),
            AuditAction.Update,
            before: new { teamId, email, status = "pending" },
            after: new { teamId, email, status = "accepted", acceptedAt = existingAcceptedAt, acceptedBy = existingUserId.Value },
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        var existingMe = await authService.GetMeAsync(currentUser, cancellationToken);
        return Results.Json(existingMe);
    }

    private static async Task<IResult> RemoveMemberAsync(
        string teamId,
        string userId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var auth = await RequireLeadAsync(httpContext, teamId, connection, cancellationToken);
        if (auth.Error is not null)
        {
            return auth.Error;
        }

        if (!Guid.TryParse(userId, out var targetGuid))
        {
            return ApiProblems.NotFound("Miembro no encontrado.");
        }

        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        Guid membershipId;
        string role;
        await using (var select = new NpgsqlCommand(
            "SELECT id, role FROM memberships WHERE team_id = @teamId AND user_id = @userId FOR UPDATE",
            connection, transaction))
        {
            select.Parameters.AddWithValue("teamId", auth.TeamId);
            select.Parameters.AddWithValue("userId", targetGuid);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            if (!await reader.ReadAsync(cancellationToken))
            {
                return ApiProblems.NotFound("Miembro no encontrado.");
            }

            membershipId = reader.GetGuid(0);
            role = reader.GetString(1);
        }

        if (role == "lead")
        {
            return ApiProblems.Forbidden("A los leads los revoca un administrador.");
        }

        await using (var delete = new NpgsqlCommand(
            "DELETE FROM memberships WHERE id = @id", connection, transaction))
        {
            delete.Parameters.AddWithValue("id", membershipId);
            await delete.ExecuteNonQueryAsync(cancellationToken);
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(auth.User!.UserId),
            teamId: auth.TeamId,
            AuditEntities.Membership,
            membershipId.ToString(),
            AuditAction.Delete,
            before: AdminHelpers.MembershipAuditPayload(auth.TeamId, targetGuid, role, null),
            after: null,
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.NoContent();
    }
}
