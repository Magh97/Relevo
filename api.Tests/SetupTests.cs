using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using Tablero.Api.Auth;
using Tablero.Api.Security;
using Tablero.Api.Setup;
using Xunit;

namespace Tablero.Api.Tests;

internal static class SetupTestHelpers
{
    public static IConfiguration BuildConfig(Dictionary<string, string?>? values = null) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(values ?? new Dictionary<string, string?>())
            .Build();

    public static SetupState CreateState(string? setupToken = null, string? publicBaseUrl = null)
    {
        var values = new Dictionary<string, string?>();
        if (setupToken is not null)
        {
            values[SetupState.SetupTokenConfigKey] = setupToken;
        }

        if (publicBaseUrl is not null)
        {
            values["PUBLIC_BASE_URL"] = publicBaseUrl;
        }

        return new SetupState(BuildConfig(values));
    }

    public static async Task<(int Status, string Body, IHeaderDictionary Headers)> ExecuteResultAsync(IResult result)
    {
        var context = new DefaultHttpContext
        {
            RequestServices = new ServiceCollection().AddLogging().BuildServiceProvider(),
        };
        context.Response.Body = new MemoryStream();
        await result.ExecuteAsync(context);
        context.Response.Body.Position = 0;
        using var reader = new StreamReader(context.Response.Body, leaveOpen: true);
        var body = await reader.ReadToEndAsync();
        return (context.Response.StatusCode, body, context.Response.Headers);
    }

    public static async Task<SetupService> CreateServiceAsync(
        NpgsqlDataSource dataSource,
        SetupState state,
        CancellationToken cancellationToken = default)
    {
        var service = new SetupService(
            dataSource,
            new Argon2idPasswordHasher(),
            state,
            NullLogger<SetupService>.Instance);
        await service.InitializeAtStartupAsync(cancellationToken);
        return service;
    }
}

public class SetupValidationTests
{
    [Theory]
    [InlineData("https://relevo.example.com", "https://relevo.example.com")]
    [InlineData("https://relevo.example.com/", "https://relevo.example.com")]
    [InlineData("  HTTP://LocalHost:8080/  ", "http://localhost:8080")]
    [InlineData("https://relevo.example.com:8443/", "https://relevo.example.com:8443")]
    public void NormalizeBaseUrl_AcceptsHttpHttpsAndRemovesTrailingSlash(string raw, string expected)
    {
        var (normalized, error) = SetupValidation.NormalizeBaseUrl(raw);

        Assert.Null(error);
        Assert.Equal(expected, normalized);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("relevo.example.com")]
    [InlineData("ftp://relevo.example.com")]
    [InlineData("https://usuario:clave@relevo.example.com")]
    [InlineData("https://relevo.example.com?x=1")]
    [InlineData("https://relevo.example.com/#inicio")]
    [InlineData("https://relevo.example.com/app")]
    public void NormalizeBaseUrl_RejectsInvalidUrls(string? raw)
    {
        var (normalized, error) = SetupValidation.NormalizeBaseUrl(raw);

        Assert.Null(normalized);
        Assert.NotNull(error);
    }

    [Fact]
    public void NormalizeBaseUrl_RejectsMoreThan200Chars()
    {
        var raw = "https://" + new string('a', 190) + ".example.com";
        Assert.True(raw.Length > 200);

        var (normalized, error) = SetupValidation.NormalizeBaseUrl(raw);

        Assert.Null(normalized);
        Assert.NotNull(error);
    }
}

public class SetupStateTests
{
    [Fact]
    public void GeneratedToken_HasAtLeast128BitsAndVerifiesInConstantTime()
    {
        var first = SetupTestHelpers.CreateState();
        var second = SetupTestHelpers.CreateState();

        Assert.False(first.TokenFromEnvironment);
        Assert.True(first.VerifyToken(first.SetupTokenForLog));
        Assert.False(first.VerifyToken(null));
        Assert.False(first.VerifyToken(""));
        Assert.False(first.VerifyToken("otro-token"));
        Assert.False(first.VerifyToken(second.SetupTokenForLog));
        Assert.True(first.SetupTokenForLog.Length >= 22);
    }

    [Fact]
    public void EnvironmentToken_IsUsedAndNotMarkedAsGenerated()
    {
        var state = SetupTestHelpers.CreateState("token-fijo-de-instalacion");

        Assert.True(state.TokenFromEnvironment);
        Assert.True(state.VerifyToken("token-fijo-de-instalacion"));
        Assert.False(state.VerifyToken("otro"));
    }

    [Fact]
    public void EffectiveBaseUrl_UsesConfiguredBaseUrlThenPublicBaseUrlThenDefault()
    {
        var config = SetupTestHelpers.BuildConfig(new Dictionary<string, string?>
        {
            ["PUBLIC_BASE_URL"] = "https://legacy.example.com/",
        });
        var state = SetupTestHelpers.CreateState();

        Assert.Equal("https://legacy.example.com", state.EffectiveBaseUrl(config));
        Assert.Equal(SetupState.DefaultBaseUrl, state.EffectiveBaseUrl(SetupTestHelpers.BuildConfig()));

        state.MarkInitialized("https://relevo.example.com/");
        Assert.Equal("https://relevo.example.com", state.EffectiveBaseUrl(config));
        Assert.True(state.Initialized);
    }

