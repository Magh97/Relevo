using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Tablero.Api.Audit;
using Tablero.Api.Cards;
using Tablero.Api.Security;
using Xunit;

namespace Tablero.Api.Tests;

public class OriginValidationTests
{
    private static IConfiguration BuildConfig(Dictionary<string, string?>? values = null) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(values ?? new Dictionary<string, string?>())
            .Build();

    private static async Task<(bool NextCalled, DefaultHttpContext Context, string Body)> InvokeAsync(
        string method,
        string path,
        string? origin,
        Dictionary<string, string?>? configValues = null)
    {
        var nextCalled = false;
        var middleware = new OriginValidationMiddleware(
            _ =>
            {
                nextCalled = true;
                return Task.CompletedTask;
            },
            BuildConfig(configValues));

        var context = new DefaultHttpContext();
        context.RequestServices = new ServiceCollection().AddLogging().BuildServiceProvider();
        context.Request.Method = method;
        context.Request.Path = path;
        if (origin is not null)
        {
            context.Request.Headers.Origin = origin;
        }

        context.Response.Body = new MemoryStream();
        await middleware.InvokeAsync(context);
        context.Response.Body.Position = 0;
        using var reader = new StreamReader(context.Response.Body, leaveOpen: true);
        var body = await reader.ReadToEndAsync();
        return (nextCalled, context, body);
    }

    [Theory]
    [InlineData("POST", "/api/auth/login")]
    [InlineData("PATCH", "/api/cards/00000000-0000-4000-8000-000000000001")]
    [InlineData("PUT", "/api/teams/t/global-categories/c")]
    [InlineData("DELETE", "/api/teams/t/invitations/i")]
    public void IsMutatingMethod_AndApiPath_RequireOriginValidation(string method, string path)
    {
        Assert.True(OriginValidationMiddleware.IsMutatingMethod(method));
        Assert.True(OriginValidationMiddleware.IsApiPath(new PathString(path)));
    }

    [Theory]
    [InlineData("GET", "/api/teams/t/board")]
    [InlineData("HEAD", "/api/me")]
    [InlineData("OPTIONS", "/api/auth/login")]
    public void SafeMethods_DoNotRequireOriginValidation(string method, string path)
    {
        Assert.False(OriginValidationMiddleware.IsMutatingMethod(method));
        Assert.False(OriginValidationMiddleware.IsMutatingMethod(method) && OriginValidationMiddleware.IsApiPath(new PathString(path)));
    }

    [Theory]
    [InlineData("http://localhost:8080", "http://localhost:8080", true)]
    [InlineData("http://localhost:8080/", "http://localhost:8080", true)]
    [InlineData("http://localhost:8080", "http://localhost:8080/", true)]
    [InlineData("https://evil.example", "http://localhost:8080", false)]
    [InlineData("http://localhost:8081", "http://localhost:8080", false)]
    [InlineData("null", "http://localhost:8080", false)]
    [InlineData(null, "http://localhost:8080", true)]
    [InlineData("", "http://localhost:8080", true)]
    [InlineData("   ", "http://localhost:8080", true)]
    public void IsOriginAllowed_ComparesNormalizedOriginAndAllowsAbsent(string? origin, string allowed, bool expected)
    {
        Assert.Equal(expected, OriginValidationMiddleware.IsOriginAllowed(origin, allowed));
    }

    [Fact]
    public void ResolveAllowedOrigin_UsesAllowedOriginThenPublicBaseUrlThenDefault()
    {
        Assert.Equal(
            "http://localhost:8080",
            OriginValidationMiddleware.ResolveAllowedOrigin(BuildConfig()));
        Assert.Equal(
            "https://tablero.example.com",
            OriginValidationMiddleware.ResolveAllowedOrigin(BuildConfig(new Dictionary<string, string?>
            {
                ["PUBLIC_BASE_URL"] = "https://tablero.example.com/app/",
            })));
        Assert.Equal(
            "https://override.example.com",
            OriginValidationMiddleware.ResolveAllowedOrigin(BuildConfig(new Dictionary<string, string?>
            {
                ["PUBLIC_BASE_URL"] = "https://tablero.example.com",
                ["ALLOWED_ORIGIN"] = "https://override.example.com/",
            })));
    }

    [Fact]
    public async Task PostWithMatchingOrigin_InvokesNext()
    {
        var (nextCalled, _, _) = await InvokeAsync("POST", "/api/auth/login", "http://localhost:8080");
        Assert.True(nextCalled);
    }

    [Fact]
    public async Task PostWithAbsentOrigin_InvokesNext()
    {
        var (nextCalled, _, _) = await InvokeAsync("POST", "/api/auth/login", null);
        Assert.True(nextCalled);
    }

    [Fact]
    public async Task PostWithEvilOrigin_Returns403ForbiddenOriginProblemJson()
    {
        var (nextCalled, context, body) = await InvokeAsync("POST", "/api/auth/login", "https://evil.example");

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, context.Response.StatusCode);
        Assert.Contains("application/problem+json", context.Response.ContentType);
        Assert.Contains("\"code\":\"FORBIDDEN_ORIGIN\"", body);
        Assert.Contains("\"status\":403", body);
    }

    [Fact]
    public async Task GetWithEvilOrigin_IsAllowed()
    {
        var (nextCalled, _, _) = await InvokeAsync("GET", "/api/me", "https://evil.example");
        Assert.True(nextCalled);
    }

    [Fact]
    public async Task PostOutsideApi_WithEvilOrigin_IsAllowed()
    {
        var (nextCalled, _, _) = await InvokeAsync("POST", "/other", "https://evil.example");
        Assert.True(nextCalled);
    }
}

