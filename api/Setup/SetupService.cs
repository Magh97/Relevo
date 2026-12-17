using Npgsql;
using Tablero.Api.Admin;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
using Tablero.Api.Errors;
using Tablero.Api.Security;

namespace Tablero.Api.Setup;

public sealed class SetupService
{
    private readonly NpgsqlDataSource _dataSource;
    private readonly Argon2idPasswordHasher _passwordHasher;
    private readonly SetupState _state;
    private readonly ILogger<SetupService> _logger;

    public SetupService(
        NpgsqlDataSource dataSource,
        Argon2idPasswordHasher passwordHasher,
        SetupState state,
        ILogger<SetupService> logger)
    {
        _dataSource = dataSource;
        _passwordHasher = passwordHasher;
        _state = state;
        _logger = logger;
    }

    /// <summary>Carga el estado real desde instance_settings y registra el token una única vez si está pendiente.</summary>
    public async Task InitializeAtStartupAsync(CancellationToken cancellationToken = default)
    {
        await using var connection = await _dataSource.OpenConnectionAsync(cancellationToken);
        await using var select = new NpgsqlCommand(
            """
            SELECT setup_completed_at IS NOT NULL, base_url
            FROM instance_settings
            WHERE id = 1
            """, connection);
        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        if (await reader.ReadAsync(cancellationToken))
        {
            var initialized = reader.GetBoolean(0);
            var baseUrl = reader.IsDBNull(1) ? null : reader.GetString(1);
            _state.ApplyLoadedState(initialized, baseUrl);
        }
        else
        {
            _state.ApplyLoadedState(false, null);
        }

        if (!_state.Initialized && !_state.TokenFromEnvironment)
        {
            _logger.LogWarning(
                "Relevo sin configurar. Clave de instalación: {SetupToken} (visible con: docker compose logs api)",
                _state.SetupTokenForLog);
        }
    }

    public async Task<IResult> GetStatusAsync(HttpContext httpContext, CancellationToken cancellationToken)
    {
        httpContext.Response.Headers.CacheControl = "no-store";
        try
        {
            await using var connection = await _dataSource.OpenConnectionAsync(cancellationToken);
            await using var select = new NpgsqlCommand(
                """
                SELECT setup_completed_at IS NOT NULL, base_url
                FROM instance_settings
                WHERE id = 1
                """, connection);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            if (!await reader.ReadAsync(cancellationToken))
            {
                return ServiceUnavailable();
            }

            var initialized = reader.GetBoolean(0);
            var baseUrl = reader.IsDBNull(1) ? null : reader.GetString(1);
            _state.ApplyLoadedState(initialized, baseUrl);
            return Results.Json(new { initialized });
        }
        catch (Exception ex) when (ex is NpgsqlException or TimeoutException or System.Net.Sockets.SocketException)
        {
            _logger.LogError(ex, "No se pudo consultar el estado de la instalación");
            return ServiceUnavailable();
        }
    }

