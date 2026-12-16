using System.Security.Cryptography;
using System.Text;

namespace Tablero.Api.Security;

/// <summary>
/// Token opaco de sesión: 32 bytes aleatorios en base64url (sin padding) que solo viaja
/// en la cookie; en la BD se guarda únicamente su SHA-256 en hexadecimal minúsculas.
/// </summary>
public static class SessionTokens
{
    public const int TokenBytes = 32;

    public static string Generate()
    {
        var bytes = RandomNumberGenerator.GetBytes(TokenBytes);
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    public static string Hash(string token)
    {
        ArgumentNullException.ThrowIfNull(token);
        var digest = SHA256.HashData(Encoding.UTF8.GetBytes(token));
        return Convert.ToHexString(digest).ToLowerInvariant();
    }
}
