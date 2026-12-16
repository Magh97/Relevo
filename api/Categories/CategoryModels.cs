namespace Tablero.Api.Categories;

public sealed class CategoryInputDto
{
    public string? Name { get; set; }
}

public sealed class CategoryUpdateDto
{
    public string? Name { get; set; }
    public bool? IsActive { get; set; }
}

public sealed class CategoryRequestCreateDto
{
    public string? Name { get; set; }
    public string? Reason { get; set; }
}

public sealed record CategoryResponse(
    Guid Id,
    string Scope,
    Guid? TeamId,
    string Name,
    bool IsActive);

public sealed record CategoryOptionResponse(
    Guid Id,
    string Scope,
    Guid? TeamId,
    string Name,
    bool IsActive,
    bool Activated,
    bool Available);

public sealed record CategoryRequestResponse(
    Guid Id,
    Guid TeamId,
    string Name,
    string? Reason,
    string Status,
    Guid RequestedBy,
    DateTime CreatedAt,
    Guid? ResolvedBy,
    DateTime? ResolvedAt,
    Guid? CategoryId);
