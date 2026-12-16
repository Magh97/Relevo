using Tablero.Api.Emulation;

namespace Tablero.Api.Auth;

/// <summary>
/// Resuelve el usuario actual a partir de la cookie tablero_session y lo deja en
/// HttpContext.Items para los endpoints. Si es admin, resuelve también su emulación abierta.
/// </summary>
public sealed class CurrentUserMiddleware
{
    private const string ItemKey = "Tablero.CurrentUser";
    private readonly RequestDelegate _next;

    public CurrentUserMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(HttpContext context, AuthService authService, EmulationService emulationService)
    {
        if (context.Request.Cookies.TryGetValue(SessionCookie.Name, out var token) && !string.IsNullOrEmpty(token))
        {
            var user = await authService.AuthenticateAsync(token, context.RequestAborted);
            if (user is not null)
            {
                context.Items[ItemKey] = user;
                if (user.IsAdmin)
                {
                    var emulation = await emulationService.GetOpenForAdminAsync(user.UserId, context.RequestAborted);
                    if (emulation is not null)
                    {
                        EmulationContext.Set(context, emulation);
                    }
                }
            }
        }

        await _next(context);
    }

    public static AuthUser? GetCurrentUser(HttpContext context) =>
        context.Items.TryGetValue(ItemKey, out var value) ? value as AuthUser : null;
}
