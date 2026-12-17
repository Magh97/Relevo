using System.Text.Json;
using Npgsql;
using NpgsqlTypes;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
using Tablero.Api.Emulation;
using Tablero.Api.Errors;
using Tablero.Api.Sprints;

namespace Tablero.Api.Cards;

internal static class CardEndpoints
{
    private const int MaxTitleLength = CardRules.MaxTitleLength;

    public static void Map(WebApplication app)
    {
        app.MapGet("/api/teams/{teamId}/board", GetBoardAsync);
        app.MapPost("/api/teams/{teamId}/cards", CreateCardAsync);
        app.MapGet("/api/cards/{cardId}", GetCardAsync);
        app.MapPatch("/api/cards/{cardId}", UpdateCardAsync);
        app.MapPost("/api/cards/{cardId}/move", MoveCardAsync);
    }

    private static async Task<IResult> GetBoardAsync(
        string teamId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var currentUser = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (currentUser is null)
        {
            return ApiProblems.AuthRequired();
        }

        EmulationSessionResponse? emulation = null;
        var effectiveUser = currentUser;
        if (currentUser.IsAdmin)
        {
            emulation = EmulationContext.GetOpen(httpContext);
            if (emulation is null)
            {
                return ApiProblems.Forbidden("El admin no accede al tablero sin emulación.");
            }

            effectiveUser = new AuthUser(Guid.Empty, emulation.TargetUserId, emulation.TargetEmail, false);
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var (member, authError) = await TeamAccess.RequireMemberForUserAsync(effectiveUser, teamId, connection, cancellationToken);
        if (authError is not null)
        {
            return authError;
        }

        var (zone, zoneError) = RequestTimeZone.Resolve(httpContext, member!.TimeZone);
        if (zoneError is not null)
        {
            return zoneError;
        }

        var activeRow = await SelectSprintAsync(connection, member.TeamId, "active", cancellationToken);
        var nextRow = member.Role == "lead"
            ? await SelectSprintAsync(connection, member.TeamId, "scheduled", cancellationToken)
            : null;

        var cards = new List<CardResponse>();
        if (activeRow is not null)
        {
            await using var select = new NpgsqlCommand(
                $"""
                SELECT {CardQueries.ResponseColumns}
                FROM cards c
                LEFT JOIN users u ON u.id = c.assignee_id
                LEFT JOIN categories cat ON cat.id = c.category_id
                WHERE c.sprint_id = @sprintId
                  AND (@assigneeId IS NULL OR c.assignee_id = @assigneeId)
                ORDER BY CASE c.column_key
                           WHEN 'todo' THEN 0
                           WHEN 'in_progress' THEN 1
                           WHEN 'blocked' THEN 2
                           WHEN 'completed' THEN 3
                           ELSE 4
                         END,
                         c.position ASC,
                         c.id
                """, connection);
            select.Parameters.AddWithValue("sprintId", activeRow.Id);
            select.Parameters.Add(new NpgsqlParameter("assigneeId", NpgsqlDbType.Uuid)
            {
                Value = member.Role == "lead" ? DBNull.Value : member.User.UserId,
            });

            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                cards.Add(CardQueries.ToResponse(CardQueries.ReadData(reader), zone!));
            }
        }

        return Results.Json(new BoardResponse(
            member.TeamId,
            member.Role,
            activeRow is null ? null : SprintQueries.ToResponse(activeRow, zone!),
            nextRow is null ? null : SprintQueries.ToResponse(nextRow, zone!),
            cards,
            emulation));
    }

    private static async Task<SprintRow?> SelectSprintAsync(
        NpgsqlConnection connection,
        Guid teamId,
        string state,
        CancellationToken cancellationToken)
    {
        await using var select = new NpgsqlCommand(
            $"""
            SELECT {SprintQueries.Columns}
            FROM sprints
            WHERE team_id = @teamId AND state = @state
            LIMIT 1
            """, connection);
        select.Parameters.AddWithValue("teamId", teamId);
        select.Parameters.AddWithValue("state", state);
        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        return await reader.ReadAsync(cancellationToken) ? SprintQueries.ReadRow(reader) : null;
    }