    [Fact]
    public async Task OriginValidation_UsesConfiguredBaseUrlWhenPresent()
    {
        var config = SetupTestHelpers.BuildConfig(new Dictionary<string, string?>
        {
            ["PUBLIC_BASE_URL"] = "https://legacy.example.com",
        });
        var state = SetupTestHelpers.CreateState();
        state.ApplyLoadedState(true, "https://nuevo.example.com");

        var provider = new ServiceCollection().AddLogging().AddSingleton(state).BuildServiceProvider();
        var nextCalled = false;
        var middleware = new OriginValidationMiddleware(
            _ =>
            {
                nextCalled = true;
                return Task.CompletedTask;
            },
            config);

        async Task<int> InvokeAsync(string origin)
        {
            nextCalled = false;
            var context = new DefaultHttpContext { RequestServices = provider };
            context.Request.Method = "POST";
            context.Request.Path = "/api/auth/login";
            context.Request.Headers.Origin = origin;
            context.Response.Body = new MemoryStream();
            await middleware.InvokeAsync(context);
            return context.Response.StatusCode;
        }

        Assert.Equal(StatusCodes.Status200OK, await InvokeAsync("https://nuevo.example.com"));
        Assert.True(nextCalled);

        Assert.Equal(StatusCodes.Status403Forbidden, await InvokeAsync("https://legacy.example.com"));
        Assert.False(nextCalled);
    }
}

public class SetupOriginValidationTests
{
    private const string SetupToken = "token-setup-origin-123";
    private const string AdminEmail = "admin@example.com";
    private const string AdminPassword = "PasswordSegura123!";
    private const string SetupCompletePath = "/api/setup/complete";

    private static async Task<(int Status, string Body, bool NextCalled)> InvokeMiddlewareAsync(
        SetupState state,
        string method,
        string path,
        string scheme,
        string host,
        string? origin)
    {
        var config = SetupTestHelpers.BuildConfig();
        using var provider = new ServiceCollection()
            .AddLogging()
            .AddSingleton(state)
            .BuildServiceProvider();
        await using var dataSource = NpgsqlDataSource.Create(
            "Host=127.0.0.1;Port=1;Database=none;Username=none;Password=none;Timeout=1");
        var service = new SetupService(
            dataSource,
            new Argon2idPasswordHasher(),
            state,
            NullLogger<SetupService>.Instance);

        var nextCalled = false;
        var middleware = new OriginValidationMiddleware(async context =>
        {
            nextCalled = true;
            var result = await service.CompleteAsync(
                context,
                new SetupCompleteDto
                {
                    SetupToken = "token-incorrecto",
                    Email = AdminEmail,
                    Password = AdminPassword,
                    BaseUrl = "http://localhost:9091",
                },
                CancellationToken.None);
            await result.ExecuteAsync(context);
        }, config);

        var context = new DefaultHttpContext { RequestServices = provider };
        context.Request.Method = method;
        context.Request.Path = path;
        context.Request.Scheme = scheme;
        context.Request.Host = new HostString(host);
        if (origin is not null)
        {
            context.Request.Headers.Origin = origin;
        }

        context.Response.Body = new MemoryStream();
        await middleware.InvokeAsync(context);
        context.Response.Body.Position = 0;
        using var reader = new StreamReader(context.Response.Body, leaveOpen: true);
        var body = await reader.ReadToEndAsync();
        return (context.Response.StatusCode, body, nextCalled);
    }

    private static Task<(int Status, string Body, bool NextCalled)> InvokeSetupCompleteAsync(
        SetupState state,
        string scheme,
        string host,
        string? origin) =>
        InvokeMiddlewareAsync(state, "POST", SetupCompletePath, scheme, host, origin);

    [Fact]
    public async Task PendingInstance_SameOriginOnNonDefaultPort_ReachesTokenValidation()
    {
        var state = SetupTestHelpers.CreateState(SetupToken);

        var (status, body, nextCalled) = await InvokeSetupCompleteAsync(
            state, "http", "localhost:9091", "http://localhost:9091");

        Assert.True(nextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, status);
        Assert.Contains("\"code\":\"SETUP_TOKEN_INVALID\"", body);
        Assert.DoesNotContain("FORBIDDEN_ORIGIN", body);
    }

