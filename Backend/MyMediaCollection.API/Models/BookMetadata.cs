using System.ComponentModel.DataAnnotations;
namespace MyMediaCollection.API.Models;

public sealed record BookMetadata
{
    [Range(1, 1000000)] public int? SeriesNumber { get; init; }
    [StringLength(100)] public string? GooglebooksId { get; init; }
    [StringLength(300)] public string Title { get; init; } = "";
    [StringLength(500)] public string Subtitle { get; init; } = "";
    [Required, MaxLength(100)] public string[] Authors { get; init; } = [];
    [StringLength(500)] public string Publisher { get; init; } = "";
    [StringLength(40)] public string PublishedDate { get; init; } = "";
    [StringLength(30000)] public string Overview { get; init; } = "";
    [Required, MaxLength(100)] public string[] Isbn { get; init; } = [];
    [Range(0, 100000)] public int? PageCount { get; init; }
    [StringLength(50)] public string Language { get; init; } = "";
    [Required, MaxLength(100)] public string[] Genres { get; init; } = [];
    public string? ImageUrl { get; init; }
    public SourceRating? Ratings { get; init; }
    public string? FetchedAt { get; init; }
}
public sealed record BooksSearchPage(int Page, bool HasNextPage, IReadOnlyList<BookMetadata> Results);
public sealed class BooksImportRequest : IValidatableObject
{
    [Required, RegularExpression("^[A-Za-z0-9_-]{1,100}$")] public string GooglebooksId { get; init; } = "";
    [Required] public CreateCollectionItemRequest Item { get; init; } = new();
    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (Item.MediaType != MediaType.Book) yield return new("Select the books category.");
    }
}
