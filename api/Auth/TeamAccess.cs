using Npgsql;
using Tablero.Api.Errors;

namespace Tablero.Api.Auth;

public sealed record LeadContext(AuthUser User, Guid TeamId, string TimeZone);

/// <summary>
/// Autorización de endpoints de equipo: sin sesión 401, no miembro 404, member 403, lead autorizado.
/// </summary>
public static class TeamAccess
{
    public static async Task<(LeadContext? Context, IResult? Error)> RequireLeadAsync(
        HttpContext httpContext,
        string teamId,
        NpgsqlConnection connection,
        CancellationToken cancellationToken)
    {
        var user = CurrentUserMiddleware.GetCurrentUser(httpContext);
        if (user is null)
        {
            return (null, ApiProblems.AuthRequired());
        }

        if (!Guid.TryParse(teamId, out var teamGuid))
        {
            return (null, ApiProblems.NotFound("Equipo no encontrado."));
        }

        string? role = null;
        string? timezone = null;
        await using (var select = new NpgsqlCommand(
            """
            SELECT m.role, t.timezone
            FROM memberships m
            JOIN teams t ON t.id = m.team_id
            WHERE m.team_id = @teamId AND m.user_id = @userId
            """, connection))
        {
            select.Parameters.AddWithValue("teamId", teamGuid);
            select.Parameters.AddWithValue("userId", user.UserId);
            await using var reader = await select.ExecuteReaderAsync(cancellationToken);
            if (await reader.ReadAsync(cancellationToken))
            {
                role = reader.GetString(0);
                timezone = reader.GetString(1);
            }
        }

        if (role is null || timezone is null)
        {
            return (null, ApiProblems.NotFound("Equipo no encontrado."));
        }

        if (role != "lead")
        {
            return (null, ApiProblems.Forbidden("Solo un lead del equipo puede realizar esta acción."));
        }

        return (new LeadContext(user, teamGuid, timezone), null);
    }
}
