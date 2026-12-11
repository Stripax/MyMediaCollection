using System.ComponentModel.DataAnnotations;

namespace MyMediaCollection.API.Models;

public sealed record MusicArtist
{
    [Range(1, int.MaxValue)] public int? DiscogsId { get; init; }
    [Required, StringLength(500)] public string Name { get; init; } = "";
    [StringLength(500)] public string NameVariation { get; init; } = "";
    [StringLength(50)] public string Join { get; init; } = "";
}

public sealed record MusicTrack
{
    [MaxLength(100)] public IReadOnlyList<MusicArtist>? Artists { get; init; }
    [StringLength(30)] public string Position { get; init; } = "";
    [Required, StringLength(500)] public string Title { get; init; } = "";
    [StringLength(30)] public string Duration { get; init; } = "";
    [StringLength(500)] public string Artist { get; init; } = "";
    [StringLength(30)] public string Type { get; init; } = "track";
}

public sealed record MusicMetadata
{
    // Null marks legacy metadata whose structured artist credits have not been fetched yet.
    [MaxLength(100)] public IReadOnlyList<MusicArtist>? Artists { get; init; }
    public SourceRating? Ratings { get; init; }
    [Range(1, int.MaxValue)] public int? DiscogsId { get; init; }
    [StringLength(500)] public string Artist { get; init; } = "";
    [StringLength(300)] public string Title { get; init; } = "";
    [Range(1, 9999)] public int? OriginalYear { get; init; }
    [Range(1, 9999)] public int? YearPublished { get; init; }
    [StringLength(500)] public string Label { get; init; } = "";
    [StringLength(500)] public string CatalogNumber { get; init; } = "";
    [StringLength(100)] public string Country { get; init; } = "";
    [StringLength(2000)] public string? ImageUrl { get; init; }
    public MediaFormat MediaFormat { get; init; } = MediaFormat.Other;
    [StringLength(1000)] public string FormatDescription { get; init; } = "";
    [Required, MaxLength(100)] public IReadOnlyList<string> Genres { get; init; } = [];
    [Required, MaxLength(1000)] public IReadOnlyList<MusicTrack> Tracklist { get; init; } = [];
    public string? SourceUrl => DiscogsId is > 0 ? $"https://www.discogs.com/release/{DiscogsId}" : null;
}

public sealed record DiscogsSearchPage(int Page, bool HasNextPage, IReadOnlyList<MusicMetadata> Results);

public sealed class DiscogsImportRequest : IValidatableObject
{
    [Range(1, int.MaxValue)] public int DiscogsId { get; init; }
    [Required] public CreateCollectionItemRequest Item { get; init; } = new();
    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (Item is not null && Item.MediaType != MediaType.Music)
            yield return new("Discogs imports support only music.", [nameof(Item)]);
    }
}
