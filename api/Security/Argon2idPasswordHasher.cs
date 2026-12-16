using System.Security.Cryptography;
using System.Text;
using Konscious.Security.Cryptography;

namespace Tablero.Api.Security;

/// <summary>
/// Argon2id (RFC 9106) con salida en formato PHC:
/// <c>$argon2id$v=19$m=65536,t=3,p=1$&lt;salt-b64&gt;$&lt;hash-b64&gt;</c>
/// (base64 estándar sin padding).
/// Parámetros: memoria 65536 KiB (64 MiB), 3 iteraciones, paralelismo 1,
/// sal de 16 bytes y hash de 32 bytes.
/// </summary>
public sealed class Argon2idPasswordHasher
{
    public const int MemorySizeKib = 65536;
    public const int Iterations = 3;
    public const int DegreeOfParallelism = 1;
    public const int SaltSize = 16;
    public const int HashSize = 32;

    private const int Version = 19;
    private const int MinMemoryKib = 8;
    private const int MaxMemoryKib = 1024 * 1024;
    private const int MinIterations = 1;
    private const int MaxIterations = 20;
    private const int MinParallelism = 1;
    private const int MaxParallelism = 16;

    public string Hash(string password)
    {
        ArgumentNullException.ThrowIfNull(password);

        var salt = RandomNumberGenerator.GetBytes(SaltSize);
        var hash = Compute(password, salt, MemorySizeKib, Iterations, DegreeOfParallelism, HashSize);

        return $"$argon2id$v={Version}$m={MemorySizeKib},t={Iterations},p={DegreeOfParallelism}${ToBase64NoPadding(salt)}${ToBase64NoPadding(hash)}";
    }

    public bool Verify(string? encodedHash, string? password)
    {
        if (string.IsNullOrEmpty(encodedHash) || string.IsNullOrEmpty(password))
        {
            return false;
        }

        if (!TryParse(encodedHash, out var salt, out var expectedHash, out var memoryKib, out var iterations, out var parallelism))
        {
            return false;
        }

        var computed = Compute(password, salt, memoryKib, iterations, parallelism, expectedHash.Length);
        return CryptographicOperations.FixedTimeEquals(computed, expectedHash);
    }

    private static byte[] Compute(string password, byte[] salt, int memoryKib, int iterations, int parallelism, int hashLength)
    {
        var passwordBytes = Encoding.UTF8.GetBytes(password);
        try
        {
            using var argon2 = new Argon2id(passwordBytes)
            {
                Salt = salt,
                MemorySize = memoryKib,
                Iterations = iterations,
                DegreeOfParallelism = parallelism,
            };
            return argon2.GetBytes(hashLength);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(passwordBytes);
        }
    }

    private static bool TryParse(
        string encodedHash,
        out byte[] salt,
        out byte[] expectedHash,
        out int memoryKib,
        out int iterations,
        out int parallelism)
    {
        salt = [];
        expectedHash = [];
        memoryKib = 0;
        iterations = 0;
        parallelism = 0;

        var parts = encodedHash.Split('$');
        // "", "argon2id", "v=19", "m=...,t=...,p=...", salt, hash
        if (parts.Length != 6 || parts[0].Length != 0 || parts[1] != "argon2id" || parts[2] != $"v={Version}")
        {
            return false;
        }

        foreach (var parameter in parts[3].Split(','))
        {
            var kv = parameter.Split('=');
            if (kv.Length != 2 || !int.TryParse(kv[1], out var value))
            {
                return false;
            }

            switch (kv[0])
            {
                case "m":
                    memoryKib = value;
                    break;
                case "t":
                    iterations = value;
                    break;
                case "p":
                    parallelism = value;
                    break;
                default:
                    return false;
            }
        }

        if (memoryKib < MinMemoryKib || memoryKib > MaxMemoryKib
            || iterations < MinIterations || iterations > MaxIterations
            || parallelism < MinParallelism || parallelism > MaxParallelism)
        {
            return false;
        }

        if (!TryFromBase64NoPadding(parts[4], out salt) || !TryFromBase64NoPadding(parts[5], out expectedHash))
        {
            return false;
        }

        return salt.Length >= 8 && salt.Length <= 64 && expectedHash.Length >= 16 && expectedHash.Length <= 64;
    }

    private static string ToBase64NoPadding(byte[] data) => Convert.ToBase64String(data).TrimEnd('=');

    private static bool TryFromBase64NoPadding(string value, out byte[] data)
    {
        data = [];
        if (value.Length == 0 || value.Contains('='))
        {
            return false;
        }

        var padded = value.Length % 4 == 0 ? value : value + new string('=', 4 - (value.Length % 4));
        try
        {
            data = Convert.FromBase64String(padded);
            return true;
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
