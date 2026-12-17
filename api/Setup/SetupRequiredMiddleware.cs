using Tablero.Api.Errors;
using Tablero.Api.Security;

namespace Tablero.Api.Setup;

/// <summary>
/// Guardia de instalación pendiente: mientras setup_completed_at IS NULL, todo /api/*
/// salvo /api/health, /api/setup/status y /api/setup/complete responde 409 SETUP_REQUIRED.
/// No interfiere con OPTIONS ni con rutas fuera de /api.
/// </summary>
public sealed class SetupRequiredMiddleware
{
    private readonly RequestDelegate _next;

    public SetupRequiredMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public static bool IsAllowedDuringSetup(string method, string path)
    {
        if (HttpMethods.IsOptions(method))
        {
            return true;
        }

        return path.Equals("/api/health", StringComparison.OrdinalIgnoreCase)
            || path.Equals("/api/setup/status", StringComparison.OrdinalIgnoreCase)
            || path.Equals("/api/setup/complete", StringComparison.OrdinalIgnoreCase);
    }

    public async Task InvokeAsync(HttpContext context, SetupState setupState)
    {
        if (setupState.Initialized
            || !OriginValidationMiddleware.IsApiPath(context.Request.Path)
            || IsAllowedDuringSetup(context.Request.Method, context.Request.Path.Value ?? string.Empty))
        {
            await _next(context);
            return;
        }

        var result = ApiProblems.Create(
            StatusCodes.Status409Conflict,
            "SETUP_REQUIRED",
            "Instalación pendiente",
            "La instancia aún no está configurada.");
        await result.ExecuteAsync(context);
    }
}
