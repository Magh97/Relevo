using System.Globalization;
using Npgsql;

namespace Tablero.Api.Sprints;

public static class SprintDates
{
    public const string DateFormat = "yyyy-MM-dd";

    public static bool TryParseDate(string? raw, out DateOnly date) =>
        DateOnly.TryParseExact(raw, DateFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out date);

    public static string FormatDate(DateOnly date) => date.ToString(DateFormat, CultureInfo.InvariantCulture);
}

public static class SprintQueries
{
    public const string Columns =
        "id, team_id, number, state, origin, start_on, end_on, ends_at, started_at, closed_at, closed_by, created_at";

    public static SprintRow ReadRow(NpgsqlDataReader reader) =>
        new(
            reader.GetGuid(0),
            reader.GetGuid(1),
            reader.GetInt32(2),
            reader.GetString(3),
            reader.GetString(4),
            reader.GetFieldValue<DateOnly>(5),
            reader.IsDBNull(6) ? null : reader.GetFieldValue<DateOnly>(6),
            reader.IsDBNull(7) ? null : reader.GetFieldValue<DateTimeOffset>(7),
            reader.IsDBNull(8) ? null : reader.GetFieldValue<DateTimeOffset>(8),
            reader.IsDBNull(9) ? null : reader.GetFieldValue<DateTimeOffset>(9),
            reader.IsDBNull(10) ? null : reader.GetGuid(10),
            reader.GetFieldValue<DateTimeOffset>(11));

    public static SprintResponse ToResponse(SprintRow row, TimeZoneInfo zone) =>
        new(
            row.Id,
            row.TeamId,
            row.Number,
            row.State,
            row.Origin,
            row.StartOn,
            row.EndOn,
            row.EndsAtUtc is null ? null : RequestTimeZone.ToZone(row.EndsAtUtc.Value, zone),
            row.StartedAtUtc is null ? null : RequestTimeZone.ToZone(row.StartedAtUtc.Value, zone),
            row.ClosedAtUtc is null ? null : RequestTimeZone.ToZone(row.ClosedAtUtc.Value, zone),
            row.ClosedBy,
            RequestTimeZone.ToZone(row.CreatedAtUtc, zone));

    public static object CreateAuditPayload(SprintRow row) =>
        new
        {
            number = row.Number,
            state = row.State,
            origin = row.Origin,
            startOn = SprintDates.FormatDate(row.StartOn),
            endOn = row.EndOn is null ? null : SprintDates.FormatDate(row.EndOn.Value),
            endsAt = row.EndsAtUtc?.UtcDateTime,
        };

    public static object UpdateAuditPayload(SprintRow row) =>
        new
        {
            startOn = SprintDates.FormatDate(row.StartOn),
            endOn = row.EndOn is null ? null : SprintDates.FormatDate(row.EndOn.Value),
            endsAt = row.EndsAtUtc?.UtcDateTime,
        };
}
