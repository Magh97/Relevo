namespace Tablero.Api.Admin;

public sealed class TeamCreateDto
{
    public string? Name { get; set; }
    public string? Timezone { get; set; }
}

public sealed class TeamUpdateDto
{
    public string? Name { get; set; }
    public string? Timezone { get; set; }
}

public sealed class LeadAssignDto
{
    public string? UserId { get; set; }
    public string? Kind { get; set; }
}

public sealed class UserCreateDto
{
    public string? Email { get; set; }
    public string? Password { get; set; }
    public bool? IsAdmin { get; set; }
}

public sealed class UserUpdateDto
{
    public bool? IsActive { get; set; }
}

public sealed class PasswordResetDto
{
    public string? NewPassword { get; set; }
}

public sealed record TeamResponse(Guid Id, string Name, string Timezone, DateTime CreatedAt);

public sealed record UserResponse(Guid Id, string Email, bool IsAdmin, bool IsActive, DateTime CreatedAt);

public sealed record MembershipResponse(Guid UserId, Guid TeamId, string Role, string? LeadKind);
