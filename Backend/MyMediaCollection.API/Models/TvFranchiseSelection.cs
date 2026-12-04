using System.ComponentModel.DataAnnotations;

namespace MyMediaCollection.API.Models;

public sealed class TvFranchiseSelection : IValidatableObject
{
    [Range(1, long.MaxValue)]
    public long? Id { get; init; }
    [StringLength(200)]
    public string? Name { get; init; }
    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (Id.HasValue && Name is not null)
            yield return new ValidationResult("Select an existing franchise or name a new one.");
        if (Name is not null && string.IsNullOrWhiteSpace(Name))
            yield return new ValidationResult("Enter a franchise name.", [nameof(Name)]);
    }
}
