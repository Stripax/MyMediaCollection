using System.ComponentModel.DataAnnotations;
using System.Text.Json;
namespace MyMediaCollection.API.Models;

public sealed class WishlistRequest : IValidatableObject
{
    [Required, StringLength(300, MinimumLength = 1)] public string Name { get; init; } = "";
    [EnumDataType(typeof(MediaType))] public MediaType MediaType { get; init; }
    [EnumDataType(typeof(MediaFormat))] public MediaFormat? MediaFormat { get; init; }
    [EnumDataType(typeof(GamePlatform))] public GamePlatform? Platform { get; init; }
    [StringLength(10000)] public string? Info { get; init; }
    public string? Source { get; init; }
    public JsonElement? Metadata { get; init; }
    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (string.IsNullOrWhiteSpace(Name) || MediaType is not (Models.MediaType.Movie or Models.MediaType.TvSeries or Models.MediaType.VideoGame or Models.MediaType.BoardGame or Models.MediaType.Music or Models.MediaType.Book))
            yield return new("Enter a name and a valid category.");
        if (MediaType == Models.MediaType.VideoGame ? Platform is null || MediaFormat is not null : Platform is not null ||
           (MediaType == Models.MediaType.BoardGame ? MediaFormat is not (Models.MediaFormat.BoardGame or Models.MediaFormat.CardGame or Models.MediaFormat.Other) :
           MediaType == Models.MediaType.Book ? MediaFormat is not (Models.MediaFormat.Hardcover or Models.MediaFormat.Paperback or Models.MediaFormat.Ebook or Models.MediaFormat.Audiobook or Models.MediaFormat.Other) :
           MediaType == Models.MediaType.Music ? MediaFormat is not (Models.MediaFormat.Cd or Models.MediaFormat.Vinyl or Models.MediaFormat.Cassette or Models.MediaFormat.Digital or Models.MediaFormat.Other) :
           MediaFormat is not (Models.MediaFormat.Dvd or Models.MediaFormat.BluRay or Models.MediaFormat.ThreeDBluRay or Models.MediaFormat.UltraHdBluRay or Models.MediaFormat.Other)))
            yield return new("Select a format or platform for this category.");
        if (Source is not (null or "tmdb" or "igdb" or "bgg" or "discogs" or "googlebooks") ||
           (Source == "tmdb" && MediaType is not (Models.MediaType.Movie or Models.MediaType.TvSeries)) ||
           (Source == "igdb" && MediaType != Models.MediaType.VideoGame) ||
           (Source == "discogs" && MediaType != Models.MediaType.Music) ||
           (Source == "googlebooks" && MediaType != Models.MediaType.Book) ||
           (Source == "bgg" && MediaType != Models.MediaType.BoardGame)) yield return new("Invalid source.");
        if (Source is not null && (Metadata is not { ValueKind: JsonValueKind.Object } data ||
           !data.TryGetProperty(Source + "Id", out var id) || (Source == "googlebooks" ? id.ValueKind != JsonValueKind.String || !System.Text.RegularExpressions.Regex.IsMatch(id.GetString() ?? "", "^[A-Za-z0-9_-]{1,100}$") : id.ValueKind != JsonValueKind.Number || !id.TryGetInt64(out var number) || number <= 0)))
            yield return new("Source metadata is required.");
    }
}
public sealed class WishlistEntry
{
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingDefault)]
    public bool AlreadyInCollection { get; set; }
    public long Id { get; init; }
    public string Name { get; init; } = "";
    public MediaType MediaType { get; init; }
    public MediaFormat? MediaFormat { get; init; }
    public GamePlatform? Platform { get; init; }
    public string? Info { get; init; }
    public string? Source { get; init; }
    [System.Text.Json.Serialization.JsonIgnore] public string? MetadataJson { get; init; }
    public JsonElement? Metadata => MetadataJson is null ? null : JsonSerializer.Deserialize<JsonElement>(MetadataJson);
    public string CreatedAt { get; init; } = "";
    public string? UpdatedAt { get; init; }
}
public sealed class WishlistConflictException(string code) : Exception
{
    public string Code { get; } = code;
}