    [Fact]
    public async Task PendingInstance_CrossOriginOnNonDefaultPort_IsRejected()
    {
        var state = SetupTestHelpers.CreateState(SetupToken);

        var (status, body, nextCalled) = await InvokeSetupCompleteAsync(
            state, "http", "localhost:9091", "http://evil.example");

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, status);
        Assert.Contains("\"code\":\"FORBIDDEN_ORIGIN\"", body);
    }

    [Fact]
    public async Task PendingInstance_AbsentOrigin_IsStillAllowed()
    {
        var state = SetupTestHelpers.CreateState(SetupToken);

        var (status, body, nextCalled) = await InvokeSetupCompleteAsync(
            state, "http", "localhost:9091", null);

        Assert.True(nextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, status);
        Assert.Contains("\"code\":\"SETUP_TOKEN_INVALID\"", body);
    }

    [Theory]
    [InlineData("http", "localhost:9091", "http://localhost:9091")]
    [InlineData("HTTP", "LOCALHOST:80", "http://localhost")]
    [InlineData("https", "Example.COM:443", "https://example.com:443")]
    [InlineData("https", "LAN-HOST:8443", "https://lan-host:8443")]
    [InlineData("http", "[::1]:9091", "http://[::1]:9091")]
    public async Task PendingInstance_NormalizesSchemeHostCaseAndDefaultPorts(
        string scheme,
        string host,
        string origin)
    {
        var state = SetupTestHelpers.CreateState(SetupToken);

        var (status, body, nextCalled) = await InvokeSetupCompleteAsync(state, scheme, host, origin);

        Assert.True(nextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, status);
        Assert.Contains("\"code\":\"SETUP_TOKEN_INVALID\"", body);
    }

    [Fact]
    public async Task PendingInstance_OtherEndpoints_KeepConfiguredOriginRule()
    {
        var state = SetupTestHelpers.CreateState(SetupToken);

        var (status, body, nextCalled) = await InvokeMiddlewareAsync(
            state, "POST", "/api/auth/login", "http", "localhost:9091", "http://localhost:9091");

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, status);
        Assert.Contains("\"code\":\"FORBIDDEN_ORIGIN\"", body);
    }

    [Fact]
    public async Task InitializedInstance_KeepsConfiguredBaseUrlOriginRule()
    {
        var state = SetupTestHelpers.CreateState(SetupToken);
        state.ApplyLoadedState(true, "https://relevo.example.com");

        var rejected = await InvokeSetupCompleteAsync(
            state, "http", "localhost:9091", "http://localhost:9091");
        Assert.False(rejected.NextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, rejected.Status);
        Assert.Contains("\"code\":\"FORBIDDEN_ORIGIN\"", rejected.Body);

        var allowed = await InvokeSetupCompleteAsync(
            state, "https", "relevo.example.com", "https://relevo.example.com");
        Assert.True(allowed.NextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, allowed.Status);
        Assert.Contains("\"code\":\"SETUP_TOKEN_INVALID\"", allowed.Body);
    }

    [Theory]
    [InlineData("http", "localhost:9091", "http://localhost:9091")]
    [InlineData("HTTPS", "LocalHost:443", "https://localhost")]
    [InlineData("http", "localhost:80", "http://localhost")]
    [InlineData("http", "[::1]:9091", "http://[::1]:9091")]
    [InlineData("http", "localhost:9091/path", null)]
    [InlineData("http", "localhost:9091?x=1", null)]
    [InlineData("http", "user@localhost", null)]
    [InlineData("ftp", "localhost", null)]
    [InlineData("", "localhost", null)]
    [InlineData("http", "", null)]
    public void ResolveRequestOrigin_NormalizesAndRejectsPathQueryOrInvalidScheme(
        string scheme,
        string host,
        string? expected)
    {
        Assert.Equal(expected, OriginValidationMiddleware.ResolveRequestOrigin(scheme, host));
    }
}

public class SetupRequiredMiddlewareTests
{
    private static async Task<(bool NextCalled, int Status, string Body, string? ContentType)> InvokeAsync(
        SetupState state,
        string method,
        string path)
    {
        var nextCalled = false;
        var middleware = new SetupRequiredMiddleware(_ =>
        {
            nextCalled = true;
            return Task.CompletedTask;
        });
        var context = new DefaultHttpContext
        {
            RequestServices = new ServiceCollection().AddLogging().BuildServiceProvider(),
        };
        context.Request.Method = method;
        context.Request.Path = path;
        context.Response.Body = new MemoryStream();

        await middleware.InvokeAsync(context, state);
        context.Response.Body.Position = 0;
        using var reader = new StreamReader(context.Response.Body, leaveOpen: true);
        var body = await reader.ReadToEndAsync();
        return (nextCalled, context.Response.StatusCode, body, context.Response.ContentType);
    }

    [Theory]
    [InlineData("GET", "/api/me")]
    [InlineData("POST", "/api/auth/login")]
    [InlineData("GET", "/api/admin/users")]
    [InlineData("GET", "/api/invitations/abc")]
    public async Task PendingInstance_BlocksBusinessEndpointsWithSetupRequired(string method, string path)
    {
        var state = SetupTestHelpers.CreateState();

        var (nextCalled, status, body, contentType) = await InvokeAsync(state, method, path);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status409Conflict, status);
        Assert.Contains("application/problem+json", contentType);
        Assert.Contains("\"code\":\"SETUP_REQUIRED\"", body);
        Assert.Contains("\"status\":409", body);
    }

    [Theory]
    [InlineData("GET", "/api/health")]
    [InlineData("GET", "/api/setup/status")]
    [InlineData("POST", "/api/setup/complete")]
    [InlineData("OPTIONS", "/api/me")]
    [InlineData("GET", "/")]
    [InlineData("GET", "/sitio/")]
    [InlineData("GET", "/assets/app.js")]
    public async Task PendingInstance_AllowsHealthSetupOptionsAndNonApiPaths(string method, string path)
    {
        var state = SetupTestHelpers.CreateState();

        var (nextCalled, status, _, _) = await InvokeAsync(state, method, path);

        Assert.True(nextCalled);
        Assert.Equal(StatusCodes.Status200OK, status);
    }

    [Fact]
    public async Task InitializedInstance_DoesNotBlockBusinessEndpoints()
    {
        var state = SetupTestHelpers.CreateState();
        state.ApplyLoadedState(true, "https://relevo.example.com");

        var (nextCalled, _, _, _) = await InvokeAsync(state, "GET", "/api/me");

        Assert.True(nextCalled);
    }

    [Fact]
    public async Task PendingInstance_PublicInvitationEndpoint_ReturnsSetupRequiredWithoutCallingNext()
    {
        var state = SetupTestHelpers.CreateState();
        const string path = "/api/invitations/token-ficticio-p40";

        var (nextCalled, status, body, contentType) = await InvokeAsync(state, "GET", path);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status409Conflict, status);
        Assert.Contains("application/problem+json", contentType);
        Assert.Contains("\"code\":\"SETUP_REQUIRED\"", body);
        Assert.Contains("\"status\":409", body);
        Assert.False(state.Initialized);
        Assert.Null(state.ConfiguredBaseUrl);

        state.ApplyLoadedState(true, "https://relevo.example.com");
        var (nextCalledInitialized, statusInitialized, _, contentTypeInitialized) =
            await InvokeAsync(state, "GET", path);

        Assert.True(nextCalledInitialized);
        Assert.NotEqual(StatusCodes.Status409Conflict, statusInitialized);
        Assert.DoesNotContain("application/problem+json", contentTypeInitialized ?? string.Empty);
    }
}