public class AuthRateLimitRulesTests
{
    private static IConfiguration BuildConfig(string? value) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                [AuthRateLimits.PerMinuteConfigKey] = value,
            })
            .Build();

    [Theory]
    [InlineData("10", 10)]
    [InlineData("30", 30)]
    [InlineData("0", 0)]
    [InlineData(null, AuthRateLimits.DefaultPerMinute)]
    [InlineData("", AuthRateLimits.DefaultPerMinute)]
    [InlineData("-1", AuthRateLimits.DefaultPerMinute)]
    [InlineData("abc", AuthRateLimits.DefaultPerMinute)]
    public void ResolvePerMinute_ParsesEnvAndFallsBackToDefault(string? raw, int expected)
    {
        Assert.Equal(expected, AuthRateLimits.ResolvePerMinute(BuildConfig(raw)));
        Assert.True(AuthRateLimits.DefaultPerMinute >= 30);
    }

    [Theory]
    [InlineData(" Admin@Example.COM ", "admin@example.com")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void NormalizeEmail_TrimsAndLowercases(string? raw, string expected)
    {
        Assert.Equal(expected, AuthRateLimits.NormalizeEmail(raw));
    }

    [Fact]
    public void LoginPartitionKey_IsPerIpAndNormalizedEmail()
    {
        var key = AuthRateLimits.LoginPartitionKey("127.0.0.1", AuthRateLimits.NormalizeEmail(" Admin@Example.COM "));
        Assert.Equal("127.0.0.1|admin@example.com", key);
        Assert.NotEqual(key, AuthRateLimits.LoginPartitionKey("127.0.0.1", "other@example.com"));
        Assert.NotEqual(key, AuthRateLimits.LoginPartitionKey("10.0.0.2", "admin@example.com"));
    }

    [Fact]
    public void LoginPolicyNames_AreStable()
    {
        Assert.Equal("login", AuthRateLimits.LoginPolicy);
        Assert.Equal("invitation-accept", AuthRateLimits.AcceptPolicy);
        Assert.Equal("AUTH_RATE_LIMIT_PER_MINUTE", AuthRateLimits.PerMinuteConfigKey);
    }

    [Theory]
    [InlineData("{\"email\":\" Admin@Example.COM \"}", "admin@example.com")]
    [InlineData("{\"Email\":\"user@example.com\"}", "user@example.com")]
    [InlineData("{\"email\":\"\"}", "")]
    [InlineData("no-es-json", "")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void LoginEmailCaptureMiddleware_ExtractsNormalizedEmail(string? rawBody, string expected)
    {
        Assert.Equal(expected, LoginEmailCaptureMiddleware.ExtractNormalizedEmail(rawBody));
    }
}

public class CardTextLimitsTests
{
    [Fact]
    public void Description_AllowsNullAndUpTo4000Chars()
    {
        Assert.Equal(4000, CardRules.MaxDescriptionLength);
        Assert.Null(CardRules.DescriptionError(null));
        Assert.Null(CardRules.DescriptionError(string.Empty));
        Assert.Null(CardRules.DescriptionError(new string('x', 4000)));
        Assert.NotNull(CardRules.DescriptionError(new string('x', 4001)));
    }

    [Fact]
    public void BlockedReason_AllowsNullAndUpTo500Chars()
    {
        Assert.Equal(500, CardRules.MaxBlockedReasonLength);
        Assert.Null(CardRules.BlockedReasonError(null));
        Assert.Null(CardRules.BlockedReasonError(string.Empty));
        Assert.Null(CardRules.BlockedReasonError(new string('x', 500)));
        Assert.NotNull(CardRules.BlockedReasonError(new string('x', 501)));
    }
}

public class AuditQueryRulesTests
{
    [Theory]
    [InlineData(null, true)]
    [InlineData("", true)]
    [InlineData("abc", true)]
    [InlineData("100", true)]
    [InlineData("101", false)]
    public void EntityId_AllowsUpTo100Chars(string? value, bool expected)
    {
        var input = value is "100" ? new string('x', 100) : value is "101" ? new string('x', 101) : value;
        Assert.Equal(expected, AuditQueryRules.IsValidEntityIdLength(input));
    }

    [Theory]
    [InlineData(0, false)]
    [InlineData(-1, false)]
    [InlineData(1, true)]
    [InlineData(10000, true)]
    [InlineData(10001, false)]
    public void Page_IsBetween1And10000(int page, bool expected)
    {
        Assert.Equal(10000, AuditQueryRules.MaxPage);
        Assert.Equal(expected, AuditQueryRules.IsValidPage(page));
    }

    [Theory]
    [InlineData(1, true)]
    [InlineData(200, true)]
    [InlineData(201, false)]
    public void PageSize_IsBetween1And200(int pageSize, bool expected)
    {
        Assert.Equal(expected, AuditQueryRules.IsValidPageSize(pageSize));
    }
}
