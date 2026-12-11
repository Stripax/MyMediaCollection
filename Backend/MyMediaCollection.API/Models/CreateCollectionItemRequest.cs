using System.ComponentModel.DataAnnotations;

namespace MyMediaCollection.API.Models;

public sealed class CreateCollectionItemRequest : IValidatableObject
{
    public MusicMetadata? Music { get; init; }
    public BookMetadata? Book { get; init; }
    [Range(1, long.MaxValue)]
    public long? WishlistId { get; init; }
    [Range(1,5)]
    public double? UserRating { get; init; }
    public bool? ClearUserRating { get; init; }
    [MaxLength(20)]
    public IReadOnlyList<ManualCatalogGroupSelection>? ManualGroups { get; init; }
    public TvFranchiseSelection? TvFranchise { get; init; }
    [Range(0, long.MaxValue)]
    public long? VersionId { get; init; }
    [Required, StringLength(300)]
    public string Name { get; init; } = string.Empty;
    public bool? NameWasEdited { get; init; }
    [EnumDataType(typeof(BoardGameKind))]
    public BoardGameKind? BoardGameKind { get; init; }
    [MaxLength(50)]
    public IReadOnlyList<BoardGameReference>? BaseGames { get; init; }
    public bool? IsCompleteBox { get; init; }
    public bool? IsCollection { get; init; }
    [Range(1, int.MaxValue)]
    public long? CoverTmdbId { get; init; }
    [RegularExpression("^(fi-FI|en-US)$")]
    public string TmdbLanguage { get; init; } = "en-US";
    [MaxLength(100)]
    public IReadOnlyList<CollectionContent>? CollectionContents { get; init; }
    [MaxLength(1000)]
    public IReadOnlyList<OwnedSeason>? OwnedSeasons { get; init; }

    [EnumDataType(typeof(MediaType))]
    public MediaType MediaType { get; init; }

    [EnumDataType(typeof(MediaFormat))]
    public MediaFormat? MediaFormat { get; init; }

    [EnumDataType(typeof(GamePlatform))]
    public GamePlatform? Platform { get; init; }

    [EnumDataType(typeof(GameStore))]
    public GameStore? Store { get; init; }
    public bool? IsPhysical { get; init; }

