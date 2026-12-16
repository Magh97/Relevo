using System.Text.Json;

namespace Tablero.Api.Errors;

public static class ApiJson
{
    public static async Task<(T? Value, IResult? Error)> ReadBodyAsync<T>(HttpContext context) where T : class
    {
        try
        {
            var value = await context.Request.ReadFromJsonAsync<T>(cancellationToken: context.RequestAborted);
            if (value is null)
            {
                return (null, ApiProblems.Validation([], "El cuerpo de la petición es obligatorio."));
            }

            return (value, null);
        }
        catch (Exception ex) when (ex is JsonException or InvalidOperationException or NotSupportedException)
        {
            return (null, ApiProblems.Validation([], "El cuerpo debe ser un JSON válido."));
        }
    }
}
