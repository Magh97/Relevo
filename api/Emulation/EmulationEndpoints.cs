using Npgsql;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
using Tablero.Api.Errors;

namespace Tablero.Api.Emulation;

internal static class EmulationEndpoints
{
    private const string OpenUniqueIndex = "ux_emulations_open_per_admin";

    public static void Map(RouteGroupBuilder admin)
    {
        admin.MapPost("/emulations", StartEmulationAsync);
        admin.MapDelete("/emulations/{emulationId}", StopEmulationAsync);
    }

    private static async Task<IResult> StartEmulationAsync(
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var actor = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (actor is null)
        {
            return ApiProblems.AuthRequired();
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<EmulationStartDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        if (string.IsNullOrWhiteSpace(dto!.TargetUserId))
        {
            return ApiProblems.Validation([new ProblemError("targetUserId", "El targetUserId es obligatorio.")]);
        }

        if (!Guid.TryParse(dto.TargetUserId, out var targetId))
        {
            return ApiProblems.Validation([new ProblemError("targetUserId", "El targetUserId debe ser un UUID válido.")]);
        }

        try
        {
            await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            Guid targetUserId;
            string targetEmail;
            bool targetIsAdmin;
            bool targetIsActive;
            await using (var selectTarget = new NpgsqlCommand(
                "SELECT id, email, is_admin, is_active FROM users WHERE id = @id", connection, transaction))
            {
                selectTarget.Parameters.AddWithValue("id", targetId);
                await using var reader = await selectTarget.ExecuteReaderAsync(cancellationToken);
                if (!await reader.ReadAsync(cancellationToken))
                {
                    return ApiProblems.NotFound("Usuario objetivo no encontrado.");
                }

                targetUserId = reader.GetGuid(0);
                targetEmail = reader.GetString(1);
                targetIsAdmin = reader.GetBoolean(2);
                targetIsActive = reader.GetBoolean(3);
            }

            if (targetIsAdmin || !targetIsActive)
            {
                return TargetNotEligible();
            }

            await using (var hasMembership = new NpgsqlCommand(
                "SELECT 1 FROM memberships WHERE user_id = @userId LIMIT 1", connection, transaction))
            {
                hasMembership.Parameters.AddWithValue("userId", targetUserId);
                if (await hasMembership.ExecuteScalarAsync(cancellationToken) is null)
                {
                    return TargetNotEligible();
                }
            }

            Guid emulationId;
            DateTime startedAt;
            await using (var insert = new NpgsqlCommand(
                """
                INSERT INTO emulation_sessions (admin_user_id, target_user_id)
                VALUES (@adminId, @targetId)
                RETURNING id, started_at
                """, connection, transaction))
            {
                insert.Parameters.AddWithValue("adminId", actor.UserId);
                insert.Parameters.AddWithValue("targetId", targetUserId);
                await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                emulationId = reader.GetGuid(0);
                startedAt = reader.GetFieldValue<DateTimeOffset>(1).UtcDateTime;
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(actor.UserId),
                teamId: null,
                AuditEntities.EmulationSession,
                emulationId.ToString(),
                AuditAction.Create,
                before: null,
                after: new { targetUserId, startedAt },
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);

            var session = new EmulationSessionResponse(
                emulationId,
                actor.UserId,
                targetUserId,
                targetEmail,
                startedAt,
                null);
            return Results.Json(session, statusCode: StatusCodes.Status201Created);
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation
            && ex.ConstraintName == OpenUniqueIndex)
        {
            return ApiProblems.Create(
                StatusCodes.Status409Conflict,
                "EMULATION_ALREADY_OPEN",
                "Ya existe una emulación abierta",
                "El administrador ya tiene una emulación abierta.");
        }
    }

    private static async Task<IResult> StopEmulationAsync(
        string emulationId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var actor = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (actor is null)
        {
            return ApiProblems.AuthRequired();
        }

        if (!Guid.TryParse(emulationId, out var id))
        {
            return ApiProblems.NotFound("Emulación no encontrada.");
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        DateTime endedAt;
        await using (var close = new NpgsqlCommand(
            """
            UPDATE emulation_sessions
            SET ended_at = now()
            WHERE id = @id AND admin_user_id = @adminId AND ended_at IS NULL
            RETURNING ended_at
            """, connection, transaction))
        {
            close.Parameters.AddWithValue("id", id);
            close.Parameters.AddWithValue("adminId", actor.UserId);
            await using var reader = await close.ExecuteReaderAsync(cancellationToken);
            if (!await reader.ReadAsync(cancellationToken))
            {
                return ApiProblems.NotFound("Emulación no encontrada.");
            }

            endedAt = reader.GetFieldValue<DateTimeOffset>(0).UtcDateTime;
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(actor.UserId),
            teamId: null,
            AuditEntities.EmulationSession,
            id.ToString(),
            AuditAction.Update,
            before: new { endedAt = (DateTime?)null },
            after: new { endedAt },
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.NoContent();
    }

    private static IResult TargetNotEligible() =>
        ApiProblems.Create(
            StatusCodes.Status422UnprocessableEntity,
            "TARGET_NOT_ELIGIBLE",
            "Objetivo no elegible",
            "El usuario objetivo debe estar activo, no ser admin y tener al menos una membresía.");
}
