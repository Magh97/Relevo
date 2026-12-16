using Npgsql;
using NpgsqlTypes;
using Tablero.Api.Admin;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
using Tablero.Api.Errors;

namespace Tablero.Api.Categories;

internal static class CategoryRequestEndpoints
{
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/teams/{teamId}/category-requests", ListRequestsAsync);
        app.MapPost("/api/teams/{teamId}/category-requests", CreateRequestAsync);
        app.MapPost("/api/teams/{teamId}/category-requests/{requestId}/approve", ApproveRequestAsync);
        app.MapPost("/api/teams/{teamId}/category-requests/{requestId}/reject", RejectRequestAsync);
    }

    private static async Task<IResult> ListRequestsAsync(
        string teamId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var (member, authError) = await TeamAccess.RequireMemberAsync(httpContext, teamId, connection, cancellationToken);
        if (authError is not null)
        {
            return authError;
        }

        var requests = new List<CategoryRequestResponse>();
        await using var select = new NpgsqlCommand(
            $"""
            SELECT {CategoryHelpers.RequestColumns}
            FROM category_requests
            WHERE team_id = @teamId
              AND (@requestedBy IS NULL OR requested_by = @requestedBy)
            ORDER BY created_at DESC, id DESC
            """, connection);
        select.Parameters.AddWithValue("teamId", member!.TeamId);
        select.Parameters.Add(new NpgsqlParameter("requestedBy", NpgsqlDbType.Uuid)
        {
            Value = member.Role == "lead" ? DBNull.Value : member.User.UserId,
        });

        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            requests.Add(CategoryHelpers.ReadRequest(reader));
        }

        return Results.Json(requests);
    }

    private static async Task<IResult> CreateRequestAsync(
        string teamId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var (member, authError) = await TeamAccess.RequireMemberAsync(httpContext, teamId, connection, cancellationToken);
        if (authError is not null)
        {
            return authError;
        }

        if (member!.Role != "member")
        {
            return ApiProblems.Forbidden("Solo un member del equipo puede crear solicitudes de categoría.");
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<CategoryRequestCreateDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        var (name, nameError) = CategoryHelpers.ValidateName(dto!.Name);
        if (nameError is not null)
        {
            return nameError;
        }

        string? reason = null;
        if (dto.Reason is not null)
        {
            var trimmedReason = dto.Reason.Trim();
            if (trimmedReason.Length > CategoryHelpers.MaxReasonLength)
            {
                return ApiProblems.Validation([
                    new ProblemError("reason", $"El motivo no puede superar {CategoryHelpers.MaxReasonLength} caracteres."),
                ]);
            }

            reason = trimmedReason.Length == 0 ? null : trimmedReason;
        }

        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        await using (var lockTeam = new NpgsqlCommand(
            "SELECT 1 FROM teams WHERE id = @teamId FOR UPDATE", connection, transaction))
        {
            lockTeam.Parameters.AddWithValue("teamId", member.TeamId);
            if (await lockTeam.ExecuteScalarAsync(cancellationToken) is null)
            {
                return ApiProblems.NotFound("Equipo no encontrado.");
            }
        }

        if (await CategoryHelpers.ExistsAvailableAsync(connection, transaction, member.TeamId, name!, cancellationToken))
        {
            return CategoryHelpers.NameDuplicate();
        }

        CategoryRequestResponse created;
        await using (var insert = new NpgsqlCommand(
            $"""
            INSERT INTO category_requests (team_id, requested_by, name, reason, status)
            VALUES (@teamId, @requestedBy, @name, @reason, 'pending')
            RETURNING {CategoryHelpers.RequestColumns}
            """, connection, transaction))
        {
            insert.Parameters.AddWithValue("teamId", member.TeamId);
            insert.Parameters.AddWithValue("requestedBy", member.User.UserId);
            insert.Parameters.AddWithValue("name", name!);
            insert.Parameters.Add(new NpgsqlParameter("reason", NpgsqlDbType.Text)
            {
                Value = reason is null ? DBNull.Value : reason,
            });
            await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
            await reader.ReadAsync(cancellationToken);
            created = CategoryHelpers.ReadRequest(reader);
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(member.User.UserId),
            teamId: member.TeamId,
            AuditEntities.CategoryRequest,
            created.Id.ToString(),
            AuditAction.Create,
            before: null,
            after: new { teamId = created.TeamId, name = created.Name, status = created.Status },
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.Json(created, statusCode: StatusCodes.Status201Created);
    }

    private static async Task<IResult> ApproveRequestAsync(
        string teamId,
        string requestId,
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

        if (!Guid.TryParse(requestId, out var requestGuid))
        {
            return ApiProblems.NotFound("Solicitud no encontrada.");
        }

        try
        {
            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            await using (var lockTeam = new NpgsqlCommand(
                "SELECT 1 FROM teams WHERE id = @teamId FOR UPDATE", connection, transaction))
            {
                lockTeam.Parameters.AddWithValue("teamId", lead!.TeamId);
                if (await lockTeam.ExecuteScalarAsync(cancellationToken) is null)
                {
                    return ApiProblems.NotFound("Equipo no encontrado.");
                }
            }

            CategoryRequestResponse request;
            await using (var select = new NpgsqlCommand(
                $"""
                SELECT {CategoryHelpers.RequestColumns}
                FROM category_requests
                WHERE id = @id AND team_id = @teamId
                FOR UPDATE
                """, connection, transaction))
            {
                select.Parameters.AddWithValue("id", requestGuid);
                select.Parameters.AddWithValue("teamId", lead!.TeamId);
                await using var reader = await select.ExecuteReaderAsync(cancellationToken);
                if (!await reader.ReadAsync(cancellationToken))
                {
                    return ApiProblems.NotFound("Solicitud no encontrada.");
                }

                request = CategoryHelpers.ReadRequest(reader);
            }

            if (request.Status != "pending")
            {
                return CategoryHelpers.RequestNotPending();
            }

            if (await CategoryHelpers.ExistsTeamOrAvailableGlobalAsync(
                connection, transaction, lead!.TeamId, request.Name, excludeId: null, cancellationToken))
            {
                return CategoryHelpers.NameDuplicate();
            }

            CategoryResponse newCategory;
            await using (var insert = new NpgsqlCommand(
                $"""
                INSERT INTO categories (team_id, name, is_active, created_by)
                VALUES (@teamId, @name, true, @createdBy)
                RETURNING {CategoryHelpers.CategoryColumns}
                """, connection, transaction))
            {
                insert.Parameters.AddWithValue("teamId", lead.TeamId);
                insert.Parameters.AddWithValue("name", request.Name);
                insert.Parameters.AddWithValue("createdBy", lead.User.UserId);
                await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                newCategory = CategoryHelpers.ReadCategory(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(lead.User.UserId),
                teamId: lead.TeamId,
                AuditEntities.Category,
                newCategory.Id.ToString(),
                AuditAction.Create,
                before: null,
                after: CategoryHelpers.CategoryAuditPayload(newCategory),
                cancellationToken);

            CategoryRequestResponse updated;
            await using (var update = new NpgsqlCommand(
                $"""
                UPDATE category_requests
                SET status = 'approved',
                    resolved_by = @resolvedBy,
                    resolved_at = now(),
                    category_id = @categoryId
                WHERE id = @id
                RETURNING {CategoryHelpers.RequestColumns}
                """, connection, transaction))
            {
                update.Parameters.AddWithValue("resolvedBy", lead.User.UserId);
                update.Parameters.AddWithValue("categoryId", newCategory.Id);
                update.Parameters.AddWithValue("id", request.Id);
                await using var reader = await update.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                updated = CategoryHelpers.ReadRequest(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(lead.User.UserId),
                teamId: lead.TeamId,
                AuditEntities.CategoryRequest,
                updated.Id.ToString(),
                AuditAction.Update,
                before: new { status = "pending" },
                after: new { status = updated.Status, categoryId = updated.CategoryId, resolvedBy = updated.ResolvedBy },
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(updated);
        }
        catch (PostgresException ex) when (AdminHelpers.IsUniqueViolation(ex, CategoryHelpers.TeamUniqueIndex))
        {
            return CategoryHelpers.NameDuplicate();
        }
    }

    private static async Task<IResult> RejectRequestAsync(
        string teamId,
        string requestId,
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

        if (!Guid.TryParse(requestId, out var requestGuid))
        {
            return ApiProblems.NotFound("Solicitud no encontrada.");
        }

        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        CategoryRequestResponse request;
        await using (var select = new NpgsqlCommand(
            $"""
            SELECT {CategoryHelpers.RequestColumns}
            FROM category_requests
            WHERE id = @id AND team_id = @teamId
            FOR UPDATE
            """, connection, transaction))
        {
            select.Parameters.AddWithValue("id", requestGuid);
            select.Parameters.AddWithValue("teamId", lead!.TeamId);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            if (!await reader.ReadAsync(cancellationToken))
            {
                return ApiProblems.NotFound("Solicitud no encontrada.");
            }

            request = CategoryHelpers.ReadRequest(reader);
        }

        if (request.Status != "pending")
        {
            return CategoryHelpers.RequestNotPending();
        }

        CategoryRequestResponse rejected;
        await using (var update = new NpgsqlCommand(
            $"""
            UPDATE category_requests
            SET status = 'rejected',
                resolved_by = @resolvedBy,
                resolved_at = now(),
                category_id = NULL
            WHERE id = @id
            RETURNING {CategoryHelpers.RequestColumns}
            """, connection, transaction))
        {
            update.Parameters.AddWithValue("resolvedBy", lead!.User.UserId);
            update.Parameters.AddWithValue("id", request.Id);
            await using var reader = await update.ExecuteReaderAsync(cancellationToken);
            await reader.ReadAsync(cancellationToken);
            rejected = CategoryHelpers.ReadRequest(reader);
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(lead.User.UserId),
            teamId: lead.TeamId,
            AuditEntities.CategoryRequest,
            rejected.Id.ToString(),
            AuditAction.Update,
            before: new { status = "pending" },
            after: new { status = rejected.Status, categoryId = rejected.CategoryId, resolvedBy = rejected.ResolvedBy },
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.Json(rejected);
    }
}
