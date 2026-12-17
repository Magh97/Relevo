using Tablero.Api.Errors;
using Tablero.Api.Setup;

namespace Tablero.Api.Security;

/// <summary>
/// M1: valida la cabecera Origin en peticiones mutantes a /api/*.
/// Si Origin está presente y no coincide con el origen público (ALLOWED_ORIGIN o PUBLIC_BASE_URL;
/// por defecto http://localhost:8080) responde 403 FORBIDDEN_ORIGIN. Ausente se permite para
/// clientes no-navegador (los navegadores envían Origin en métodos no seguros).
/// Mientras la instancia está pendiente de setup, POST /api/setup/complete admite como origen
/// permitido el de la propia petición ({Scheme}://{Host}, ya procesado por UseForwardedHeaders),
/// porque todavía no existe base_url guardada y la página puede servirse por LAN/VPS/puerto no-8080.
/// </summary>
public sealed class OriginValidationMiddleware
{
    public const string DefaultAllowedOrigin = "http://localhost:8080";
    public const string SetupCompletePath = "/api/setup/complete";

    private readonly RequestDelegate _next;
    private readonly string _allowedOrigin;

    public OriginValidationMiddleware(RequestDelegate next, IConfiguration configuration)
    {
        _next = next;
        _allowedOrigin = ResolveAllowedOrigin(configuration);
    }

    public static string ResolveAllowedOrigin(IConfiguration? configuration)
    {
        var configured = configuration?["ALLOWED_ORIGIN"];
        if (string.IsNullOrWhiteSpace(configured))
        {
            configured = configuration?["PUBLIC_BASE_URL"];
        }

        return NormalizeOrigin(configured) ?? DefaultAllowedOrigin;
    }

    public static string? NormalizeOrigin(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var trimmed = raw.Trim().TrimEnd('/');
        if (Uri.TryCreate(trimmed, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
        {
            var scheme = uri.Scheme.ToLowerInvariant();
            var host = uri.GetComponents(UriComponents.Host, UriFormat.UriEscaped).ToLowerInvariant();
            var port = uri.Port;
            var isDefaultPort = (scheme == Uri.UriSchemeHttp && port == 80)
                || (scheme == Uri.UriSchemeHttps && port == 443);
            return isDefaultPort ? $"{scheme}://{host}" : $"{scheme}://{host}:{port}";
        }

        return trimmed.ToLowerInvariant();
    }

    /// <summary>
    /// Origen de la propia petición para comparar contra Origin durante el setup pendiente.
    /// Rechaza valores de host con path/query/fragmento/credenciales y normaliza puertos por defecto.
    /// </summary>
    public static string? ResolveRequestOrigin(string? scheme, string? host)
    {
        if (string.IsNullOrWhiteSpace(scheme) || string.IsNullOrWhiteSpace(host))
        {
            return null;
        }

        var normalizedScheme = scheme.Trim().ToLowerInvariant();
        if (normalizedScheme != Uri.UriSchemeHttp && normalizedScheme != Uri.UriSchemeHttps)
        {
            return null;
        }

        var normalizedHost = host.Trim();
        if (normalizedHost.Length == 0 || normalizedHost.IndexOfAny(['/', '\\', '?', '#', '@']) >= 0)
        {
            return null;
        }

        var raw = $"{normalizedScheme}://{normalizedHost}";
        if (!Uri.TryCreate(raw, UriKind.Absolute, out var uri)
            || uri.AbsolutePath != "/"
            || uri.Query.Length > 0
            || uri.Fragment.Length > 0
            || uri.UserInfo.Length > 0
            || uri.Host.Length == 0)
        {
            return null;
        }

        return NormalizeOrigin(raw);
    }

    public static bool IsSetupCompletePath(PathString path) =>
        path.HasValue && string.Equals(path.Value, SetupCompletePath, StringComparison.OrdinalIgnoreCase);

    public static bool IsMutatingMethod(string method) =>
        HttpMethods.IsPost(method)
        || HttpMethods.IsPatch(method)
        || HttpMethods.IsPut(method)
        || HttpMethods.IsDelete(method);

    public static bool IsApiPath(PathString path)
    {
        if (!path.HasValue)
        {
            return false;
        }

        var value = path.Value!;
        return value.Equals("/api", StringComparison.OrdinalIgnoreCase)
            || value.StartsWith("/api/", StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsOriginAllowed(string? origin, string allowedOrigin)
    {
        if (string.IsNullOrWhiteSpace(origin))
        {
            return true;
        }

        return string.Equals(NormalizeOrigin(origin), NormalizeOrigin(allowedOrigin), StringComparison.OrdinalIgnoreCase);
    }

    public async Task InvokeAsync(HttpContext context)
    {
        if (!IsMutatingMethod(context.Request.Method) || !IsApiPath(context.Request.Path))
        {
            await _next(context);
            return;
        }

        var setupState = context.RequestServices?.GetService(typeof(SetupState)) as SetupState;
        var allowedOrigin = _allowedOrigin;
        var pendingSetupComplete = setupState is { Initialized: false }
            && HttpMethods.IsPost(context.Request.Method)
            && IsSetupCompletePath(context.Request.Path);
        if (pendingSetupComplete)
        {
            var requestOrigin = ResolveRequestOrigin(context.Request.Scheme, context.Request.Host.Value);
            if (requestOrigin is not null)
            {
                allowedOrigin = requestOrigin;
            }
        }
        else if (setupState?.ConfiguredBaseUrl is { Length: > 0 } configuredBaseUrl)
        {
            allowedOrigin = NormalizeOrigin(configuredBaseUrl) ?? _allowedOrigin;
        }

        var origin = context.Request.Headers.Origin.ToString();
        if (!IsOriginAllowed(origin, allowedOrigin))
        {
            var result = ApiProblems.Create(
                StatusCodes.Status403Forbidden,
                "FORBIDDEN_ORIGIN",
                "Origen no permitido",
                "La cabecera Origin no coincide con el origen público configurado.");
            await result.ExecuteAsync(context);
            return;
        }

        await _next(context);
    }
}