    private static async Task<IResult> CreateCardAsync(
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

        var (zone, zoneError) = RequestTimeZone.Resolve(httpContext, member!.TimeZone);
        if (zoneError is not null)
        {
            return zoneError;
        }

        var (dto, bodyError) = await ApiJson.ReadBodyAsync<CardCreateDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        var errors = new List<ProblemError>();
        var title = dto!.Title?.Trim();
        if (string.IsNullOrEmpty(title) || title.Length > MaxTitleLength)
        {
            errors.Add(new ProblemError("title", $"El título es obligatorio y no puede superar {MaxTitleLength} caracteres."));
        }

        var descriptionError = CardRules.DescriptionError(dto.Description);
        if (descriptionError is not null)
        {
            errors.Add(new ProblemError("description", descriptionError));
        }

        Guid? requestedCategoryId = null;
        if (dto.CategoryId is not null)
        {
            if (Guid.TryParse(dto.CategoryId, out var parsedCategory))
            {
                requestedCategoryId = parsedCategory;
            }
            else
            {
                errors.Add(new ProblemError("categoryId", "categoryId debe ser un UUID válido."));
            }
        }

        Guid? requestedAssigneeId = null;
        if (dto.AssigneeId is not null)
        {
            if (Guid.TryParse(dto.AssigneeId, out var parsedAssignee))
            {
                requestedAssigneeId = parsedAssignee;
            }
            else
            {
                errors.Add(new ProblemError("assigneeId", "assigneeId debe ser un UUID válido."));
            }
        }

        if (errors.Count > 0)
        {
            return ApiProblems.Validation(errors);
        }

        Guid? finalAssigneeId;
        if (member.Role == "lead")
        {
            finalAssigneeId = requestedAssigneeId;
        }
        else
        {
            if (requestedAssigneeId is not null && requestedAssigneeId.Value != member.User.UserId)
            {
                return ApiProblems.Forbidden("Un member solo puede crear tarjetas asignadas a sí mismo.");
            }

            finalAssigneeId = member.User.UserId;
        }

        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        Guid sprintId;
        await using (var selectSprint = new NpgsqlCommand(
            "SELECT id FROM sprints WHERE team_id = @teamId AND state = 'active' FOR UPDATE",
            connection, transaction))
        {
            selectSprint.Parameters.AddWithValue("teamId", member.TeamId);
            var active = await selectSprint.ExecuteScalarAsync(cancellationToken);
            if (active is null)
            {
                return ApiProblems.Create(
                    StatusCodes.Status409Conflict,
                    "NO_ACTIVE_SPRINT",
                    "No hay sprint activo",
                    "El equipo no tiene un sprint activo.");
            }

            sprintId = (Guid)active;
        }

        if (requestedCategoryId is not null
            && !await CardQueries.IsCategoryAvailableAsync(
                connection, transaction, member.TeamId, requestedCategoryId.Value, cancellationToken))
        {
            return ApiProblems.Create(
                StatusCodes.Status422UnprocessableEntity,
                "CATEGORY_NOT_AVAILABLE",
                "Categoría no disponible",
                "La categoría indicada no está disponible para este equipo.");
        }

        if (finalAssigneeId is not null
            && member.Role == "lead"
            && !await CardQueries.IsEligibleAssigneeAsync(
                connection, transaction, member.TeamId, finalAssigneeId.Value, cancellationToken))
        {
            return ApiProblems.Validation([
                new ProblemError("assigneeId", "El responsable debe ser un usuario activo miembro del equipo."),
            ]);
        }

        int position;
        await using (var maxPosition = new NpgsqlCommand(
            "SELECT COALESCE(MAX(position), 0) + 1000 FROM cards WHERE sprint_id = @sprintId AND column_key = 'todo'",
            connection, transaction))
        {
            maxPosition.Parameters.AddWithValue("sprintId", sprintId);
            position = Convert.ToInt32(await maxPosition.ExecuteScalarAsync(cancellationToken));
        }

        Guid newCardId;
        await using (var insert = new NpgsqlCommand(
            """
            INSERT INTO cards (sprint_id, title, description, assignee_id, column_key, position, category_id, created_by)
            VALUES (@sprintId, @title, @description, @assigneeId, 'todo', @position, @categoryId, @createdBy)
            RETURNING id
            """, connection, transaction))
        {
            insert.Parameters.AddWithValue("sprintId", sprintId);
            insert.Parameters.AddWithValue("title", title!);
            insert.Parameters.Add(new NpgsqlParameter("description", NpgsqlDbType.Text)
            {
                Value = dto.Description is null ? DBNull.Value : dto.Description,
            });
            insert.Parameters.Add(new NpgsqlParameter("assigneeId", NpgsqlDbType.Uuid)
            {
                Value = finalAssigneeId is null ? DBNull.Value : finalAssigneeId.Value,
            });
            insert.Parameters.AddWithValue("position", position);
            insert.Parameters.Add(new NpgsqlParameter("categoryId", NpgsqlDbType.Uuid)
            {
                Value = requestedCategoryId is null ? DBNull.Value : requestedCategoryId.Value,
            });
            insert.Parameters.AddWithValue("createdBy", member.User.UserId);
            newCardId = (Guid)(await insert.ExecuteScalarAsync(cancellationToken))!;
        }

        var created = await CardQueries.SelectCardDataAsync(connection, transaction, newCardId, cancellationToken)
            ?? throw new InvalidOperationException("No se pudo releer la tarjeta creada.");

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(member.User.UserId),
            teamId: member.TeamId,
            AuditEntities.Card,
            newCardId.ToString(),
            AuditAction.Create,
            before: null,
            after: CardQueries.CreateAuditPayload(created),
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.Json(CardQueries.ToResponse(created, zone!), statusCode: StatusCodes.Status201Created);
    }