public class SetupRateLimitRulesTests
{
    private static IConfiguration BuildConfig(string? value) =>
        SetupTestHelpers.BuildConfig(new Dictionary<string, string?>
        {
            [SetupRateLimits.PerMinuteConfigKey] = value,
        });

    [Theory]
    [InlineData("5", 5)]
    [InlineData("3", 3)]
    [InlineData("0", 0)]
    [InlineData(null, SetupRateLimits.DefaultPerMinute)]
    [InlineData("", SetupRateLimits.DefaultPerMinute)]
    [InlineData("-1", SetupRateLimits.DefaultPerMinute)]
    [InlineData("abc", SetupRateLimits.DefaultPerMinute)]
    public void ResolvePerMinute_ParsesEnvAndFallsBackToDefault(string? raw, int expected)
    {
        Assert.Equal(expected, SetupRateLimits.ResolvePerMinute(BuildConfig(raw)));
        Assert.Equal(5, SetupRateLimits.DefaultPerMinute);
    }

    [Fact]
    public void PolicyNames_AreStable()
    {
        Assert.Equal("setup-complete", SetupRateLimits.CompletePolicy);
        Assert.Equal("SETUP_RATE_LIMIT_PER_MINUTE", SetupRateLimits.PerMinuteConfigKey);
    }
}

public class AdminSeederConfigTests
{
    private static AdminSeeder CreateSeeder(Dictionary<string, string?> values)
    {
        var dataSource = NpgsqlDataSource.Create(
            "Host=127.0.0.1;Port=1;Database=none;Username=none;Password=none;Timeout=1");
        return new AdminSeeder(
            dataSource,
            new Argon2idPasswordHasher(),
            SetupTestHelpers.BuildConfig(values),
            NullLogger<AdminSeeder>.Instance);
    }

    [Fact]
    public async Task BothAdminEnvVarsMissing_DoesNotThrowAndSkipsSeeder()
    {
        var seeder = CreateSeeder(new Dictionary<string, string?>());
        await seeder.SeedAsync();
    }

    [Fact]
    public async Task EmailWithoutPassword_ThrowsClearConfigurationError()
    {
        var seeder = CreateSeeder(new Dictionary<string, string?>
        {
            ["ADMIN_EMAIL"] = "admin@example.com",
        });

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => seeder.SeedAsync());
        Assert.Contains("ADMIN_PASSWORD", ex.Message);
    }

    [Fact]
    public async Task PasswordWithoutEmail_ThrowsClearConfigurationError()
    {
        var seeder = CreateSeeder(new Dictionary<string, string?>
        {
            ["ADMIN_PASSWORD"] = "admin-dev-password",
        });

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => seeder.SeedAsync());
        Assert.Contains("ADMIN_EMAIL", ex.Message);
    }
}

internal sealed class SetupTestDatabase : IAsyncDisposable
{
    private readonly string _adminConnectionString;
    private readonly string _databaseName;

    public string ConnectionString { get; }
    public NpgsqlDataSource DataSource { get; }

    private SetupTestDatabase(string adminConnectionString, string databaseName, string connectionString)
    {
        _adminConnectionString = adminConnectionString;
        _databaseName = databaseName;
        ConnectionString = connectionString;
        DataSource = NpgsqlDataSource.Create(connectionString);
    }

    public static async Task<SetupTestDatabase> CreateAsync()
    {
        var adminConnectionString = Environment.GetEnvironmentVariable("TABLERO_TEST_DB_CONNECTION");
        if (string.IsNullOrWhiteSpace(adminConnectionString))
        {
            throw new InvalidOperationException("TABLERO_TEST_DB_CONNECTION no está definido.");
        }

        var databaseName = "tablero_setup_test_" + Guid.NewGuid().ToString("N");
        var builder = new NpgsqlConnectionStringBuilder(adminConnectionString)
        {
            Pooling = false,
        };

        await using (var admin = new NpgsqlConnection(builder.ConnectionString))
        {
            await admin.OpenAsync();
            await using var create = new NpgsqlCommand($"CREATE DATABASE \"{databaseName}\"", admin);
            await create.ExecuteNonQueryAsync();
        }

        var testBuilder = new NpgsqlConnectionStringBuilder(adminConnectionString)
        {
            Database = databaseName,
            Pooling = false,
        };
        return new SetupTestDatabase(builder.ConnectionString, databaseName, testBuilder.ConnectionString);
    }

    public async Task ApplyMigrationsAsync(params string[] fileNames)
    {
        var directory = AppContext.BaseDirectory;
        while (directory is not null && !Directory.Exists(Path.Combine(directory, "db", "migrations")))
        {
            directory = Directory.GetParent(directory)?.FullName;
        }

        if (directory is null)
        {
            throw new InvalidOperationException("No se encontró db/migrations desde el directorio de pruebas.");
        }

        var migrationsDir = Path.Combine(directory, "db", "migrations");
        var toApply = fileNames.Length > 0
            ? fileNames
            : Directory.GetFiles(migrationsDir, "*.sql")
                .Select(Path.GetFileName)
                .Where(name => name is not null)
                .Select(name => name!)
                .OrderBy(name => name, StringComparer.Ordinal)
                .ToArray();

        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        foreach (var fileName in toApply)
        {
            var sql = await File.ReadAllTextAsync(Path.Combine(migrationsDir, fileName));
            await using var command = new NpgsqlCommand(sql, connection);
            await command.ExecuteNonQueryAsync();
        }
    }

