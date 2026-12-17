using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;

namespace Tablero.Api.Security;

/// <summary>
/// M3: políticas de rate limit para login y aceptación de invitaciones.
/// Configurable con AUTH_RATE_LIMIT_PER_MINUTE (default 30; 0 desactiva).
/// El default 30 evita romper los smokes (varios logins del mismo admin y accepts
/// por minuto desde 127.0.0.1) y a la vez mitiga fuerza bruta por cuenta/IP.
/// </summary>
public static class AuthRateLimits
{
    public const int DefaultPerMinute = 30;
    public const string PerMinuteConfigKey = "AUTH_RATE_LIMIT_PER_MINUTE";
    public const string LoginPolicy = "login";
    public const string AcceptPolicy = "invitation-accept";
    public const string LoginEmailItemKey = "Auth.LoginEmail";

    public static int ResolvePerMinute(IConfiguration? configuration)
    {
        var raw = configuration?[PerMinuteConfigKey];
        if (int.TryParse(raw, NumberStyles.None, CultureInfo.InvariantCulture, out var parsed) && parsed >= 0)
        {
            return parsed;
        }

        return DefaultPerMinute;
    }

    public static string ClientIp(HttpContext context) =>
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    public static string NormalizeEmail(string? email) =>
        string.IsNullOrWhiteSpace(email) ? string.Empty : email.Trim().ToLowerInvariant();

    public static string LoginPartitionKey(string clientIp, string? normalizedEmail) =>
        $"{clientIp}|{normalizedEmail ?? string.Empty}";

    public static RateLimitPartition<string> CreateLoginPartition(HttpContext context, int permitLimit)
    {
        if (permitLimit <= 0)
        {
            return RateLimitPartition.GetNoLimiter("disabled");
        }

        var email = context.Items[LoginEmailItemKey] as string ?? string.Empty;
        var key = LoginPartitionKey(ClientIp(context), email);
        return RateLimitPartition.GetFixedWindowLimiter(key, _ => NewOptions(permitLimit));
    }

    public static RateLimitPartition<string> CreateAcceptPartition(HttpContext context, int permitLimit)
    {
        if (permitLimit <= 0)
        {
            return RateLimitPartition.GetNoLimiter("disabled");
        }

        var key = ClientIp(context);
        return RateLimitPartition.GetFixedWindowLimiter(key, _ => NewOptions(permitLimit));
    }

    private static FixedWindowRateLimiterOptions NewOptions(int permitLimit) => new()
    {
        PermitLimit = permitLimit,
        Window = TimeSpan.FromMinutes(1),
        QueueLimit = 0,
        AutoReplenishment = true,
    };
}

/// <summary>
/// Captura el email normalizado del cuerpo de POST /api/auth/login (con buffering para
/// que el endpoint lo vuelva a leer) y lo guarda en HttpContext.Items para la política de rate limit.
/// </summary>
public sealed class LoginEmailCaptureMiddleware
{
    public const string LoginPath = "/api/auth/login";

    private readonly RequestDelegate _next;

    public LoginEmailCaptureMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public static string ExtractNormalizedEmail(string? rawBody)
    {
        if (string.IsNullOrWhiteSpace(rawBody))
        {
            return string.Empty;
        }

        try
        {
            using var document = JsonDocument.Parse(rawBody);
            if (document.RootElement.ValueKind != JsonValueKind.Object)
            {
                return string.Empty;
            }

            foreach (var property in document.RootElement.EnumerateObject())
            {
                if (property.Name.Equals("email", StringComparison.OrdinalIgnoreCase)
                    && property.Value.ValueKind == JsonValueKind.String)
                {
                    return AuthRateLimits.NormalizeEmail(property.Value.GetString());
                }
            }
        }
        catch (JsonException)
        {
            // Cuerpo inválido: el endpoint responderá 422; la partición queda sólo por IP.
        }

        return string.Empty;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        if (!HttpMethods.IsPost(context.Request.Method)
            || !context.Request.Path.Equals(LoginPath, StringComparison.OrdinalIgnoreCase))
        {
            await _next(context);
            return;
        }

        context.Request.EnableBuffering();
        using (var reader = new StreamReader(
            context.Request.Body,
            Encoding.UTF8,
            detectEncodingFromByteOrderMarks: false,
            bufferSize: 1024,
            leaveOpen: true))
        {
            var rawBody = await reader.ReadToEndAsync(context.RequestAborted);
            context.Request.Body.Position = 0;
            context.Items[AuthRateLimits.LoginEmailItemKey] = ExtractNormalizedEmail(rawBody);
        }

        await _next(context);
    }
}
