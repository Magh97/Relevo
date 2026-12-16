using Npgsql;
using Tablero.Api.Audit;
using Tablero.Api.Emulation;
using Tablero.Api.Security;

namespace Tablero.Api.Auth;

public sealed class AuthService
{
    private readonly NpgsqlDataSource _dataSource;
    private readonly Argon2idPasswordHasher _passwordHasher;
    private readonly ILogger<AuthService> _logger;
    private readonly string _dummyHash;

    public AuthService(
        NpgsqlDataSource dataSource,
        Argon2idPasswordHasher passwordHasher,
        ILogger<AuthService> logger)
    {
        _dataSource = dataSource;
        _passwordHasher = passwordHasher;
        _logger = logger;
        // Hash válido de una contraseña aleatoria que nadie conoce: se verifica cuando el
        // email no existe para que el login tarde de forma parecida (no enumeración).
        _dummyHash = passwordHasher.Hash(Guid.NewGuid().ToString("N"));
    }

    public async Task<(AuthUser User, string Token)?> LoginAsync(string email, string password, CancellationToken cancellationToken)
    {
        var normalizedEmail = email.Trim().ToLowerInvariant();

        await using var connection = await _dataSource.OpenConnectionAsync(cancellationToken);

        Guid userId;
        string userEmail;
        string passwordHash;
        bool isAdmin;
        bool isActive;

        await using (var select = new NpgsqlCommand(
            """
            SELECT id, email, password_hash, is_admin, is_active
            FROM users
            WHERE lower(email) = @email
            LIMIT 1
            """, connection))
        {
            select.Parameters.AddWithValue("email", normalizedEmail);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            if (!await reader.ReadAsync(cancellationToken))
            {
                await reader.DisposeAsync();
                _passwordHasher.Verify(_dummyHash, password);
                return null;
            }

            userId = reader.GetGuid(0);
            userEmail = reader.GetString(1);
            passwordHash = reader.GetString(2);
            isAdmin = reader.GetBoolean(3);
            isActive = reader.GetBoolean(4);
        }

        var verified = _passwordHasher.Verify(passwordHash, password);
        if (!isActive || !verified)
        {
            return null;
        }

        var token = SessionTokens.Generate();
        var tokenHash = SessionTokens.Hash(token);
        Guid sessionId;

        await using (var insert = new NpgsqlCommand(
            """
            INSERT INTO sessions (user_id, token_hash, expires_at)
            VALUES (@userId, @tokenHash, now() + interval '12 hours')
            RETURNING id
            """, connection))
        {
            insert.Parameters.AddWithValue("userId", userId);
            insert.Parameters.AddWithValue("tokenHash", tokenHash);
            sessionId = (Guid)(await insert.ExecuteScalarAsync(cancellationToken))!;
        }

        _logger.LogInformation("Sesión creada para usuario {UserId}", userId);
        return (new AuthUser(sessionId, userId, userEmail, isAdmin), token);
    }

    public async Task<AuthUser?> AuthenticateAsync(string token, CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(token))
        {
            return null;
        }

        var tokenHash = SessionTokens.Hash(token);

        await using var connection = await _dataSource.OpenConnectionAsync(cancellationToken);
        await using var select = new NpgsqlCommand(
            """
            SELECT s.id, u.id, u.email, u.is_admin
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = @tokenHash
              AND s.revoked_at IS NULL
              AND s.expires_at > now()
              AND u.is_active = true
            LIMIT 1
            """, connection);
        select.Parameters.AddWithValue("tokenHash", tokenHash);

        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            return null;
        }

        return new AuthUser(reader.GetGuid(0), reader.GetGuid(1), reader.GetString(2), reader.GetBoolean(3));
    }

    public async Task<bool> LogoutAsync(AuthUser user, CancellationToken cancellationToken)
    {
        await using var connection = await _dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        int revoked;
        await using (var update = new NpgsqlCommand(
            """
            UPDATE sessions
            SET revoked_at = now()
            WHERE id = @sessionId AND revoked_at IS NULL
            """, connection, transaction))
        {
            update.Parameters.AddWithValue("sessionId", user.SessionId);
            revoked = await update.ExecuteNonQueryAsync(cancellationToken);
        }

        if (revoked == 0)
        {
            return false;
        }

        if (user.IsAdmin)
        {
            Guid? emulationId = null;
            await using (var select = new NpgsqlCommand(
                """
                SELECT id FROM emulation_sessions
                WHERE admin_user_id = @adminId AND ended_at IS NULL
                FOR UPDATE
                """, connection, transaction))
            {
                select.Parameters.AddWithValue("adminId", user.UserId);
                var found = await select.ExecuteScalarAsync(cancellationToken);
                if (found is not null)
                {
                    emulationId = (Guid)found;
                }
            }

            if (emulationId is not null)
            {
                DateTime endedAt;
                await using (var close = new NpgsqlCommand(
                    """
                    UPDATE emulation_sessions
                    SET ended_at = now()
                    WHERE id = @id AND ended_at IS NULL
                    RETURNING ended_at
                    """, connection, transaction))
                {
                    close.Parameters.AddWithValue("id", emulationId.Value);
                    await using var reader = await close.ExecuteReaderAsync(cancellationToken);
                    await reader.ReadAsync(cancellationToken);
                    endedAt = reader.GetFieldValue<DateTimeOffset>(0).UtcDateTime;
                }

                await AuditWriter.WriteAsync(
                    connection,
                    transaction,
                    AuditActor.User(user.UserId),
                    teamId: null,
                    AuditEntities.EmulationSession,
                    emulationId.Value.ToString(),
                    AuditAction.Update,
                    before: new { endedAt = (DateTime?)null },
                    after: new { endedAt },
                    cancellationToken);
            }
        }

        await transaction.CommitAsync(cancellationToken);
        return true;
    }

    public async Task<MeResponse> GetMeAsync(AuthUser user, CancellationToken cancellationToken)
    {
        var memberships = new List<MembershipInfo>();
        EmulationSessionResponse? emulation = null;

        await using var connection = await _dataSource.OpenConnectionAsync(cancellationToken);
        await using (var select = new NpgsqlCommand(
            """
            SELECT t.id, t.name, t.timezone, m.role
            FROM memberships m
            JOIN teams t ON t.id = m.team_id
            WHERE m.user_id = @userId
            ORDER BY lower(t.name), t.id
            """, connection))
        {
            select.Parameters.AddWithValue("userId", user.UserId);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                memberships.Add(new MembershipInfo(
                    reader.GetGuid(0),
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetString(3)));
            }
        }

        if (user.IsAdmin)
        {
            emulation = await EmulationService.GetOpenForAdminAsync(connection, user.UserId, cancellationToken);
        }

        return new MeResponse(user.UserId, user.Email, user.IsAdmin, memberships, emulation);
    }
}