    [StringLength(10000)]
    public string? Info { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (MediaType != MediaType.Book && Book is not null) yield return new ValidationResult("Book details require the books category.");
        if (Book is not null && (Book.Authors is null || Book.Isbn is null || Book.Genres is null || Book.Authors.Concat(Book.Isbn).Concat(Book.Genres).Any(value => string.IsNullOrWhiteSpace(value) || value.Length>500))) yield return new ValidationResult("Enter valid book details.");
        if (MediaType != MediaType.Music && Music is not null)
            yield return new ValidationResult("Music details require the music category.", [nameof(Music)]);
        if (Music?.Genres?.Any(genre => string.IsNullOrWhiteSpace(genre) || genre.Length > 200) == true || Music?.Tracklist?.Any(track => track is null || string.IsNullOrWhiteSpace(track.Title)) == true)
            yield return new ValidationResult("Enter valid music genres and tracks.", [nameof(Music)]);
        if (Music?.Artists?.Any(artist => artist is null || string.IsNullOrWhiteSpace(artist.Name)) == true ||
            Music?.Tracklist?.Any(track => track?.Artists?.Any(artist => artist is null || string.IsNullOrWhiteSpace(artist.Name)) == true) == true)
            yield return new ValidationResult("Enter valid music artists.", [nameof(Music)]);
        if (UserRating is double rating && (!double.IsFinite(rating) || rating * 2 != Math.Truncate(rating * 2)))
            yield return new ValidationResult("Choose a rating from 1 to 5 in half-star steps.", [nameof(UserRating)]);
        if (UserRating.HasValue && ClearUserRating == true)
            yield return new ValidationResult("Choose a rating or clear it.", [nameof(UserRating)]);
        if (ManualGroups is { Count: > 0 } && MediaType is not (MediaType.Movie or MediaType.VideoGame or MediaType.Book))
            yield return new ValidationResult("Manual series are available for movies, video games and books.", [nameof(ManualGroups)]);
        if (TvFranchise is not null && MediaType != MediaType.TvSeries)
            yield return new ValidationResult("TV franchises are only available for TV series.", [nameof(TvFranchise)]);
        if (CoverTmdbId.HasValue && (MediaType is not (MediaType.Movie or MediaType.TvSeries) || IsCollection == false || CollectionContents is null))
            yield return new ValidationResult("Select a cover from the collection contents.", [nameof(CoverTmdbId)]);
        if (MediaType is not (MediaType.Movie or MediaType.TvSeries) && (IsCollection == true || CollectionContents?.Count > 0))
            yield return new ValidationResult("Collections support only movies and TV series.", [nameof(IsCollection)]);
        if (CollectionContents?.Any(entry => entry is null || string.IsNullOrWhiteSpace(entry.Name)) == true)
            yield return new ValidationResult("Each collection entry needs a name.", [nameof(CollectionContents)]);
        if (IsCollection == false && CollectionContents?.Count > 0)
            yield return new ValidationResult("Enable collection before adding contents.", [nameof(CollectionContents)]);
        if (IsCollection == true && (IsCompleteBox == true || OwnedSeasons?.Count > 0))
            yield return new ValidationResult("A collection uses one shared format instead of season-specific formats.", [nameof(OwnedSeasons)]);
        if (MediaType != MediaType.BoardGame && (BoardGameKind is not null || BaseGames?.Count > 0))
            yield return new ValidationResult("Board game classification is only available for board and card games.", [nameof(BoardGameKind)]);
        if (BaseGames?.Any(game => game is null || (game.CollectionItemId is null && string.IsNullOrWhiteSpace(game.Name))) == true)
            yield return new ValidationResult("Select or name each required game.", [nameof(BaseGames)]);
        if (BoardGameKind is not null && BoardGameKind is not (Models.BoardGameKind.Expansion or Models.BoardGameKind.Other) && BaseGames?.Count > 0)
            yield return new ValidationResult("Only expansions and other related items can have base games.", [nameof(BaseGames)]);
        if (MediaType != MediaType.TvSeries && (IsCompleteBox == true || OwnedSeasons?.Count > 0))
            yield return new ValidationResult("Season ownership is only available for TV series.", [nameof(OwnedSeasons)]);
        if (OwnedSeasons?.Any(season => season is null) == true)
            yield return new ValidationResult("Owned seasons cannot contain null values.", [nameof(OwnedSeasons)]);
        else if (OwnedSeasons is not null && OwnedSeasons.Select(season => season.SeasonNumber).Distinct().Count() != OwnedSeasons.Count)
            yield return new ValidationResult("Each owned season must occur only once.", [nameof(OwnedSeasons)]);
        if (MediaType == MediaType.VideoGame && Platform == GamePlatform.Pc && IsPhysical != true)
        {
            if (Store is null)
                yield return new ValidationResult("Select the store for a PC game.", [nameof(Store)]);
        }
        if (MediaType != MediaType.VideoGame && Store is not null)
        {
            yield return new ValidationResult("Store is only available for video games.", [nameof(Store)]);
        }

        if (MediaType != MediaType.VideoGame && IsPhysical is not null)
            yield return new ValidationResult("Copy type is only available for video games.", [nameof(IsPhysical)]);

        if (MediaType == MediaType.VideoGame)
        {
            if (Platform is null)
                yield return new ValidationResult("Select a platform for a video game.", [nameof(Platform)]);
            if (MediaFormat is not null)
                yield return new ValidationResult("Video games use Platform instead of MediaFormat.", [nameof(MediaFormat)]);
        }
        else if (MediaType == MediaType.Book)
        {
            if (MediaFormat is not (Models.MediaFormat.Hardcover or Models.MediaFormat.Paperback or Models.MediaFormat.Ebook or Models.MediaFormat.Audiobook or Models.MediaFormat.Other) || Platform is not null)
                yield return new ValidationResult("Select a book format.");
        }
        else if (MediaType == MediaType.Music)
        {
            if (MediaFormat is not (Models.MediaFormat.Cd or Models.MediaFormat.Vinyl or Models.MediaFormat.Cassette or Models.MediaFormat.Digital or Models.MediaFormat.Other) || Platform is not null)
                yield return new ValidationResult("Select a music format.", [nameof(MediaFormat)]);
        }
        else if (MediaType == MediaType.BoardGame)
        {
            if (MediaFormat is not (Models.MediaFormat.BoardGame or Models.MediaFormat.CardGame or Models.MediaFormat.Other))
                yield return new ValidationResult("Select board game, card game or other game.", [nameof(MediaFormat)]);
            if (Platform is not null)
                yield return new ValidationResult("Board and card games have no platform.", [nameof(Platform)]);
        }
        else
        {
            if (MediaFormat is not (Models.MediaFormat.Dvd or Models.MediaFormat.BluRay or Models.MediaFormat.ThreeDBluRay or Models.MediaFormat.UltraHdBluRay or Models.MediaFormat.Other))
                yield return new ValidationResult("Select a disc format or Other for a movie or TV series.", [nameof(MediaFormat)]);
            if (Platform is not null)
                yield return new ValidationResult("Platform is only available for video games.", [nameof(Platform)]);
        }
    }
}
