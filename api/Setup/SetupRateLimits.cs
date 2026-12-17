using System.Globalization;
using System.Threading.RateLimiting;

namespace Tablero.Api.Setup;

/// <summary>
/// Política propia de rate limit para POST /api/setup/complete (por IP, 5/min por defecto).
/// Configurable con SETUP_RATE_LIMIT_PER_MINUTE; 0 desactiva.
/// </summary>
public static class SetupRateLimits
{
    public const int DefaultPerMinute = 5;
    public const string PerMinuteConfigKey = "SETUP_RATE_LIMIT_PER_MINUTE";
    public const string CompletePolicy = "setup-complete";

    public static int ResolvePerMinute(IConfiguration? configuration)
    {
        var raw = configuration?[PerMinuteConfigKey];
        if (int.TryParse(raw, NumberStyles.None, CultureInfo.InvariantCulture, out var parsed) && parsed >= 0)
        {
            return parsed;
        }

        return DefaultPerMinute;
    }

    public static RateLimitPartition<string> CreateCompletePartition(HttpContext context, int permitLimit)
    {
        if (permitLimit <= 0)
        {
            return RateLimitPartition.GetNoLimiter("disabled");
        }

        var key = context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = permitLimit,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
            AutoReplenishment = true,
        });
    }
}
