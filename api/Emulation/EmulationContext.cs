using Tablero.Api.Auth;

namespace Tablero.Api.Emulation;

/// <summary>Emulación abierta del admin autenticado, resuelta por CurrentUserMiddleware.</summary>
public static class EmulationContext
{
    internal const string ItemKey = "Tablero.OpenEmulation";

    public static EmulationSessionResponse? GetOpen(HttpContext context) =>
        context.Items.TryGetValue(ItemKey, out var value) ? value as EmulationSessionResponse : null;

    public static void Set(HttpContext context, EmulationSessionResponse emulation) =>
        context.Items[ItemKey] = emulation;

    /// <summary>
    /// Usuario efectivo para las lecturas emuladas (board, sprints, card): si el admin tiene
    /// emulación abierta se usa el usuario objetivo; si no, el usuario actual.
    /// </summary>
    public static AuthUser? ResolveEffectiveUser(HttpContext context, bool allowEmulation)
    {
        var user = CurrentUserMiddleware.GetCurrentUser(context);
        if (user is null)
        {
            return null;
        }

        if (!allowEmulation || !user.IsAdmin)
        {
            return user;
        }

        var emulation = GetOpen(context);
        return emulation is null
            ? user
            : new AuthUser(Guid.Empty, emulation.TargetUserId, emulation.TargetEmail, false);
    }
}
