using Tablero.Api.Errors;

namespace Tablero.Api.Setup;

internal static class SetupEndpoints
{
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/setup/status", GetStatusAsync);
        app.MapPost("/api/setup/complete", CompleteAsync)
            .RequireRateLimiting(SetupRateLimits.CompletePolicy);
    }

    private static Task<IResult> GetStatusAsync(
        HttpContext httpContext,
        SetupService setupService,
        CancellationToken cancellationToken) =>
        setupService.GetStatusAsync(httpContext, cancellationToken);

    private static async Task<IResult> CompleteAsync(
        HttpContext httpContext,
        SetupService setupService,
        CancellationToken cancellationToken)
    {
        var (dto, bodyError) = await ApiJson.ReadBodyAsync<SetupCompleteDto>(httpContext);
        if (bodyError is not null)
        {
            return bodyError;
        }

        return await setupService.CompleteAsync(httpContext, dto!, cancellationToken);
    }
}
