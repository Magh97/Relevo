namespace Tablero.Api.Invitations;

public sealed class InvitationCreateDto
{
    public string? Email { get; set; }
}

public sealed class InvitationAcceptDto
{
    public string? Password { get; set; }
}

public sealed record InvitationResponse(
    Guid Id,
    Guid TeamId,
    string Email,
    string Status,
    DateTime ExpiresAt,
    DateTime CreatedAt,
    DateTime? AcceptedAt,
    DateTime? RevokedAt);

public sealed record InvitationCreatedResponse(InvitationResponse Invitation, string InviteUrl);

public sealed record InvitationPublicResponse(
    string Email,
    string TeamName,
    string Status,
    DateTime ExpiresAt,
    bool AccountExists,
    bool AlreadyMember);