    private static async Task<IResult> GetCardAsync(
        string cardId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var currentUser = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (currentUser is null)
        {
            return ApiProblems.AuthRequired();
        }

        var effectiveUser = currentUser;
        if (currentUser.IsAdmin)
        {
            var emulation = EmulationContext.GetOpen(httpContext);
            if (emulation is null)
            {
                return ApiProblems.NotFound("Tarjeta no encontrada.");
            }

            effectiveUser = new AuthUser(Guid.Empty, emulation.TargetUserId, emulation.TargetEmail, false);
        }

        if (!Guid.TryParse(cardId, out var id))
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        var access = await CardQueries.SelectAccessAsync(
            connection, transaction: null, id, effectiveUser.UserId, forUpdate: false, cancellationToken);
        if (access is null || access.Role is null)
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        if (access.Role == "member"
            && (access.Data.AssigneeId != effectiveUser.UserId || access.SprintState != "active"))
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        var (zone, zoneError) = RequestTimeZone.Resolve(httpContext, access.TimeZone);
        if (zoneError is not null)
        {
            return zoneError;
        }

        return Results.Json(CardQueries.ToResponse(access.Data, zone!));
    }

    private static async Task<IResult> UpdateCardAsync(
        string cardId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var currentUser = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (currentUser is null)
        {
            return ApiProblems.AuthRequired();
        }

        if (currentUser.IsAdmin)
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        if (!Guid.TryParse(cardId, out var id))
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        var access = await CardQueries.SelectAccessAsync(
            connection, transaction, id, currentUser.UserId, forUpdate: true, cancellationToken);
        if (access is null || access.Role is null)
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        if (access.Role == "member" && access.Data.AssigneeId != currentUser.UserId)
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        var (zone, zoneError) = RequestTimeZone.Resolve(httpContext, access.TimeZone);
        if (zoneError is not null)
        {
            return zoneError;
        }

        if (access.SprintState != "active")
        {
            return SprintClosed();
        }

        var (parsed, parseError) = await ParseCardUpdateAsync(httpContext, access, currentUser, connection, transaction, cancellationToken);
        if (parseError is not null)
        {
            return parseError;
        }

        var current = access.Data;
        var finalTitle = parsed!.HasTitle ? parsed.Title! : current.Title;
        var finalDescription = parsed.HasDescription ? parsed.Description : current.Description;
        var finalCategoryId = parsed.HasCategoryId ? parsed.CategoryId : current.CategoryId;
        var finalAssigneeId = parsed.HasAssigneeId ? parsed.AssigneeId : current.AssigneeId;

        if (parsed.HasCategoryId && parsed.CategoryId is not null
            && !await CardQueries.IsCategoryAvailableAsync(
                connection, transaction, access.TeamId, parsed.CategoryId.Value, cancellationToken))
        {
            return ApiProblems.Create(
                StatusCodes.Status422UnprocessableEntity,
                "CATEGORY_NOT_AVAILABLE",
                "Categoría no disponible",
                "La categoría indicada no está disponible para este equipo.");
        }

        if (parsed.HasAssigneeId && parsed.AssigneeId is not null
            && !await CardQueries.IsEligibleAssigneeAsync(
                connection, transaction, access.TeamId, parsed.AssigneeId.Value, cancellationToken))
        {
            return ApiProblems.Validation([
                new ProblemError("assigneeId", "El responsable debe ser un usuario activo miembro del equipo."),
            ]);
        }

        await using (var update = new NpgsqlCommand(
            """
            UPDATE cards
            SET title = @title,
                description = @description,
                category_id = @categoryId,
                assignee_id = @assigneeId,
                updated_at = now()
            WHERE id = @id
            """, connection, transaction))
        {
            update.Parameters.AddWithValue("title", finalTitle);
            update.Parameters.Add(new NpgsqlParameter("description", NpgsqlDbType.Text)
            {
                Value = finalDescription is null ? DBNull.Value : finalDescription,
            });
            update.Parameters.Add(new NpgsqlParameter("categoryId", NpgsqlDbType.Uuid)
            {
                Value = finalCategoryId is null ? DBNull.Value : finalCategoryId.Value,
            });
            update.Parameters.Add(new NpgsqlParameter("assigneeId", NpgsqlDbType.Uuid)
            {
                Value = finalAssigneeId is null ? DBNull.Value : finalAssigneeId.Value,
            });
            update.Parameters.AddWithValue("id", id);
            await update.ExecuteNonQueryAsync(cancellationToken);
        }

        var updated = await CardQueries.SelectCardDataAsync(connection, transaction, id, cancellationToken)
            ?? throw new InvalidOperationException("No se pudo releer la tarjeta actualizada.");

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(currentUser.UserId),
            teamId: access.TeamId,
            AuditEntities.Card,
            id.ToString(),
            AuditAction.Update,
            before: CardQueries.UpdateAuditPayload(current),
            after: CardQueries.UpdateAuditPayload(updated),
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.Json(CardQueries.ToResponse(updated, zone!));
    }

