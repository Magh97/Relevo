using System.Text.RegularExpressions;
using Tablero.Api.Auth;
using Tablero.Api.Errors;

namespace Tablero.Api.Emulation;

/// <summary>
/// Con una emulación abierta, toda petición mutante responde 403 EMULATION_READ_ONLY
/// salvo DELETE /api/admin/emulations/{id} (cerrar la propia) y POST /api/auth/logout.
/// Se ejecuta antes de permisos y validaciones de los endpoints.
/// </summary>
public sealed class EmulationGuardMiddleware
{
    private static readonly Regex OwnEmulationDelete = new(
        @"^/api/admin/emulations/[^/]+/?$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private readonly RequestDelegate _next;

    public EmulationGuardMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public static bool IsAllowedDuringEmulation(string method, string path)
    {
        var isMutating = HttpMethods.IsPost(method)
            || HttpMethods.IsPatch(method)
            || HttpMethods.IsPut(method)
            || HttpMethods.IsDelete(method);
        if (!isMutating)
        {
            return true;
        }

        if (HttpMethods.IsPost(method)
            && path.Equals("/api/auth/logout", StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        return HttpMethods.IsDelete(method) && OwnEmulationDelete.IsMatch(path);
    }

    public async Task InvokeAsync(HttpContext context)
    {
        var user = CurrentUserMiddleware.GetCurrentUser(context);
        if (user is null || !user.IsAdmin || EmulationContext.GetOpen(context) is null)
        {
            await _next(context);
            return;
        }

        var method = context.Request.Method;
        var path = context.Request.Path.Value ?? string.Empty;
        if (IsAllowedDuringEmulation(method, path))
        {
            await _next(context);
            return;
        }

        var result = ApiProblems.Create(
            StatusCodes.Status403Forbidden,
            "EMULATION_READ_ONLY",
            "Emulación de solo lectura",
            "Durante una emulación solo se permiten lecturas, cerrar la emulación o cerrar sesión.");
        await result.ExecuteAsync(context);
    }
}
