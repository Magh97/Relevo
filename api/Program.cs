using System.Text.Json;
using Npgsql;
using Tablero.Api.Admin;
using Tablero.Api.Audit;
using Tablero.Api.Auth;
using Tablero.Api.Cards;
using Tablero.Api.Categories;
using Tablero.Api.Emulation;
using Tablero.Api.Errors;
using Tablero.Api.Invitations;
using Tablero.Api.Members;
using Tablero.Api.Security;
using Tablero.Api.Sprints;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("Default")
    ?? throw new InvalidOperationException("ConnectionStrings__Default es obligatorio.");

// Secure por defecto (producción); en compose local se desactiva con COOKIE_SECURE=false.
var cookieSecure = !bool.TryParse(builder.Configuration["COOKIE_SECURE"], out var configuredSecure) || configuredSecure;

builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(connectionString));
builder.Services.AddSingleton<Argon2idPasswordHasher>();
builder.Services.AddSingleton<AuthService>();
builder.Services.AddSingleton<EmulationService>();
builder.Services.AddSingleton<AdminSeeder>();
builder.Services.AddSingleton<TimeProvider>(TimeProvider.System);
builder.Services.AddSingleton<SprintClosureService>();
builder.Services.AddHostedService<SprintAutoCloseJob>();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    await scope.ServiceProvider.GetRequiredService<AdminSeeder>().SeedAsync();
}

app.UseMiddleware<CurrentUserMiddleware>();
app.UseMiddleware<EmulationGuardMiddleware>();

app.MapGet("/api/health", () => Results.Json(new { status = "ok" }));

app.MapPost("/api/auth/login", async (HttpContext httpContext, AuthService authService) =>
{
    LoginRequestDto? request;
    try
    {
        request = await httpContext.Request.ReadFromJsonAsync<LoginRequestDto>(
            cancellationToken: httpContext.RequestAborted);
    }
    catch (Exception ex) when (ex is JsonException or InvalidOperationException or NotSupportedException)
    {
        return ApiProblems.Validation(
            [],
            "El cuerpo debe ser un JSON válido con email y password.");
    }

    var errors = new List<ProblemError>();
    if (request is null)
    {
        errors.Add(new ProblemError("email", "El email es obligatorio."));
        errors.Add(new ProblemError("password", "La contraseña es obligatoria."));
    }
    else
    {
        if (string.IsNullOrWhiteSpace(request.Email))
        {
            errors.Add(new ProblemError("email", "El email es obligatorio."));
        }
        else if (!AuthValidation.IsValidEmail(request.Email))
        {
            errors.Add(new ProblemError("email", "El email no tiene un formato válido."));
        }

        if (string.IsNullOrEmpty(request.Password))
        {
            errors.Add(new ProblemError("password", "La contraseña es obligatoria."));
        }
    }

    if (errors.Count > 0)
    {
        return ApiProblems.Validation(errors);
    }

    var login = await authService.LoginAsync(request!.Email!, request.Password!, httpContext.RequestAborted);
    if (login is null)
    {
        return ApiProblems.Create(
            StatusCodes.Status401Unauthorized,
            "INVALID_CREDENTIALS",
            "Credenciales inválidas",
            "Email o contraseña incorrectos.");
    }

    httpContext.Response.Headers.Append("Set-Cookie", SessionCookie.BuildAuthCookie(login.Value.Token, cookieSecure));
    var me = await authService.GetMeAsync(login.Value.User, httpContext.RequestAborted);
    return Results.Json(me);
});

app.MapPost("/api/auth/logout", async (HttpContext httpContext, AuthService authService) =>
{
    var user = CurrentUserMiddleware.GetCurrentUser(httpContext);
    if (user is null)
    {
        return ApiProblems.AuthRequired();
    }

    if (!await authService.LogoutAsync(user, httpContext.RequestAborted))
    {
        return ApiProblems.AuthRequired();
    }

    httpContext.Response.Headers.Append("Set-Cookie", SessionCookie.BuildExpiredCookie(cookieSecure));
    return Results.NoContent();
});

app.MapGet("/api/me", async (HttpContext httpContext, AuthService authService) =>
{
    var user = CurrentUserMiddleware.GetCurrentUser(httpContext);
    if (user is null)
    {
        return ApiProblems.AuthRequired();
    }

    var me = await authService.GetMeAsync(user, httpContext.RequestAborted);
    return Results.Json(me);
});

var admin = app.MapGroup("/api/admin")
    .AddEndpointFilter(async (context, next) =>
    {
        var user = CurrentUserMiddleware.GetCurrentUser(context.HttpContext);
        if (user is null)
        {
            return ApiProblems.AuthRequired();
        }

        if (!user.IsAdmin)
        {
            return ApiProblems.Forbidden();
        }

        return await next(context);
    });

AdminTeamEndpoints.Map(admin);
AdminUserEndpoints.Map(admin);
CategoryAdminEndpoints.Map(admin);
EmulationEndpoints.Map(admin);
MemberEndpoints.MapAdmin(admin);

InvitationEndpoints.Map(app);
SprintEndpoints.Map(app);
CategoryEndpoints.Map(app);
CategoryRequestEndpoints.Map(app);
MemberEndpoints.Map(app);
CardEndpoints.Map(app);
AuditEndpoints.Map(app);

app.Run();

public partial class Program;