    public async Task<long> CountAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        return Convert.ToInt64(await command.ExecuteScalarAsync());
    }

    public async Task<string?> ScalarStringAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        var value = await command.ExecuteScalarAsync();
        return value is null or DBNull ? null : value.ToString();
    }

    public async Task ExecuteAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }

    public async ValueTask DisposeAsync()
    {
        await DataSource.DisposeAsync();
        await using var admin = new NpgsqlConnection(_adminConnectionString);
        await admin.OpenAsync();
        await using var drop = new NpgsqlCommand(
            $"DROP DATABASE IF EXISTS \"{_databaseName}\" WITH (FORCE)", admin);
        await drop.ExecuteNonQueryAsync();
    }
}

public class SetupIntegrationTests
{
    private const string SetupToken = "clave-instalacion-integracion-123";
    private const string AdminEmail = "Admin.Setup@Example.COM";
    private const string AdminPassword = "PasswordSegura123!";
    private const string BaseUrl = "https://relevo.example.com/";

    private static bool HasTestDatabase => !string.IsNullOrWhiteSpace(
        Environment.GetEnvironmentVariable("TABLERO_TEST_DB_CONNECTION"));

    private static async Task<(SetupTestDatabase Database, SetupService Service, SetupState State)> CreatePendingAsync()
    {
        var database = await SetupTestDatabase.CreateAsync();
        await database.ApplyMigrationsAsync();
        var state = SetupTestHelpers.CreateState(SetupToken);
        var service = await SetupTestHelpers.CreateServiceAsync(database.DataSource, state);
        return (database, service, state);
    }

