using System.ComponentModel.DataAnnotations;

namespace MyMediaCollection.API.Models;

public sealed class ManualCatalogGroupSelection : IValidatableObject
{
    public string? Source { get; init; }
    [Range(1, long.MaxValue)]
    public long? Id { get; init; }
    [StringLength(200, MinimumLength = 1)]
    public string? Name { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (Id.HasValue ? Source is not ("TMDB" or "IGDB" or "LOCAL") : Source is not null || string.IsNullOrWhiteSpace(Name))
            yield return new ValidationResult("Select an existing franchise or enter a name for a new one.");
    }
}
