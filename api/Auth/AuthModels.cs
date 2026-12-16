using Tablero.Api.Emulation;

namespace Tablero.Api.Auth;

public sealed class LoginRequestDto
{
    public string? Email { get; set; }
    public string? Password { get; set; }
}

public sealed record MembershipInfo(Guid TeamId, string TeamName, string Timezone, string Role);

public sealed record MeResponse(
    Guid Id,
    string Email,
    bool IsAdmin,
    IReadOnlyList<MembershipInfo> Memberships,
    EmulationSessionResponse? Emulation);

/// <summary>Usuario autenticado a partir de la cookie de sesión.</summary>
public sealed record AuthUser(Guid SessionId, Guid UserId, string Email, bool IsAdmin);

public static class AuthValidation
{
    public static bool IsValidEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email) || email.Length > 320 || email.Any(char.IsWhiteSpace))
        {
            return false;
        }

        return System.Net.Mail.MailAddress.TryCreate(email, out var address)
            && string.Equals(address.Address, email, StringComparison.OrdinalIgnoreCase)
            && address.Host.Contains('.');
    }
}
