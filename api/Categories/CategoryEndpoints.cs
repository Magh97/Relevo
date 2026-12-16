using Npgsql;
using Tablero.Api.Admin;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
using Tablero.Api.Errors;

namespace Tablero.Api.Categories;

internal static class CategoryEndpoints
{
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/teams/{teamId}/categories", ListTeamCategoriesAsync);
        app.MapPost("/api/teams/{teamId}/categories", CreateTeamCategoryAsync);
        app.MapPatch("/api/teams/{teamId}/categories/{categoryId}", UpdateTeamCategoryAsync);
        app.MapPut("/api/teams/{teamId}/global-categories/{categoryId}", ActivateGlobalCategoryAsync);
        app.MapDelete("/api/teams/{teamId}/global-categories/{categoryId}", DeactivateGlobalCategoryAsync);
    }

    private static async Task<IResult> ListTeamCategoriesAsync(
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

        var options = new List<CategoryOptionResponse>();
        await using var select = new NpgsqlCommand(
            """
            SELECT c.id, c.team_id, c.name, c.is_active,
                   (a.team_id IS NOT NULL) AS activated
            FROM categories c
            LEFT JOIN team_category_activations a
              ON a.category_id = c.id AND a.team_id = @teamId
            WHERE c.team_id IS NULL OR c.team_id = @teamId
            ORDER BY lower(c.name), c.id
            """, connection);
        select.Parameters.AddWithValue("teamId", member!.TeamId);

        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            var option = CategoryHelpers.ReadOption(reader);
            if (member.Role == "lead" || option.Available)
            {
                options.Add(option);
            }
        }

        return Results.Json(options);
    }

    private static async Task<IResult> CreateTeamCategoryAsync(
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

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<CategoryInputDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        var (name, nameError) = CategoryHelpers.ValidateName(dto!.Name);
        if (nameError is not null)
        {
            return nameError;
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

            if (await CategoryHelpers.ExistsTeamOrAvailableGlobalAsync(
                connection, transaction, lead!.TeamId, name!, excludeId: null, cancellationToken))
            {
                return CategoryHelpers.NameDuplicate();
            }

            CategoryResponse created;
            await using (var insert = new NpgsqlCommand(
                $"""
                INSERT INTO categories (team_id, name, is_active, created_by)
                VALUES (@teamId, @name, true, @createdBy)
                RETURNING {CategoryHelpers.CategoryColumns}
                """, connection, transaction))
            {
                insert.Parameters.AddWithValue("teamId", lead.TeamId);
                insert.Parameters.AddWithValue("name", name!);
                insert.Parameters.AddWithValue("createdBy", lead.User.UserId);
                await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                created = CategoryHelpers.ReadCategory(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(lead.User.UserId),
                teamId: lead.TeamId,
                AuditEntities.Category,
                created.Id.ToString(),
                AuditAction.Create,
                before: null,
                after: CategoryHelpers.CategoryAuditPayload(created),
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(created, statusCode: StatusCodes.Status201Created);
        }
        catch (PostgresException ex) when (AdminHelpers.IsUniqueViolation(ex, CategoryHelpers.TeamUniqueIndex))
        {
            return CategoryHelpers.NameDuplicate();
        }
    }

    private static async Task<IResult> UpdateTeamCategoryAsync(
        string teamId,
        string categoryId,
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

        if (!Guid.TryParse(categoryId, out var id))
        {
            return ApiProblems.NotFound("Categoría del equipo no encontrada.");
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<CategoryUpdateDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        if (dto!.Name is null && dto.IsActive is null)
        {
            return ApiProblems.Validation([], "Debe indicar al menos name o isActive.");
        }

        string? newName = null;
        if (dto.Name is not null)
        {
            var (name, nameError) = CategoryHelpers.ValidateName(dto.Name);
            if (nameError is not null)
            {
                return nameError;
            }

            newName = name;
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

            CategoryResponse current;
            await using (var select = new NpgsqlCommand(
                $"""
                SELECT {CategoryHelpers.CategoryColumns}
                FROM categories
                WHERE id = @id AND team_id = @teamId
                FOR UPDATE
                """, connection, transaction))
            {
                select.Parameters.AddWithValue("id", id);
                select.Parameters.AddWithValue("teamId", lead!.TeamId);
                await using var reader = await select.ExecuteReaderAsync(cancellationToken);
                if (!await reader.ReadAsync(cancellationToken))
                {
                    return ApiProblems.NotFound("Categoría del equipo no encontrada.");
                }

                current = CategoryHelpers.ReadCategory(reader);
            }

            var finalName = newName ?? current.Name;
            var finalActive = dto.IsActive ?? current.IsActive;

            if (await CategoryHelpers.ExistsTeamOrAvailableGlobalAsync(
                connection, transaction, lead!.TeamId, finalName, excludeId: id, cancellationToken))
            {
                return CategoryHelpers.NameDuplicate();
            }

            CategoryResponse updated;
            await using (var update = new NpgsqlCommand(
                $"""
                UPDATE categories
                SET name = @name, is_active = @isActive, updated_at = now()
                WHERE id = @id
                RETURNING {CategoryHelpers.CategoryColumns}
                """, connection, transaction))
            {
                update.Parameters.AddWithValue("name", finalName);
                update.Parameters.AddWithValue("isActive", finalActive);
                update.Parameters.AddWithValue("id", id);
                await using var reader = await update.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                updated = CategoryHelpers.ReadCategory(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(lead.User.UserId),
                teamId: lead.TeamId,
                AuditEntities.Category,
                id.ToString(),
                AuditAction.Update,
                before: CategoryHelpers.CategoryAuditPayload(current),
                after: CategoryHelpers.CategoryAuditPayload(updated),
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(updated);
        }
        catch (PostgresException ex) when (AdminHelpers.IsUniqueViolation(ex, CategoryHelpers.TeamUniqueIndex))
        {
            return CategoryHelpers.NameDuplicate();
        }
    }

    private static async Task<IResult> ActivateGlobalCategoryAsync(
        string teamId,
        string categoryId,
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

        if (!Guid.TryParse(categoryId, out var id))
        {
            return ApiProblems.NotFound("Categoría global no encontrada.");
        }

        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        CategoryResponse category;
        await using (var select = new NpgsqlCommand(
            $"""
            SELECT {CategoryHelpers.CategoryColumns}
            FROM categories
            WHERE id = @id AND team_id IS NULL
            FOR UPDATE
            """, connection, transaction))
        {
            select.Parameters.AddWithValue("id", id);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            if (!await reader.ReadAsync(cancellationToken))
            {
                return ApiProblems.NotFound("Categoría global no encontrada.");
            }

            category = CategoryHelpers.ReadCategory(reader);
        }

        var alreadyActivated = false;
        await using (var check = new NpgsqlCommand(
            "SELECT 1 FROM team_category_activations WHERE team_id = @teamId AND category_id = @categoryId",
            connection, transaction))
        {
            check.Parameters.AddWithValue("teamId", lead!.TeamId);
            check.Parameters.AddWithValue("categoryId", id);
            alreadyActivated = await check.ExecuteScalarAsync(cancellationToken) is not null;
        }

        if (!alreadyActivated)
        {
            await using (var insert = new NpgsqlCommand(
                """
                INSERT INTO team_category_activations (team_id, category_id, activated_by)
                VALUES (@teamId, @categoryId, @activatedBy)
                ON CONFLICT DO NOTHING
                """, connection, transaction))
            {
                insert.Parameters.AddWithValue("teamId", lead!.TeamId);
                insert.Parameters.AddWithValue("categoryId", id);
                insert.Parameters.AddWithValue("activatedBy", lead.User.UserId);
                await insert.ExecuteNonQueryAsync(cancellationToken);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(lead.User.UserId),
                teamId: lead.TeamId,
                AuditEntities.TeamCategoryActivation,
                CategoryHelpers.ActivationEntityId(lead.TeamId, id),
                AuditAction.Create,
                before: null,
                after: new { teamId = lead.TeamId, categoryId = id },
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
        }

        return Results.Json(new CategoryOptionResponse(
            category.Id,
            category.Scope,
            category.TeamId,
            category.Name,
            category.IsActive,
            Activated: true,
            Available: category.IsActive));
    }

    private static async Task<IResult> DeactivateGlobalCategoryAsync(
        string teamId,
        string categoryId,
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

        if (!Guid.TryParse(categoryId, out var id))
        {
            return ApiProblems.NotFound("Activación no encontrada.");
        }

        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        Guid deletedCategoryId;
        await using (var delete = new NpgsqlCommand(
            """
            DELETE FROM team_category_activations
            WHERE team_id = @teamId AND category_id = @categoryId
            RETURNING category_id
            """, connection, transaction))
        {
            delete.Parameters.AddWithValue("teamId", lead!.TeamId);
            delete.Parameters.AddWithValue("categoryId", id);
            var result = await delete.ExecuteScalarAsync(cancellationToken);
            if (result is null)
            {
                return ApiProblems.NotFound("Activación no encontrada.");
            }

            deletedCategoryId = (Guid)result;
        }

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(lead.User.UserId),
            teamId: lead.TeamId,
            AuditEntities.TeamCategoryActivation,
            CategoryHelpers.ActivationEntityId(lead.TeamId, deletedCategoryId),
            AuditAction.Delete,
            before: new { teamId = lead.TeamId, categoryId = deletedCategoryId },
            after: null,
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.NoContent();
    }
}