    private sealed class ParsedCardUpdate
    {
        public bool HasTitle { get; init; }
        public string? Title { get; init; }
        public bool HasDescription { get; init; }
        public string? Description { get; init; }
        public bool HasCategoryId { get; init; }
        public Guid? CategoryId { get; init; }
        public bool HasAssigneeId { get; init; }
        public Guid? AssigneeId { get; init; }
    }

    private static async Task<(ParsedCardUpdate? Update, IResult? Error)> ParseCardUpdateAsync(
        HttpContext httpContext,
        CardAccessData access,
        AuthUser currentUser,
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        CancellationToken cancellationToken)
    {
        string rawBody;
        using (var bodyReader = new StreamReader(httpContext.Request.Body))
        {
            rawBody = await bodyReader.ReadToEndAsync(cancellationToken);
        }

        if (string.IsNullOrWhiteSpace(rawBody))
        {
            return (null, ApiProblems.Validation([], "El cuerpo de la petición es obligatorio."));
        }

        JsonDocument document;
        try
        {
            document = JsonDocument.Parse(rawBody);
        }
        catch (JsonException)
        {
            return (null, ApiProblems.Validation([], "El cuerpo debe ser un JSON válido."));
        }

        using (document)
        {
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object)
            {
                return (null, ApiProblems.Validation([], "El cuerpo debe ser un objeto JSON."));
            }

            var hasTitle = TryGetProperty(root, "title", out var titleElement);
            var hasDescription = TryGetProperty(root, "description", out var descriptionElement);
            var hasCategoryId = TryGetProperty(root, "categoryId", out var categoryElement);
            var hasAssigneeId = TryGetProperty(root, "assigneeId", out var assigneeElement);

            if (!hasTitle && !hasDescription && !hasCategoryId && !hasAssigneeId)
            {
                return (null, ApiProblems.Validation([], "Debe indicar al menos un campo: title, description, categoryId o assigneeId."));
            }

            string? newTitle = null;
            if (hasTitle)
            {
                if (titleElement.ValueKind != JsonValueKind.String)
                {
                    return (null, ApiProblems.Validation([new ProblemError("title", "title debe ser una cadena no vacía.")]));
                }

                newTitle = titleElement.GetString()?.Trim();
                if (string.IsNullOrEmpty(newTitle) || newTitle.Length > MaxTitleLength)
                {
                    return (null, ApiProblems.Validation([
                        new ProblemError("title", $"El título es obligatorio y no puede superar {MaxTitleLength} caracteres."),
                    ]));
                }
            }

            string? newDescription = null;
            if (hasDescription)
            {
                if (descriptionElement.ValueKind == JsonValueKind.Null)
                {
                    newDescription = null;
                }
                else if (descriptionElement.ValueKind == JsonValueKind.String)
                {
                    newDescription = descriptionElement.GetString();
                    var descriptionError = CardRules.DescriptionError(newDescription);
                    if (descriptionError is not null)
                    {
                        return (null, ApiProblems.Validation([new ProblemError("description", descriptionError)]));
                    }
                }
                else
                {
                    return (null, ApiProblems.Validation([new ProblemError("description", "description debe ser una cadena o null.")]));
                }
            }

            Guid? newCategoryId = null;
            if (hasCategoryId)
            {
                if (categoryElement.ValueKind == JsonValueKind.Null)
                {
                    newCategoryId = null;
                }
                else if (categoryElement.ValueKind == JsonValueKind.String
                    && Guid.TryParse(categoryElement.GetString(), out var parsedCategory))
                {
                    newCategoryId = parsedCategory;
                }
                else
                {
                    return (null, ApiProblems.Validation([new ProblemError("categoryId", "categoryId debe ser un UUID válido o null.")]));
                }
            }

            Guid? newAssigneeId = null;
            if (hasAssigneeId)
            {
                if (assigneeElement.ValueKind == JsonValueKind.Null)
                {
                    newAssigneeId = null;
                }
                else if (assigneeElement.ValueKind == JsonValueKind.String
                    && Guid.TryParse(assigneeElement.GetString(), out var parsedAssignee))
                {
                    newAssigneeId = parsedAssignee;
                }
                else
                {
                    return (null, ApiProblems.Validation([new ProblemError("assigneeId", "assigneeId debe ser un UUID válido o null.")]));
                }
            }

            if (hasAssigneeId && access.Role != "lead")
            {
                return (null, ApiProblems.Forbidden("Un member no puede reasignar tarjetas."));
            }

            return (new ParsedCardUpdate
            {
                HasTitle = hasTitle,
                Title = newTitle,
                HasDescription = hasDescription,
                Description = newDescription,
                HasCategoryId = hasCategoryId,
                CategoryId = newCategoryId,
                HasAssigneeId = hasAssigneeId,
                AssigneeId = newAssigneeId,
            }, null);
        }
    }

    private static async Task<IResult> MoveCardAsync(
        string cardId,
        HttpContext httpContext,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        var currentUser = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (currentUser is null)
        {
            return ApiProblems.AuthRequired();
        }

        if (currentUser.IsAdmin)
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        if (!Guid.TryParse(cardId, out var id))
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        var access = await CardQueries.SelectAccessAsync(
            connection, transaction, id, currentUser.UserId, forUpdate: false, cancellationToken);
        if (access is null || access.Role is null)
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        if (access.Role == "member" && access.Data.AssigneeId != currentUser.UserId)
        {
            return ApiProblems.NotFound("Tarjeta no encontrada.");
        }

        var (zone, zoneError) = RequestTimeZone.Resolve(httpContext, access.TimeZone);
        if (zoneError is not null)
        {
            return zoneError;
        }

        if (access.SprintState != "active")
        {
            return SprintClosed();
        }

        var (move, moveError) = await ParseCardMoveAsync(httpContext, cancellationToken);
        if (moveError is not null)
        {
            return moveError;
        }

        // Lock del sprint (mismo orden que el cierre: sprint -> tarjetas) para serializar posiciones.
        string? sprintState;
        await using (var lockSprint = new NpgsqlCommand(
            "SELECT state FROM sprints WHERE id = @sprintId FOR UPDATE", connection, transaction))
        {
            lockSprint.Parameters.AddWithValue("sprintId", access.Data.SprintId);
            sprintState = (string?)await lockSprint.ExecuteScalarAsync(cancellationToken);
        }

        if (sprintState != "active")
        {
            return SprintClosed();
        }

        CardData? current = null;
        await using (var selectCard = new NpgsqlCommand(
            $"""
            SELECT {CardQueries.ResponseColumns}
            FROM cards c
            LEFT JOIN users u ON u.id = c.assignee_id
            LEFT JOIN categories cat ON cat.id = c.category_id
            WHERE c.id = @id AND c.sprint_id = @sprintId
            FOR UPDATE OF c
            """, connection, transaction))
        {
            selectCard.Parameters.AddWithValue("id", id);
            selectCard.Parameters.AddWithValue("sprintId", access.Data.SprintId);
            await using var reader = await selectCard.ExecuteReaderAsync(cancellationToken);
            if (await reader.ReadAsync(cancellationToken))
            {
                current = CardQueries.ReadData(reader);
            }
        }

        if (current is null)
        {
            return SprintClosed();
        }

        if (!CardRules.CanTransition(current.Column, move!.Column, current.PreviousColumn))
        {
            return ApiProblems.Create(
                StatusCodes.Status422UnprocessableEntity,
                "INVALID_COLUMN_TRANSITION",
                "Transición de columna inválida",
                $"No se puede mover una tarjeta de '{current.Column}' a '{move.Column}'.");
        }

        string? newBlockedReason;
        string? newPreviousColumn;
        if (move.Column == "blocked")
        {
            newBlockedReason = move.Reason;
            newPreviousColumn = current.Column;
        }
        else
        {
            newBlockedReason = null;
            newPreviousColumn = null;
        }

        var siblings = new List<(Guid Id, int Position)>();
        await using (var selectSiblings = new NpgsqlCommand(
            """
            SELECT id, position
            FROM cards
            WHERE sprint_id = @sprintId
              AND column_key = @column
              AND id <> @cardId
            ORDER BY position ASC, id ASC
            FOR UPDATE
            """, connection, transaction))
        {
            selectSiblings.Parameters.AddWithValue("sprintId", current.SprintId);
            selectSiblings.Parameters.AddWithValue("column", move.Column);
            selectSiblings.Parameters.AddWithValue("cardId", current.Id);
            await using var reader = await selectSiblings.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                siblings.Add((reader.GetGuid(0), reader.GetInt32(1)));
            }
        }

        var insertIndex = CardRules.InsertIndex(siblings.Count, move.Position);
        var ordered = new List<Guid>(siblings.Count + 1);
        for (var i = 0; i < siblings.Count; i++)
        {
            if (i == insertIndex)
            {
                ordered.Add(current.Id);
            }

            ordered.Add(siblings[i].Id);
        }

        if (insertIndex == siblings.Count)
        {
            ordered.Add(current.Id);
        }

        var newPosition = CardRules.PositionForIndex(ordered.IndexOf(current.Id));

        for (var i = 0; i < ordered.Count; i++)
        {
            var siblingId = ordered[i];
            if (siblingId == current.Id)
            {
                continue;
            }

            var newSiblingPosition = CardRules.PositionForIndex(i);
            var oldPosition = siblings.First(s => s.Id == siblingId).Position;
            if (oldPosition == newSiblingPosition)
            {
                continue;
            }

            await using var renumber = new NpgsqlCommand(
                "UPDATE cards SET position = @position WHERE id = @id", connection, transaction);
            renumber.Parameters.AddWithValue("position", newSiblingPosition);
            renumber.Parameters.AddWithValue("id", siblingId);
            await renumber.ExecuteNonQueryAsync(cancellationToken);
        }

        await using (var update = new NpgsqlCommand(
            """
            UPDATE cards
            SET column_key = @column,
                position = @position,
                blocked_reason = @blockedReason,
                previous_column = @previousColumn,
                updated_at = now()
            WHERE id = @id
            """, connection, transaction))
        {
            update.Parameters.AddWithValue("column", move.Column);
            update.Parameters.AddWithValue("position", newPosition);
            update.Parameters.Add(new NpgsqlParameter("blockedReason", NpgsqlDbType.Text)
            {
                Value = newBlockedReason is null ? DBNull.Value : newBlockedReason,
            });
            update.Parameters.Add(new NpgsqlParameter("previousColumn", NpgsqlDbType.Text)
            {
                Value = newPreviousColumn is null ? DBNull.Value : newPreviousColumn,
            });
            update.Parameters.AddWithValue("id", current.Id);
            await update.ExecuteNonQueryAsync(cancellationToken);
        }

        var updated = await CardQueries.SelectCardDataAsync(connection, transaction, current.Id, cancellationToken)
            ?? throw new InvalidOperationException("No se pudo releer la tarjeta movida.");

        await AuditWriter.WriteAsync(
            connection,
            transaction,
            AuditActor.User(currentUser.UserId),
            teamId: access.TeamId,
            AuditEntities.Card,
            current.Id.ToString(),
            AuditAction.Update,
            before: CardQueries.MoveAuditPayload(current),
            after: CardQueries.MoveAuditPayload(updated),
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        return Results.Json(CardQueries.ToResponse(updated, zone!));
    }

    private sealed record ParsedCardMove(string Column, int? Position, string? Reason);

    private static async Task<(ParsedCardMove? Move, IResult? Error)> ParseCardMoveAsync(
        HttpContext httpContext,
        CancellationToken cancellationToken)
    {
        string rawBody;
        using (var bodyReader = new StreamReader(httpContext.Request.Body))
        {
            rawBody = await bodyReader.ReadToEndAsync(cancellationToken);
        }

        if (string.IsNullOrWhiteSpace(rawBody))
        {
            return (null, ApiProblems.Validation([], "El cuerpo de la petición es obligatorio."));
        }

        JsonDocument document;
        try
        {
            document = JsonDocument.Parse(rawBody);
        }
        catch (JsonException)
        {
            return (null, ApiProblems.Validation([], "El cuerpo debe ser un JSON válido."));
        }

        using (document)
        {
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object)
            {
                return (null, ApiProblems.Validation([], "El cuerpo debe ser un objeto JSON."));
            }

            if (!TryGetProperty(root, "column", out var columnElement)
                || columnElement.ValueKind != JsonValueKind.String)
            {
                return (null, ApiProblems.Validation([new ProblemError("column", "column es obligatorio.")]));
            }

            var column = columnElement.GetString()!;
            if (!CardRules.Columns.Contains(column))
            {
                return (null, ApiProblems.Validation([
                    new ProblemError("column", "column debe ser todo, in_progress, blocked o completed."),
                ]));
            }

            int? position = null;
            if (TryGetProperty(root, "position", out var positionElement))
            {
                if (positionElement.ValueKind != JsonValueKind.Number
                    || !positionElement.TryGetInt32(out var parsedPosition)
                    || parsedPosition < 0)
                {
                    return (null, ApiProblems.Validation([
                        new ProblemError("position", "position debe ser un entero mayor o igual a 0."),
                    ]));
                }

                position = parsedPosition;
            }

            var hasReason = TryGetProperty(root, "reason", out var reasonElement);
            string? reason = null;
            if (hasReason)
            {
                if (reasonElement.ValueKind == JsonValueKind.Null)
                {
                    reason = null;
                }
                else if (reasonElement.ValueKind == JsonValueKind.String)
                {
                    var trimmed = reasonElement.GetString()!.Trim();
                    reason = trimmed.Length == 0 ? null : trimmed;
                }
                else
                {
                    return (null, ApiProblems.Validation([new ProblemError("reason", "reason debe ser una cadena.")]));
                }
            }

            var reasonError = CardRules.BlockedReasonError(reason);
            if (reasonError is not null)
            {
                return (null, ApiProblems.Validation([new ProblemError("reason", reasonError)]));
            }

            if (column != "blocked")
            {
                if (hasReason)
                {
                    return (null, ApiProblems.Validation([
                        new ProblemError("reason", "reason solo es válido cuando la columna destino es blocked."),
                    ]));
                }
            }
            else if (string.IsNullOrWhiteSpace(reason))
            {
                return (null, ApiProblems.Create(
                    StatusCodes.Status422UnprocessableEntity,
                    "BLOCKED_REASON_REQUIRED",
                    "Motivo de bloqueo requerido",
                    "Para mover la tarjeta a blocked debe indicar reason."));
            }

            return (new ParsedCardMove(column, position, reason), null);
        }
    }

    private static IResult SprintClosed() =>
        ApiProblems.Create(
            StatusCodes.Status409Conflict,
            "SPRINT_CLOSED",
            "El sprint está cerrado",
            "La tarjeta pertenece a un sprint que no está activo; es de solo lectura.");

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
