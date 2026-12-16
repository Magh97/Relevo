using Npgsql;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
using Tablero.Api.Errors;
using Tablero.Api.Security;

namespace Tablero.Api.Admin;

internal static class AdminUserEndpoints
{
    private const int MinPasswordLength = 12;

    public static void Map(RouteGroupBuilder admin)
    {
        admin.MapGet("/users", ListUsersAsync);
        admin.MapPost("/users", CreateUserAsync);
        admin.MapGet("/users/{userId}", GetUserAsync);
        admin.MapPatch("/users/{userId}", UpdateUserAsync);
        admin.MapPost("/users/{userId}/password-reset", ResetPasswordAsync);
    }

    private static async Task<IResult> ListUsersAsync(NpgsqlDataSource dataSource, CancellationToken cancellationToken)
    {
        var users = new List<UserResponse>();
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var select = new NpgsqlCommand(
            "SELECT id, email, is_admin, is_active, created_at FROM users ORDER BY lower(email), id",
            connection);
        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            users.Add(AdminHelpers.ReadUser(reader));
        }

        return Results.Json(users);
    }

    private static async Task<IResult> GetUserAsync(
        string userId,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        if (!AdminHelpers.TryParseGuid(userId, out var id))
        {
            return ApiProblems.NotFound("Usuario no encontrado.");
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var select = new NpgsqlCommand(
            "SELECT id, email, is_admin, is_active, created_at FROM users WHERE id = @id", connection);
        select.Parameters.AddWithValue("id", id);
        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            return ApiProblems.NotFound("Usuario no encontrado.");
        }

        return Results.Json(AdminHelpers.ReadUser(reader));
    }

    private static async Task<IResult> CreateUserAsync(
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        Argon2idPasswordHasher passwordHasher,
        CancellationToken cancellationToken)
    {
        var actor = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (actor is null)
        {
            return ApiProblems.AuthRequired();
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<UserCreateDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        var errors = new List<ProblemError>();
        string? email = null;
        if (string.IsNullOrWhiteSpace(dto!.Email))
        {
            errors.Add(new ProblemError("email", "El email es obligatorio."));
        }
        else
        {
            var normalized = AdminHelpers.NormalizeEmail(dto.Email);
            if (AdminHelpers.IsValidEmail(normalized))
            {
                email = normalized;
            }
            else
            {
                errors.Add(new ProblemError("email", "El email no tiene un formato válido."));
            }
        }

        if (string.IsNullOrEmpty(dto.Password))
        {
            errors.Add(new ProblemError("password", "La contraseña es obligatoria."));
        }
        else if (dto.Password.Length < MinPasswordLength)
        {
            errors.Add(new ProblemError("password", $"La contraseña debe tener al menos {MinPasswordLength} caracteres."));
        }

        if (errors.Count > 0)
        {
            return ApiProblems.Validation(errors);
        }

        var isAdmin = dto.IsAdmin ?? false;
        var passwordHash = passwordHasher.Hash(dto.Password!);

        try
        {
            await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            UserResponse created;
            await using (var insert = new NpgsqlCommand(
                """
                INSERT INTO users (email, password_hash, is_admin, is_active)
                VALUES (@email, @passwordHash, @isAdmin, true)
                RETURNING id, email, is_admin, is_active, created_at
                """, connection, transaction))
            {
                insert.Parameters.AddWithValue("email", email!);
                insert.Parameters.AddWithValue("passwordHash", passwordHash);
                insert.Parameters.AddWithValue("isAdmin", isAdmin);

                await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                created = AdminHelpers.ReadUser(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(actor.UserId),
                teamId: null,
                AuditEntities.User,
                created.Id.ToString(),
                AuditAction.Create,
                before: null,
                after: new { email = created.Email, isAdmin = created.IsAdmin, isActive = created.IsActive },
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(created, statusCode: StatusCodes.Status201Created);
        }
        catch (PostgresException ex) when (AdminHelpers.IsUniqueViolation(ex, AdminHelpers.UserEmailUniqueIndex))
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "EMAIL_TAKEN",
                "Email en uso",
                "Ya existe una cuenta con ese email.");
        }
    }

    private static async Task<IResult> UpdateUserAsync(
        string userId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        if (!AdminHelpers.TryParseGuid(userId, out var targetId))
        {
            return ApiProblems.NotFound("Usuario no encontrado.");
        }

        var currentUser = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (currentUser is null)
        {
            return ApiProblems.AuthRequired();
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<UserUpdateDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        if (dto!.IsActive is null)
        {
            return ApiProblems.Validation([new ProblemError("isActive", "El campo isActive es obligatorio.")]);
        }

        var desiredActive = dto.IsActive.Value;

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        UserResponse existing;
        await using (var select = new NpgsqlCommand(
            "SELECT id, email, is_admin, is_active, created_at FROM users WHERE id = @id FOR UPDATE",
            connection, transaction))
        {
            select.Parameters.AddWithValue("id", targetId);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            if (!await reader.ReadAsync(cancellationToken))
            {
                return ApiProblems.NotFound("Usuario no encontrado.");
            }

            existing = AdminHelpers.ReadUser(reader);
        }

        if (!desiredActive)
        {
            if (targetId == currentUser.UserId)
            {
                return ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "CANNOT_DEACTIVATE_SELF",
                    "No puede desactivar su propia cuenta",
                    "Un administrador no puede desactivar su propia cuenta.");
            }

            var leadTeamIds = new List<Guid>();
            await using (var leadTeams = new NpgsqlCommand(
                """
                SELECT t.id
                FROM teams t
                JOIN memberships m ON m.team_id = t.id
                WHERE m.user_id = @userId AND m.role = 'lead'
                ORDER BY t.id
                FOR UPDATE OF t
                """, connection, transaction))
            {
                leadTeams.Parameters.AddWithValue("userId", targetId);
                await using var reader = await leadTeams.ExecuteReaderAsync(cancellationToken);
                while (await reader.ReadAsync(cancellationToken))
                {
                    leadTeamIds.Add(reader.GetGuid(0));
                }
            }

            foreach (var teamId in leadTeamIds)
            {
                await using var countLeads = new NpgsqlCommand(
                    "SELECT count(*) FROM memberships WHERE team_id = @teamId AND role = 'lead'",
                    connection, transaction);
                countLeads.Parameters.AddWithValue("teamId", teamId);
                var leadCount = Convert.ToInt64(await countLeads.ExecuteScalarAsync(cancellationToken));
                if (leadCount <= 1)
                {
                    return ApiProblems.Create(
                        StatusCodes.Status409Conflict,
                        "LAST_LEAD_REQUIRED",
                        "El usuario es el único lead de un equipo",
                        "Asigne otro lead antes de desactivar esta cuenta.");
                }
            }
        }

        await using (var update = new NpgsqlCommand(
            "UPDATE users SET is_active = @isActive, updated_at = now() WHERE id = @id",
            connection, transaction))
        {
            update.Parameters.AddWithValue("isActive", desiredActive);
            update.Parameters.AddWithValue("id", targetId);
            await update.ExecuteNonQueryAsync(cancellationToken);
        }

        if (!desiredActive)
        {
            await using var revoke = new NpgsqlCommand(
                "UPDATE sessions SET revoked_at = now() WHERE user_id = @userId AND revoked_at IS NULL",
                connection, transaction);
            revoke.Parameters.AddWithValue("userId", targetId);
            await revoke.ExecuteNonQueryAsync(cancellationToken);
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(currentUser.UserId),
            teamId: null,
            AuditEntities.User,
            targetId.ToString(),
            AuditAction.Update,
            before: new { isActive = existing.IsActive },
            after: new { isActive = desiredActive },
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.Json(existing with { IsActive = desiredActive });
    }

    private static async Task<IResult> ResetPasswordAsync(
        string userId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        Argon2idPasswordHasher passwordHasher,
        CancellationToken cancellationToken)
    {
        var admin = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (admin is null)
        {
            return ApiProblems.AuthRequired();
        }

        if (!AdminHelpers.TryParseGuid(userId, out var targetId))
        {
            return ApiProblems.NotFound("Usuario no encontrado.");
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<PasswordResetDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        if (string.IsNullOrEmpty(dto!.NewPassword))
        {
            return ApiProblems.Validation([new ProblemError("newPassword", "La nueva contraseña es obligatoria.")]);
        }

        if (dto.NewPassword.Length < MinPasswordLength)
        {
            return ApiProblems.Validation([
                new ProblemError("newPassword", $"La nueva contraseña debe tener al menos {MinPasswordLength} caracteres."),
            ]);
        }

        var passwordHash = passwordHasher.Hash(dto.NewPassword);

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        await using (var exists = new NpgsqlCommand(
            "SELECT 1 FROM users WHERE id = @id FOR UPDATE", connection, transaction))
        {
            exists.Parameters.AddWithValue("id", targetId);
            if (await exists.ExecuteScalarAsync(cancellationToken) is null)
            {
                return ApiProblems.NotFound("Usuario no encontrado.");
            }
        }

        await using (var update = new NpgsqlCommand(
            "UPDATE users SET password_hash = @passwordHash, updated_at = now() WHERE id = @id",
            connection, transaction))
        {
            update.Parameters.AddWithValue("passwordHash", passwordHash);
            update.Parameters.AddWithValue("id", targetId);
            await update.ExecuteNonQueryAsync(cancellationToken);
        }

        await using (var revoke = new NpgsqlCommand(
            "UPDATE sessions SET revoked_at = now() WHERE user_id = @userId AND revoked_at IS NULL",
            connection, transaction))
        {
            revoke.Parameters.AddWithValue("userId", targetId);
            await revoke.ExecuteNonQueryAsync(cancellationToken);
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(admin.UserId),
            teamId: null,
            AuditEntities.User,
            targetId.ToString(),
            AuditAction.Update,
            before: new Dictionary<string, object?>(),
            after: new { passwordChanged = true },
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.NoContent();
    }
}
