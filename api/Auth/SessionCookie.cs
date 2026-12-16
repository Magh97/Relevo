namespace Tablero.Api.Auth;

/// <summary>Construye la cabecera Set-Cookie de la sesión con los atributos del contrato.</summary>
public static class SessionCookie
{
    public const string Name = "tablero_session";
    public const string CookiePath = "/";

    public static string BuildAuthCookie(string token, bool secure)
    {
        var cookie = $"{Name}={token}; HttpOnly; SameSite=Lax; Path={CookiePath}";
        return secure ? cookie + "; Secure" : cookie;
    }

    public static string BuildExpiredCookie(bool secure)
    {
        var cookie = $"{Name}=; HttpOnly; SameSite=Lax; Path={CookiePath}; Max-Age=0";
        return secure ? cookie + "; Secure" : cookie;
    }
}