    [Fact]
    public async Task SetupStatus_ReturnsRealPendingAndInitializedState()
    {
        if (!HasTestDatabase)
        {
            return;
        }

        await using var database = await SetupTestDatabase.CreateAsync();
        await database.ApplyMigrationsAsync();
        var state = SetupTestHelpers.CreateState(SetupToken);
        var service = await SetupTestHelpers.CreateServiceAsync(database.DataSource, state);

        var pendingContext = new DefaultHttpContext();
        var pending = await service.GetStatusAsync(pendingContext, CancellationToken.None);
        var pendingResult = await ExecuteResultViaContextAsync(pending, pendingContext);
        Assert.Equal(StatusCodes.Status200OK, pendingResult.Status);
        Assert.Equal("{\"initialized\":false}", pendingResult.Body);
        Assert.Equal("no-store", pendingContext.Response.Headers.CacheControl.ToString());

        var complete = await service.CompleteAsync(
            new DefaultHttpContext(),
            new SetupCompleteDto
            {
                SetupToken = SetupToken,
                Email = AdminEmail,
                Password = AdminPassword,
                BaseUrl = BaseUrl,
            },
            CancellationToken.None);
        var completeResult = await SetupTestHelpers.ExecuteResultAsync(complete);
        Assert.Equal(StatusCodes.Status201Created, completeResult.Status);

        var initializedContext = new DefaultHttpContext();
        var initialized = await service.GetStatusAsync(initializedContext, CancellationToken.None);
        var initializedResult = await ExecuteResultViaContextAsync(initialized, initializedContext);
        Assert.Equal("{\"initialized\":true}", initializedResult.Body);
        Assert.Equal("no-store", initializedContext.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task Complete_RejectsTokenValidationEmailAndThenSucceedsAndCloses()
    {
        if (!HasTestDatabase)
        {
            return;
        }

        var (database, service, state) = await CreatePendingAsync();
        await using var _ = database;

        var absentToken = await SetupTestHelpers.ExecuteResultAsync(await service.CompleteAsync(
            new DefaultHttpContext(),
            new SetupCompleteDto
            {
                SetupToken = null,
                Email = AdminEmail,
                Password = AdminPassword,
                BaseUrl = BaseUrl,
            },
            CancellationToken.None));
        Assert.Equal(StatusCodes.Status403Forbidden, absentToken.Status);
        Assert.Contains("application/problem+json", absentToken.Headers.ContentType.ToString());
        Assert.Contains("\"code\":\"SETUP_TOKEN_INVALID\"", absentToken.Body);

        var wrongToken = await SetupTestHelpers.ExecuteResultAsync(await service.CompleteAsync(
            new DefaultHttpContext(),
            new SetupCompleteDto
            {
                SetupToken = "token-incorrecto",
                Email = AdminEmail,
                Password = AdminPassword,
                BaseUrl = BaseUrl,
            },
            CancellationToken.None));
        Assert.Equal(StatusCodes.Status403Forbidden, wrongToken.Status);
        Assert.Contains("\"code\":\"SETUP_TOKEN_INVALID\"", wrongToken.Body);
        Assert.Equal(0, await database.CountAsync("SELECT count(*) FROM users"));

        var invalid = await SetupTestHelpers.ExecuteResultAsync(await service.CompleteAsync(
            new DefaultHttpContext(),
            new SetupCompleteDto
            {
                SetupToken = SetupToken,
                Email = "no-es-email",
                Password = "corta",
                BaseUrl = "https://relevo.example.com/app?x=1",
            },
            CancellationToken.None));
        Assert.Equal(StatusCodes.Status422UnprocessableEntity, invalid.Status);
        Assert.Contains("\"field\":\"email\"", invalid.Body);
        Assert.Contains("\"field\":\"password\"", invalid.Body);
        Assert.Contains("\"field\":\"baseUrl\"", invalid.Body);
        Assert.Equal(0, await database.CountAsync("SELECT count(*) FROM users"));
        Assert.Equal(0, await database.CountAsync("SELECT count(*) FROM audit_log"));

        var success = await service.CompleteAsync(
            new DefaultHttpContext(),
            new SetupCompleteDto
            {
                SetupToken = SetupToken,
                Email = AdminEmail,
                Password = AdminPassword,
                BaseUrl = BaseUrl,
            },
            CancellationToken.None);
        var successResult = await SetupTestHelpers.ExecuteResultAsync(success);
        Assert.Equal(StatusCodes.Status201Created, successResult.Status);
        Assert.Equal("{\"ok\":true}", successResult.Body);
        Assert.False(successResult.Headers.ContainsKey("Set-Cookie"));

        Assert.Equal(1, await database.CountAsync("SELECT count(*) FROM users"));
        Assert.Equal(1, await database.CountAsync(
            "SELECT count(*) FROM users WHERE email = 'admin.setup@example.com' AND is_admin = true AND is_active = true"));
        Assert.Equal(1, await database.CountAsync(
            "SELECT count(*) FROM users WHERE password_hash LIKE '$argon2id$%'"));
        Assert.Equal(0, await database.CountAsync("SELECT count(*) FROM memberships"));
        Assert.Equal(
            "https://relevo.example.com",
            await database.ScalarStringAsync("SELECT base_url FROM instance_settings WHERE id = 1"));
        Assert.Equal(
            "true",
            await database.ScalarStringAsync("SELECT (setup_completed_at IS NOT NULL)::text FROM instance_settings WHERE id = 1"));
        Assert.True(state.Initialized);
        Assert.Equal("https://relevo.example.com", state.EffectiveBaseUrl(SetupTestHelpers.BuildConfig()));

        Assert.Equal(2, await database.CountAsync("SELECT count(*) FROM audit_log"));
        Assert.Equal(1, await database.CountAsync(
            "SELECT count(*) FROM audit_log WHERE actor_kind = 'system' AND actor_user_id IS NULL " +
            "AND entity = 'user' AND action = 'create' AND after->>'email' = 'admin.setup@example.com' " +
            "AND after->>'isAdmin' = 'true' AND NOT (after ? 'password_hash') AND NOT (after ? 'passwordHash')"));
        Assert.Equal(1, await database.CountAsync(
            "SELECT count(*) FROM audit_log WHERE actor_kind = 'system' AND entity = 'instance_settings' " +
            "AND action = 'update' AND after->>'baseUrl' = 'https://relevo.example.com' " +
            "AND after->>'setupCompleted' = 'true' AND NOT (after ? 'setupToken') AND NOT (after ? 'password')"));

        var second = await SetupTestHelpers.ExecuteResultAsync(await service.CompleteAsync(
            new DefaultHttpContext(),
            new SetupCompleteDto
            {
                SetupToken = SetupToken,
                Email = "otro@example.com",
                Password = AdminPassword,
                BaseUrl = "https://otro.example.com",
            },
            CancellationToken.None));
        Assert.Equal(StatusCodes.Status409Conflict, second.Status);
        Assert.Contains("\"code\":\"SETUP_ALREADY_COMPLETED\"", second.Body);
        Assert.Equal(1, await database.CountAsync("SELECT count(*) FROM users"));
        Assert.Equal(2, await database.CountAsync("SELECT count(*) FROM audit_log"));
    }

    [Fact]
    public async Task Complete_FromNonDefaultOrigin_AllowsOwnOriginRejectsEvilAndClosesAfterInit()
    {
        if (!HasTestDatabase)
        {
            return;
        }

        var (database, service, state) = await CreatePendingAsync();
        await using var _ = database;
        const string completedBaseUrl = "https://relevo.example.com";

        async Task<(int Status, string Body, bool NextCalled)> InvokeAsync(
            string scheme,
            string host,
            string origin,
            string token,
            string baseUrl)
        {
            using var provider = new ServiceCollection().AddLogging().AddSingleton(state).BuildServiceProvider();
            var nextCalled = false;
            var middleware = new OriginValidationMiddleware(async context =>
            {
                nextCalled = true;
                var result = await service.CompleteAsync(
                    context,
                    new SetupCompleteDto
                    {
                        SetupToken = token,
                        Email = AdminEmail,
                        Password = AdminPassword,
                        BaseUrl = baseUrl,
                    },
                    CancellationToken.None);
                await result.ExecuteAsync(context);
            }, SetupTestHelpers.BuildConfig());

            var context = new DefaultHttpContext { RequestServices = provider };
            context.Request.Method = "POST";
            context.Request.Path = "/api/setup/complete";
            context.Request.Scheme = scheme;
            context.Request.Host = new HostString(host);
            context.Request.Headers.Origin = origin;
            context.Response.Body = new MemoryStream();
            await middleware.InvokeAsync(context);
            context.Response.Body.Position = 0;
            using var reader = new StreamReader(context.Response.Body, leaveOpen: true);
            return (context.Response.StatusCode, await reader.ReadToEndAsync(), nextCalled);
        }

        var wrongToken = await InvokeAsync(
            "http", "localhost:9091", "http://localhost:9091", "token-incorrecto", completedBaseUrl);
        Assert.True(wrongToken.NextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, wrongToken.Status);
        Assert.Contains("\"code\":\"SETUP_TOKEN_INVALID\"", wrongToken.Body);
        Assert.DoesNotContain("FORBIDDEN_ORIGIN", wrongToken.Body);

        var evil = await InvokeAsync(
            "http", "localhost:9091", "http://evil.example", SetupToken, completedBaseUrl);
        Assert.False(evil.NextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, evil.Status);
        Assert.Contains("\"code\":\"FORBIDDEN_ORIGIN\"", evil.Body);
        Assert.Equal(0, await database.CountAsync("SELECT count(*) FROM users"));

        var success = await InvokeAsync(
            "http", "localhost:9091", "http://localhost:9091", SetupToken, completedBaseUrl);
        Assert.True(success.NextCalled);
        Assert.Equal(StatusCodes.Status201Created, success.Status);
        Assert.Equal("{\"ok\":true}", success.Body);
        Assert.True(state.Initialized);
        Assert.Equal(1, await database.CountAsync(
            "SELECT count(*) FROM users WHERE email = 'admin.setup@example.com' AND is_admin = true AND is_active = true"));
        Assert.Equal(
            "true",
            await database.ScalarStringAsync(
                "SELECT (setup_completed_at IS NOT NULL)::text FROM instance_settings WHERE id = 1"));
        Assert.Equal(
            completedBaseUrl,
            await database.ScalarStringAsync("SELECT base_url FROM instance_settings WHERE id = 1"));

        var initializedNonConfiguredOrigin = await InvokeAsync(
            "http", "localhost:9091", "http://localhost:9091", SetupToken, completedBaseUrl);
        Assert.False(initializedNonConfiguredOrigin.NextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, initializedNonConfiguredOrigin.Status);
        Assert.Contains("\"code\":\"FORBIDDEN_ORIGIN\"", initializedNonConfiguredOrigin.Body);

        var initializedConfiguredOrigin = await InvokeAsync(
            "https", "relevo.example.com", "https://relevo.example.com", SetupToken, completedBaseUrl);
        Assert.True(initializedConfiguredOrigin.NextCalled);
        Assert.Equal(StatusCodes.Status409Conflict, initializedConfiguredOrigin.Status);
        Assert.Contains("\"code\":\"SETUP_ALREADY_COMPLETED\"", initializedConfiguredOrigin.Body);
    }

    [Fact]
    public async Task Complete_ReturnsConflictWhenEmailOrAdminAlreadyExists()
    {
        if (!HasTestDatabase)
        {
            return;
        }

        await using (var database = await SetupTestDatabase.CreateAsync())
        {
            await database.ApplyMigrationsAsync();
            await database.ExecuteAsync(
                "INSERT INTO users (email, password_hash, is_admin, is_active) " +
                "VALUES ('existente@example.com', 'xc', false, true)");
            var state = SetupTestHelpers.CreateState(SetupToken);
            var service = await SetupTestHelpers.CreateServiceAsync(database.DataSource, state);

            var result = await SetupTestHelpers.ExecuteResultAsync(await service.CompleteAsync(
                new DefaultHttpContext(),
                new SetupCompleteDto
                {
                    SetupToken = SetupToken,
                    Email = "existente@example.com",
                    Password = AdminPassword,
                    BaseUrl = BaseUrl,
                },
                CancellationToken.None));

            Assert.Equal(StatusCodes.Status409Conflict, result.Status);
            Assert.Contains("\"code\":\"EMAIL_ALREADY_EXISTS\"", result.Body);
        }

        await using (var database = await SetupTestDatabase.CreateAsync())
        {
            await database.ApplyMigrationsAsync();
            await database.ExecuteAsync(
                "INSERT INTO users (email, password_hash, is_admin, is_active) " +
                "VALUES ('adminprevio@example.com', 'xc', true, true)");
            var state = SetupTestHelpers.CreateState(SetupToken);
            var service = await SetupTestHelpers.CreateServiceAsync(database.DataSource, state);

            var result = await SetupTestHelpers.ExecuteResultAsync(await service.CompleteAsync(
                new DefaultHttpContext(),
                new SetupCompleteDto
                {
                    SetupToken = SetupToken,
                    Email = "nuevo@example.com",
                    Password = AdminPassword,
                    BaseUrl = BaseUrl,
                },
                CancellationToken.None));

            Assert.Equal(StatusCodes.Status409Conflict, result.Status);
            Assert.Contains("\"code\":\"SETUP_ALREADY_COMPLETED\"", result.Body);
        }
    }

    [Fact]
    public async Task Complete_ConcurrentRequests_OneWinsAndOtherGets409()
    {
        if (!HasTestDatabase)
        {
            return;
        }

        var (database, service, _) = await CreatePendingAsync();
        await using var _ = database;

        var first = service.CompleteAsync(
            new DefaultHttpContext(),
            new SetupCompleteDto
            {
                SetupToken = SetupToken,
                Email = "primero@example.com",
                Password = AdminPassword,
                BaseUrl = "https://primero.example.com",
            },
            CancellationToken.None);
        var second = service.CompleteAsync(
            new DefaultHttpContext(),
            new SetupCompleteDto
            {
                SetupToken = SetupToken,
                Email = "segundo@example.com",
                Password = AdminPassword,
                BaseUrl = "https://segundo.example.com",
            },
            CancellationToken.None);

        var results = await Task.WhenAll(first, second);
        var executed = new List<(int Status, string Body)>();
        foreach (var result in results)
        {
            var executedResult = await SetupTestHelpers.ExecuteResultAsync(result);
            executed.Add((executedResult.Status, executedResult.Body));
        }

        Assert.Equal(1, executed.Count(r => r.Status == StatusCodes.Status201Created));
        Assert.Equal(1, executed.Count(r =>
            r.Status == StatusCodes.Status409Conflict && r.Body.Contains("\"code\":\"SETUP_ALREADY_COMPLETED\"")));
        Assert.Equal(1, await database.CountAsync("SELECT count(*) FROM users"));
        Assert.Equal(1, await database.CountAsync("SELECT count(*) FROM users WHERE is_admin = true"));
    }

    [Fact]
    public async Task AdminSeeder_NoEnvLeavesPending_EnvCreatesAdminAndMarksCompleted_Idempotent()
    {
        if (!HasTestDatabase)
        {
            return;
        }

        await using var database = await SetupTestDatabase.CreateAsync();
        await database.ApplyMigrationsAsync();

        var noEnvSeeder = new AdminSeeder(
            database.DataSource,
            new Argon2idPasswordHasher(),
            SetupTestHelpers.BuildConfig(),
            NullLogger<AdminSeeder>.Instance);
        await noEnvSeeder.SeedAsync();
        Assert.Equal(0, await database.CountAsync("SELECT count(*) FROM users"));
        Assert.Equal(
            "true",
            await database.ScalarStringAsync("SELECT (setup_completed_at IS NULL)::text FROM instance_settings WHERE id = 1"));

        var envSeeder = new AdminSeeder(
            database.DataSource,
            new Argon2idPasswordHasher(),
            SetupTestHelpers.BuildConfig(new Dictionary<string, string?>
            {
                ["ADMIN_EMAIL"] = "Admin@Example.com ",
                ["ADMIN_PASSWORD"] = "admin-dev-password",
            }),
            NullLogger<AdminSeeder>.Instance);
        await envSeeder.SeedAsync();
        Assert.Equal(1, await database.CountAsync("SELECT count(*) FROM users WHERE email = 'admin@example.com' AND is_admin = true"));
        Assert.Equal(
            "true",
            await database.ScalarStringAsync("SELECT (setup_completed_at IS NOT NULL)::text FROM instance_settings WHERE id = 1"));

        var hashBefore = await database.ScalarStringAsync("SELECT password_hash FROM users WHERE email = 'admin@example.com'");
        await envSeeder.SeedAsync();
        Assert.Equal(1, await database.CountAsync("SELECT count(*) FROM users"));
        Assert.Equal(hashBefore, await database.ScalarStringAsync("SELECT password_hash FROM users WHERE email = 'admin@example.com'"));
        Assert.Equal(1, await database.CountAsync("SELECT count(*) FROM audit_log WHERE entity = 'user' AND action = 'create'"));
    }

    [Fact]
    public async Task AdminSeeder_ExistingAdminMarksCompletedWithoutDuplicating()
    {
        if (!HasTestDatabase)
        {
            return;
        }

        await using var database = await SetupTestDatabase.CreateAsync();
        await database.ApplyMigrationsAsync();
        await database.ExecuteAsync(
            "INSERT INTO users (email, password_hash, is_admin, is_active) " +
            "VALUES ('admin@example.com', 'hash-previo', true, true)");

        var seeder = new AdminSeeder(
            database.DataSource,
            new Argon2idPasswordHasher(),
            SetupTestHelpers.BuildConfig(new Dictionary<string, string?>
            {
                ["ADMIN_EMAIL"] = "admin@example.com",
                ["ADMIN_PASSWORD"] = "admin-dev-password",
            }),
            NullLogger<AdminSeeder>.Instance);
        await seeder.SeedAsync();

        Assert.Equal(1, await database.CountAsync("SELECT count(*) FROM users"));
        Assert.Equal("hash-previo", await database.ScalarStringAsync("SELECT password_hash FROM users WHERE email = 'admin@example.com'"));
        Assert.Equal(
            "true",
            await database.ScalarStringAsync("SELECT (setup_completed_at IS NOT NULL)::text FROM instance_settings WHERE id = 1"));
    }

    [Fact]
    public async Task Migration0004_InfersCompletedWithAdmin_IsIdempotent_AndFreshStaysPending()
    {
        if (!HasTestDatabase)
        {
            return;
        }

        string[] baseMigrations =
        [
            "0001_schema.sql",
            "0002_lead_designation.sql",
            "0003_card_text_limits.sql",
        ];

        await using (var fresh = await SetupTestDatabase.CreateAsync())
        {
            await fresh.ApplyMigrationsAsync(baseMigrations);
            await fresh.ApplyMigrationsAsync("0004_instance_settings.sql");

            Assert.Equal(
                "true",
                await fresh.ScalarStringAsync("SELECT (setup_completed_at IS NULL)::text FROM instance_settings WHERE id = 1"));
        }

        await using (var legacy = await SetupTestDatabase.CreateAsync())
        {
            await legacy.ApplyMigrationsAsync(baseMigrations);
            await legacy.ExecuteAsync(
                "INSERT INTO users (email, password_hash, is_admin, is_active) " +
                "VALUES ('legacy@example.com', 'xc', true, true)");

            await legacy.ApplyMigrationsAsync("0004_instance_settings.sql");
            var completedAt = await legacy.ScalarStringAsync(
                "SELECT setup_completed_at::text FROM instance_settings WHERE id = 1");
            Assert.NotNull(completedAt);

            await legacy.ApplyMigrationsAsync("0004_instance_settings.sql");
            Assert.Equal(
                completedAt,
                await legacy.ScalarStringAsync("SELECT setup_completed_at::text FROM instance_settings WHERE id = 1"));
            Assert.Equal(1, await legacy.CountAsync("SELECT count(*) FROM instance_settings"));

            await using var connection = new NpgsqlConnection(legacy.ConnectionString);
            await connection.OpenAsync();
            await using var insert = new NpgsqlCommand(
                "INSERT INTO audit_log (actor_kind, entity, entity_id, action, after) " +
                "VALUES ('system', 'instance_settings', '1', 'update', '{\"baseUrl\":\"https://x.example.com\"}'::jsonb)",
                connection);
            await insert.ExecuteNonQueryAsync();
        }
    }

    private static async Task<(int Status, string Body)> ExecuteResultViaContextAsync(IResult result, HttpContext context)
    {
        context.RequestServices ??= new ServiceCollection().AddLogging().BuildServiceProvider();
        context.Response.Body = new MemoryStream();
        await result.ExecuteAsync(context);
        context.Response.Body.Position = 0;
        using var reader = new StreamReader(context.Response.Body, leaveOpen: true);
        return (context.Response.StatusCode, await reader.ReadToEndAsync());
    }
}
