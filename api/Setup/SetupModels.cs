namespace Tablero.Api.Setup;

public sealed class SetupCompleteDto
{
    public string? SetupToken { get; set; }
    public string? Email { get; set; }
    public string? Password { get; set; }
    public string? BaseUrl { get; set; }
}
