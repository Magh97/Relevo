using Tablero.Api.Errors;
using Tablero.Api.Setup;

namespace Tablero.Api.Security;

/// <summary>
/// M1: valida la cabecera Origin en peticiones mutantes a /api/*.
/// Si Origin está presente y no coincide con el origen público (ALLOWED_ORIGIN o PUBLIC_BASE_URL;
/// por defecto http://localhost:8080) responde 403 FORBIDDEN_ORIGIN. Ausente se permite para
/// clientes no-navegador (los navegadores envían Origin en métodos no seguros).
/// </summary>
public sealed class OriginValidationMiddleware
{
    public const string DefaultAllowedOrigin = "http://localhost:8080";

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
            return $"{uri.Scheme.ToLowerInvariant()}://{uri.Authority.ToLowerInvariant()}";
        }

        return trimmed.ToLowerInvariant();
    }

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
        if (setupState?.ConfiguredBaseUrl is { Length: > 0 } configuredBaseUrl)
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
