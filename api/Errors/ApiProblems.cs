namespace Tablero.Api.Errors;

public sealed record ProblemError(string Field, string Message);

/// <summary>
/// Respuestas de error application/problem+json (RFC 9457) con code estable.
/// Campos obligatorios: type, title, status, code.
/// </summary>
public static class ApiProblems
{
    public static IResult Create(
        int status,
        string code,
        string title,
        string? detail = null,
        IReadOnlyList<ProblemError>? errors = null)
    {
        var body = new Dictionary<string, object?>
        {
            ["type"] = "about:blank",
            ["title"] = title,
            ["status"] = status,
            ["code"] = code,
        };

        if (detail is not null)
        {
            body["detail"] = detail;
        }

        if (errors is { Count: > 0 })
        {
            body["errors"] = errors;
        }

        return Results.Json(body, statusCode: status, contentType: "application/problem+json");
    }

    public static IResult AuthRequired(string? detail = null) =>
        Create(
            StatusCodes.Status401Unauthorized,
            "AUTH_REQUIRED",
            "Autenticación requerida",
            detail ?? "Se requiere una sesión válida.");

    public static IResult Forbidden(string? detail = null) =>
        Create(
            StatusCodes.Status403Forbidden,
            "FORBIDDEN",
            "Prohibido",
            detail ?? "No tiene permiso para realizar esta acción.");

    public static IResult NotFound(string? detail = null) =>
        Create(
            StatusCodes.Status404NotFound,
            "NOT_FOUND",
            "No encontrado",
            detail ?? "El recurso no existe.");

    public static IResult Validation(IReadOnlyList<ProblemError> errors, string? detail = null) =>
        Create(
            StatusCodes.Status422UnprocessableEntity,
            "VALIDATION_ERROR",
            "Validación fallida",
            detail ?? "Hay campos inválidos en la petición.",
            errors);
}