    public async Task<IResult> CompleteAsync(
        HttpContext httpContext,
        SetupCompleteDto dto,
        CancellationToken cancellationToken)
    {
        if (!_state.VerifyToken(dto.SetupToken))
        {
            return ApiProblems.Create(
                StatusCodes.Status403Forbidden,
                "SETUP_TOKEN_INVALID",
                "Clave de instalación inválida",
                "La clave de instalación es obligatoria o no es válida.");
        }

        var errors = new List<ProblemError>();

        string? email = null;
        if (string.IsNullOrWhiteSpace(dto.Email))
        {
            errors.Add(new ProblemError("email", "El email es obligatorio."));
        }
        else
        {
            var normalized = AdminHelpers.NormalizeEmail(dto.Email);
            if (AuthValidation.IsValidEmail(normalized))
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
        else if (dto.Password.Length < SetupValidation.MinPasswordLength)
        {
            errors.Add(new ProblemError(
                "password",
                $"La contraseña debe tener al menos {SetupValidation.MinPasswordLength} caracteres."));
        }

        var (normalizedBaseUrl, baseUrlError) = SetupValidation.NormalizeBaseUrl(dto.BaseUrl);
        if (baseUrlError is not null)
        {
            errors.Add(new ProblemError("baseUrl", baseUrlError));
        }

        if (errors.Count > 0)
        {
            return ApiProblems.Validation(errors);
        }

        // El hash Argon2id se calcula antes de abrir la transacción/lock.
        var passwordHash = _passwordHasher.Hash(dto.Password!);

        try
        {
            await using var connection = await _dataSource.OpenConnectionAsync(cancellationToken);
            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            await using (var lockSettings = new NpgsqlCommand(
                "SELECT setup_completed_at FROM instance_settings WHERE id = 1 FOR UPDATE",
                connection,
                transaction))
            {
                await using var reader = await lockSettings.ExecuteReaderAsync(cancellationToken);
                if (!await reader.ReadAsync(cancellationToken))
                {
                    return ServiceUnavailable();
                }

                if (!reader.IsDBNull(0))
                {
                    return AlreadyCompleted();
                }
            }

            await using (var adminCheck = new NpgsqlCommand(
                "SELECT EXISTS (SELECT 1 FROM users WHERE is_admin = true)", connection, transaction))
            {
                if (await adminCheck.ExecuteScalarAsync(cancellationToken) is true)
                {
                    return AlreadyCompleted();
                }
            }

            await using (var emailCheck = new NpgsqlCommand(
                "SELECT 1 FROM users WHERE lower(email) = @email LIMIT 1", connection, transaction))
            {
                emailCheck.Parameters.AddWithValue("email", email!);
                if (await emailCheck.ExecuteScalarAsync(cancellationToken) is not null)
                {
                    return ApiProblems.Create(
                        StatusCodes.Status409Conflict,
                        "EMAIL_ALREADY_EXISTS",
                        "Email en uso",
                        "Ya existe una cuenta con ese email.");
                }
            }

            Guid userId;
            await using (var insert = new NpgsqlCommand(
                """
                INSERT INTO users (email, password_hash, is_admin, is_active)
                VALUES (@email, @passwordHash, true, true)
                RETURNING id
                """, connection, transaction))
            {
                insert.Parameters.AddWithValue("email", email!);
                insert.Parameters.AddWithValue("passwordHash", passwordHash);
                userId = (Guid)(await insert.ExecuteScalarAsync(cancellationToken))!;
            }

            await using (var update = new NpgsqlCommand(
                """
                UPDATE instance_settings
                SET setup_completed_at = now(), base_url = @baseUrl, updated_at = now()
                WHERE id = 1
                """, connection, transaction))
            {
                update.Parameters.AddWithValue("baseUrl", normalizedBaseUrl!);
                await update.ExecuteNonQueryAsync(cancellationToken);
            }

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.System(),
                teamId: null,
                AuditEntities.User,
                userId.ToString(),
                AuditAction.Create,
                before: null,
                after: new { email = email!, isAdmin = true, isActive = true },
                cancellationToken);

            await AuditWriter.WriteAsync(
                connection,
                transaction,
                AuditActor.System(),
                teamId: null,
                AuditEntities.InstanceSettings,
                "1",
                AuditAction.Update,
                before: new { baseUrl = (string?)null, setupCompleted = false },
                after: new { baseUrl = normalizedBaseUrl!, setupCompleted = true },
                cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            _state.MarkInitialized(normalizedBaseUrl!);
            _logger.LogInformation("Instalación completada; usuario administrador {UserId} creado", userId);
            return Results.Json(new { ok = true }, statusCode: StatusCodes.Status201Created);
        }
        catch (Exception ex) when (ex is NpgsqlException or TimeoutException or System.Net.Sockets.SocketException)
        {
            _logger.LogError(ex, "No se pudo completar la instalación");
            return ServiceUnavailable();
        }
    }

    private static IResult AlreadyCompleted() =>
        ApiProblems.Create(
            StatusCodes.Status409Conflict,
            "SETUP_ALREADY_COMPLETED",
            "Instalación ya completada",
            "La instancia ya fue configurada.");

    private static IResult ServiceUnavailable() =>
        ApiProblems.Create(
            StatusCodes.Status503ServiceUnavailable,
            "SERVICE_UNAVAILABLE",
            "Servicio no disponible",
            "No se pudo consultar el estado de la instalación. Verifique que el servicio esté disponible.");
}
