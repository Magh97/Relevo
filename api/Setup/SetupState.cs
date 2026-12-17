using System.Security.Cryptography;
using System.Text;
using Tablero.Api.Security;

namespace Tablero.Api.Setup;

/// <summary>
/// Estado de instalación en memoria: espejo de instance_settings (fuente de verdad en BD)
/// y token de instalación (nunca se persiste ni se registra en auditoría).
/// </summary>
public sealed class SetupState
{
    public const string DefaultBaseUrl = "http://localhost:8080";
    public const string SetupTokenConfigKey = "SETUP_TOKEN";

    private readonly string _setupToken;
    private readonly byte[] _setupTokenDigest;
    private readonly bool _tokenFromEnvironment;
    private volatile bool _initialized;
    private volatile string? _baseUrl;

    public SetupState(IConfiguration configuration)
    {
        var configuredToken = configuration[SetupTokenConfigKey];
        if (!string.IsNullOrEmpty(configuredToken))
        {
            _setupToken = configuredToken;
            _tokenFromEnvironment = true;
        }
        else
        {
            _setupToken = SessionTokens.Generate();
            _tokenFromEnvironment = false;
        }

        _setupTokenDigest = SHA256.HashData(Encoding.UTF8.GetBytes(_setupToken));
    }

    public bool Initialized => _initialized;

    /// <summary>Valor guardado por el wizard; null si la instalación aún no lo fijó.</summary>
    public string? ConfiguredBaseUrl => _baseUrl;

    public bool TokenFromEnvironment => _tokenFromEnvironment;

    internal string SetupTokenForLog => _setupToken;

    public bool VerifyToken(string? provided)
    {
        if (string.IsNullOrEmpty(provided))
        {
            return false;
        }

        var providedDigest = SHA256.HashData(Encoding.UTF8.GetBytes(provided));
        return CryptographicOperations.FixedTimeEquals(_setupTokenDigest, providedDigest);
    }

    public string EffectiveBaseUrl(IConfiguration? configuration)
    {
        var configured = _baseUrl;
        if (!string.IsNullOrWhiteSpace(configured))
        {
            return configured.Trim().TrimEnd('/');
        }

        var fallback = configuration?["PUBLIC_BASE_URL"];
        if (!string.IsNullOrWhiteSpace(fallback))
        {
            return fallback.Trim().TrimEnd('/');
        }

        return DefaultBaseUrl;
    }

    public void ApplyLoadedState(bool initialized, string? baseUrl)
    {
        _initialized = initialized;
        _baseUrl = baseUrl;
    }

    public void MarkInitialized(string baseUrl)
    {
        _baseUrl = baseUrl;
        _initialized = true;
    }
}
