using Tablero.Api.Admin;
using Tablero.Api.Errors;

namespace Tablero.Api.Sprints;

/// <summary>
/// Resuelve la zona horaria de salida de recursos de equipo: X-Timezone si viene en el request
/// (IANA válido) o la zona del equipo por defecto; los instantes se emiten con su offset.
/// </summary>
public static class RequestTimeZone
{
    public static (TimeZoneInfo? Zone, IResult? Error) Resolve(HttpContext httpContext, string teamTimeZone)
    {
        string timeZoneId = teamTimeZone;
        if (httpContext.Request.Headers.TryGetValue("X-Timezone", out var headerValues))
        {
            timeZoneId = headerValues.ToString().Trim();
            if (!AdminHelpers.IsTimeZoneValid(timeZoneId))
            {
                return (null, ApiProblems.Create(
                    StatusCodes.Status422UnprocessableEntity,
                    "INVALID_TIMEZONE",
                    "Zona horaria inválida",
                    "La cabecera X-Timezone debe ser un identificador IANA válido."));
            }
        }

        if (!TimeZoneInfo.TryFindSystemTimeZoneById(timeZoneId, out var zone))
        {
            zone = TimeZoneInfo.Utc;
        }

        return (zone, null);
    }

    public static DateTimeOffset ToZone(DateTimeOffset utcInstant, TimeZoneInfo zone)
    {
        var utc = utcInstant.ToUniversalTime();
        return utc.ToOffset(zone.GetUtcOffset(utc));
    }
}
