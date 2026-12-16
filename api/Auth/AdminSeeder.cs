using Npgsql;
using Tablero.Api.Audit;
using Tablero.Api.Security;

namespace Tablero.Api.Auth;

/// <summary>
/// Crea el admin semilla al arrancar a partir de ADMIN_EMAIL / ADMIN_PASSWORD.
/// Idempotente: si el email ya existe no lo modifica. Nunca registra la contraseña.
/// </summary>
public sealed class AdminSeeder
{
    private readonly NpgsqlDataSource _dataSource;
    private readonly Argon2idPasswordHasher _passwordHasher;
    private readonly IConfiguration _configuration;
    private readonly ILogger<AdminSeeder> _logger;

    public AdminSeeder(
        NpgsqlDataSource dataSource,
        Argon2idPasswordHasher passwordHasher,
        IConfiguration configuration,
        ILogger<AdminSeeder> logger)
    {
        _dataSource = dataSource;
        _passwordHasher = passwordHasher;
        _configuration = configuration;
        _logger = logger;
    }

    public async Task SeedAsync(CancellationToken cancellationToken = default)
    {
        var rawEmail = _configuration["ADMIN_EMAIL"];
        var password = _configuration["ADMIN_PASSWORD"];

        if (string.IsNullOrWhiteSpace(rawEmail))
        {
            throw new InvalidOperationException("ADMIN_EMAIL es obligatorio para crear el admin semilla.");
        }

        var email = rawEmail.Trim().ToLowerInvariant();
        if (!AuthValidation.IsValidEmail(email))
        {
            throw new InvalidOperationException("ADMIN_EMAIL no tiene un formato de email válido.");
        }

        if (string.IsNullOrEmpty(password))
        {
            throw new InvalidOperationException("ADMIN_PASSWORD es obligatorio para crear el admin semilla.");
        }

        if (password.Length < 12)
        {
            throw new InvalidOperationException("ADMIN_PASSWORD debe tener al menos 12 caracteres.");
        }

        await using var connection = await _dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        await using (var exists = new NpgsqlCommand(
            "SELECT 1 FROM users WHERE lower(email) = @email LIMIT 1", connection, transaction))
        {
            exists.Parameters.AddWithValue("email", email);
            if (await exists.ExecuteScalarAsync(cancellationToken) is not null)
            {
                _logger.LogInformation("Admin semilla ya existe; no se modifica.");
                return;
            }
        }

        var passwordHash = _passwordHasher.Hash(password);

        Guid userId;
        await using (var insert = new NpgsqlCommand(
            """
            INSERT INTO users (email, password_hash, is_admin, is_active)
            VALUES (@email, @passwordHash, true, true)
            ON CONFLICT DO NOTHING
            RETURNING id
            """, connection, transaction))
        {
            insert.Parameters.AddWithValue("email", email);
            insert.Parameters.AddWithValue("passwordHash", passwordHash);
            var inserted = await insert.ExecuteScalarAsync(cancellationToken);
            if (inserted is null)
            {
                _logger.LogInformation("Admin semilla ya existe; no se modifica.");
                return;
            }

            userId = (Guid)inserted;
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
            after: new { email, isAdmin = true, isActive = true },
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        _logger.LogInformation("Admin semilla creado.");
    }
}
