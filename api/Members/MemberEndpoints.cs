using Npgsql;
using Tablero.Api.Auth;
using Tablero.Api.Errors;

namespace Tablero.Api.Members;

public sealed record TeamMemberResponse(
    Guid UserId,
    string Email,
    string Role,
    string? LeadKind,
    bool IsActive);

internal static class MemberEndpoints
{
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/teams/{teamId}/members", ListMembersAsync);
    }

    /// <summary>Roster para la consola admin (admin-only, mismo TeamMember[]; AD-28).</summary>
    public static void MapAdmin(RouteGroupBuilder admin)
    {
        admin.MapGet("/teams/{teamId}/members", ListAdminMembersAsync);
    }

    private static async Task<IResult> ListMembersAsync(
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

        var members = await ReadMembersAsync(connection, lead!.TeamId, cancellationToken);
        return Results.Json(members);
    }

    private static async Task<IResult> ListAdminMembersAsync(
        string teamId,
        NpgsqlDataSource dataSource,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(teamId, out var teamGuid))
        {
            return ApiProblems.NotFound("Equipo no encontrado.");
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using (var exists = new NpgsqlCommand(
            "SELECT 1 FROM teams WHERE id = @teamId", connection))
        {
            exists.Parameters.AddWithValue("teamId", teamGuid);
            if (await exists.ExecuteScalarAsync(cancellationToken) is null)
            {
                return ApiProblems.NotFound("Equipo no encontrado.");
            }
        }

        var members = await ReadMembersAsync(connection, teamGuid, cancellationToken);
        return Results.Json(members);
    }

    private static async Task<List<TeamMemberResponse>> ReadMembersAsync(
        NpgsqlConnection connection,
        Guid teamId,
        CancellationToken cancellationToken)
    {
        var members = new List<TeamMemberResponse>();
        await using var select = new NpgsqlCommand(
            """
            SELECT u.id, u.email, m.role, m.lead_kind, u.is_active
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            WHERE m.team_id = @teamId
            ORDER BY lower(u.email), u.id
            """, connection);
        select.Parameters.AddWithValue("teamId", teamId);

        await using var reader = await select.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            members.Add(new TeamMemberResponse(
                reader.GetGuid(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.IsDBNull(3) ? null : reader.GetString(3),
                reader.GetBoolean(4)));
        }

        return members;
    }
}
