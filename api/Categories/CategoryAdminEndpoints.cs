using Npgsql;
using Tablero.Api.Admin;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
using Tablero.Api.Errors;

namespace Tablero.Api.Categories;

internal static class CategoryAdminEndpoints
{
    public static void Map(RouteGroupBuilder admin)
    {
        admin.MapGet("/categories", ListGlobalCategoriesAsync);
        admin.MapPost("/categories", CreateGlobalCategoryAsync);
        admin.MapPatch("/categories/{categoryId}", UpdateGlobalCategoryAsync);
    }

    private static async Task<IResult> ListGlobalCategoriesAsync(
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var categories = new List<CategoryResponse>();
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var select = new NpgsqlCommand(
            $"SELECT {CategoryHelpers.CategoryColumns} FROM categories WHERE team_id IS NULL ORDER BY lower(name), id",
            connection);
        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            categories.Add(CategoryHelpers.ReadCategory(reader));
        }

        return Results.Json(categories);
    }

    private static async Task<IResult> CreateGlobalCategoryAsync(
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var actor = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (actor is null)
        {
            return ApiProblems.AuthRequired();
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
            await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            CategoryResponse created;
            await using (var insert = new NpgsqlCommand(
                $"""
                INSERT INTO categories (team_id, name, is_active, created_by)
                VALUES (NULL, @name, true, @createdBy)
                RETURNING {CategoryHelpers.CategoryColumns}
                """, connection, transaction))
            {
                insert.Parameters.AddWithValue("name", name!);
                insert.Parameters.AddWithValue("createdBy", actor.UserId);
                await using var reader = await insert.ExecuteReaderAsync(cancellationToken);
                await reader.ReadAsync(cancellationToken);
                created = CategoryHelpers.ReadCategory(reader);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.User(actor.UserId),
                teamId: null,
                AuditEntities.Category,
                created.Id.ToString(),
                AuditAction.Create,
                before: null,
                after: CategoryHelpers.CategoryAuditPayload(created),
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(created, statusCode: StatusCodes.Status201Created);
        }
        catch (PostgresException ex) when (AdminHelpers.IsUniqueViolation(ex, CategoryHelpers.GlobalUniqueIndex))
        {
            return CategoryHelpers.NameDuplicate();
        }
    }

    private static async Task<IResult> UpdateGlobalCategoryAsync(
        string categoryId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var actor = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (actor is null)
        {
            return ApiProblems.AuthRequired();
        }

        if (!AdminHelpers.TryParseGuid(categoryId, out var id))
        {
            return ApiProblems.NotFound("Categoría global no encontrada.");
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
            await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            CategoryResponse current;
            await using (var select = new NpgsqlCommand(
                $"SELECT {CategoryHelpers.CategoryColumns} FROM categories WHERE id = @id AND team_id IS NULL FOR UPDATE",
                connection, transaction))
            {
                select.Parameters.AddWithValue("id", id);
                await using var reader = await select.ExecuteReaderAsync(cancellationToken);
                if (!await reader.ReadAsync(cancellationToken))
                {
                    return ApiProblems.NotFound("Categoría global no encontrada.");
                }

                current = CategoryHelpers.ReadCategory(reader);
            }

            var finalName = newName ?? current.Name;
            var finalActive = dto.IsActive ?? current.IsActive;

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
                AuditActor.User(actor.UserId),
                teamId: null,
                AuditEntities.Category,
                id.ToString(),
                AuditAction.Update,
                before: CategoryHelpers.CategoryAuditPayload(current),
                after: CategoryHelpers.CategoryAuditPayload(updated),
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return Results.Json(updated);
        }
        catch (PostgresException ex) when (AdminHelpers.IsUniqueViolation(ex, CategoryHelpers.GlobalUniqueIndex))
        {
            return CategoryHelpers.NameDuplicate();
        }
    }
}
