namespace Tablero.Api.Setup;

public static class SetupValidation
{
    public const int MaxBaseUrlLength = 200;
    public const int MinPasswordLength = 12;

    public static (string? Normalized, string? Error) NormalizeBaseUrl(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return (null, "La dirección de la instancia es obligatoria.");
        }

        var trimmed = raw.Trim();
        if (trimmed.Length > MaxBaseUrlLength)
        {
            return (null, $"La dirección de la instancia no puede superar {MaxBaseUrlLength} caracteres.");
        }

        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps)
            || string.IsNullOrEmpty(uri.Host))
        {
            return (null, "Debe ser una URL absoluta http o https.");
        }

        if (!string.IsNullOrEmpty(uri.UserInfo))
        {
            return (null, "La URL no puede incluir credenciales.");
        }

        if (trimmed.Contains('?') || !string.IsNullOrEmpty(uri.Query))
        {
            return (null, "La URL no puede incluir query.");
        }

        if (trimmed.Contains('#') || !string.IsNullOrEmpty(uri.Fragment))
        {
            return (null, "La URL no puede incluir fragmento.");
        }

        if (uri.AbsolutePath != "/")
        {
            return (null, "La URL no puede incluir una ruta.");
        }

        var normalized = $"{uri.Scheme.ToLowerInvariant()}://{uri.Authority.ToLowerInvariant()}";
        if (normalized.Length > MaxBaseUrlLength)
        {
            return (null, $"La dirección de la instancia no puede superar {MaxBaseUrlLength} caracteres.");
        }

        return (normalized, null);
    }
}
