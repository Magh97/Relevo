using Npgsql;

namespace Tablero.Api.Emulation;

public sealed class EmulationService
{
    private const string ResponseColumns = "e.id, e.admin_user_id, e.target_user_id, u.email, e.started_at, e.ended_at";

    private readonly NpgsqlDataSource _dataSource;

    public EmulationService(NpgsqlDataSource dataSource)
    {
        _dataSource = dataSource;
    }

    public async Task<EmulationSessionResponse?> GetOpenForAdminAsync(Guid adminUserId, CancellationToken cancellationToken)
    {
        await using var connection = await _dataSource.OpenConnectionAsync(cancellationToken);
        return await GetOpenForAdminAsync(connection, adminUserId, cancellationToken);
    }

    public static async Task<EmulationSessionResponse?> GetOpenForAdminAsync(
        NpgsqlConnection connection,
        Guid adminUserId,
        CancellationToken cancellationToken)
    {
        await using var select = new NpgsqlCommand(
            $"""
            SELECT {ResponseColumns}
            FROM emulation_sessions e
            JOIN users u ON u.id = e.target_user_id
            WHERE e.admin_user_id = @adminUserId AND e.ended_at IS NULL
            LIMIT 1
            """, connection);
        select.Parameters.AddWithValue("adminUserId", adminUserId);
        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        return await reader.ReadAsync(cancellationToken) ? ReadSession(reader) : null;
    }

    public static EmulationSessionResponse ReadSession(NpgsqlDataReader reader) =>
        new(
            reader.GetGuid(0),
            reader.GetGuid(1),
            reader.GetGuid(2),
            reader.GetString(3),
            reader.GetFieldValue<DateTimeOffset>(4).UtcDateTime,
            reader.IsDBNull(5) ? null : reader.GetFieldValue<DateTimeOffset>(5).UtcDateTime);
}
