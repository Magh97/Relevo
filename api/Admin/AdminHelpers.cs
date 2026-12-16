using Npgsql;
using Tablero.Api.Auth;
using Tablero.Api.Errors;

namespace Tablero.Api.Admin;

public static class AdminHelpers
{
    public const string TeamNameUniqueIndex = "ux_teams_name_lower";
    public const string UserEmailUniqueIndex = "ux_users_email_lower";

    public static bool TryParseGuid(string? raw, out Guid id) => Guid.TryParse(raw, out id);

    public static bool IsTimeZoneValid(string? timezone)
    {
        if (string.IsNullOrWhiteSpace(timezone) || timezone.Length > 100 || timezone.Any(char.IsWhiteSpace))
        {
            return false;
        }

        return TimeZoneInfo.TryFindSystemTimeZoneById(timezone, out _);
    }

    public static bool IsUniqueViolation(PostgresException ex, string constraintOrIndexName) =>
        ex.SqlState == PostgresErrorCodes.UniqueViolation
        && string.Equals(ex.ConstraintName, constraintOrIndexName, StringComparison.Ordinal);

    public static (string? Name, IResult? Error) ValidateTeamName(string? raw)
    {
        var name = raw?.Trim();
        if (string.IsNullOrEmpty(name))
        {
            return (null, ApiProblems.Validation([new ProblemError("name", "El nombre es obligatorio.")]));
        }

        if (name.Length > 80)
        {
            return (null, ApiProblems.Validation([new ProblemError("name", "El nombre no puede superar 80 caracteres.")]));
        }

        return (name, null);
    }

    public static TeamResponse ReadTeam(NpgsqlDataReader reader) =>
        new(
            reader.GetGuid(0),
            reader.GetString(1),
            reader.GetString(2),
            reader.GetFieldValue<DateTimeOffset>(3).UtcDateTime);

    public static UserResponse ReadUser(NpgsqlDataReader reader) =>
        new(
            reader.GetGuid(0),
            reader.GetString(1),
            reader.GetBoolean(2),
            reader.GetBoolean(3),
            reader.GetFieldValue<DateTimeOffset>(4).UtcDateTime);

    public static object MembershipAuditPayload(Guid teamId, Guid userId, string role, string? leadKind) =>
        new { teamId, userId, role, leadKind };

    public static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();

    public static bool IsValidEmail(string? email) => AuthValidation.IsValidEmail(email);
}
