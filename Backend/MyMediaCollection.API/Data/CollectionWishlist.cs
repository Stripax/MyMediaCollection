using Dapper;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Models;
using System.Text.Json;
namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    public async Task<IReadOnlyList<WishlistEntry>> GetWishlistAsync(CancellationToken ct)
    {
        await using var db = CreateConnection(); await db.OpenAsync(ct);
        return (await db.QueryAsync<WishlistEntry>(new CommandDefinition("SELECT * FROM Wishlist ORDER BY Id DESC", cancellationToken: ct))).ToArray();
    }
    public async Task<WishlistEntry?> SaveWishlistAsync(long? id, WishlistRequest request, CancellationToken ct)
    {
        await using var db = CreateConnection(); await db.OpenAsync(ct);
        using var transaction = db.BeginTransaction();
        if (id.HasValue && !await db.ExecuteScalarAsync<bool>(new CommandDefinition(
            "SELECT EXISTS(SELECT 1 FROM Wishlist WHERE Id=@id)", new { id }, transaction, cancellationToken: ct))) return null;
        var identity = WishlistIdentity(long.MinValue, request.Name, request.MediaType, request.MediaFormat, request.Platform, request.Source is null ? null : request.Metadata);
        var wishes = await db.QueryAsync<WishlistEntry>(new CommandDefinition(
            "SELECT * FROM Wishlist WHERE MediaType=@MediaType AND (@Id IS NULL OR Id<>@Id)",
            new { Id = id, request.MediaType }, transaction, cancellationToken: ct));
        if (wishes.Any(wish => CollectionDuplicates.Matches(identity,
            WishlistIdentity(-wish.Id, wish.Name, wish.MediaType, wish.MediaFormat, wish.Platform, wish.Metadata))))
            throw new WishlistConflictException("duplicate");
        var collection = await ReadItemsAsync(db, ct, transaction, request.MediaType);
        var owned = collection.Where(item => CollectionDuplicates.SameItem(identity, item)).ToArray();
        var ownedInBox = collection.Where(item => item.IsCollection).Any(box => box.CollectionContents.Any(member =>
            CollectionDuplicates.SameItem(identity, box with { IsCollection = false, Name = member.Name, TmdbId = member.TmdbId,
                SourceMetadata = member.SourceMetadata, LocalizedTitles = null })));
        if (owned.Any(item => CollectionDuplicates.Matches(identity, item)))
            throw new WishlistConflictException("alreadyOwned");
        var parameters = new { Id = id, Name = request.Name.Trim(), request.MediaType, request.MediaFormat, request.Platform, Info = request.Info?.Trim(), request.Source, MetadataJson = request.Source is null ? null : request.Metadata?.GetRawText() };
        var sql = id.HasValue ? "UPDATE Wishlist SET Name=@Name,MediaType=@MediaType,MediaFormat=@MediaFormat,Platform=@Platform,Info=@Info,Source=@Source,MetadataJson=@MetadataJson,UpdatedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE Id=@Id RETURNING *" :
         "INSERT INTO Wishlist(Name,MediaType,MediaFormat,Platform,Info,Source,MetadataJson,CreatedAt) VALUES(@Name,@MediaType,@MediaFormat,@Platform,@Info,@Source,@MetadataJson,strftime('%Y-%m-%dT%H:%M:%fZ','now')) RETURNING *";
        var result = await db.QuerySingleOrDefaultAsync<WishlistEntry>(new CommandDefinition(sql, parameters, transaction, cancellationToken: ct));
        if (result is not null) result.AlreadyInCollection = owned.Length > 0 || ownedInBox;
        transaction.Commit();
        return result;
    }
    private static CollectionItem WishlistIdentity(long id, string name, MediaType type, MediaFormat? format, GamePlatform? platform, JsonElement? metadata)
    {
        long? SourceId(string key) => metadata is { ValueKind: JsonValueKind.Object } data && data.TryGetProperty(key, out var value)
            && value.ValueKind == JsonValueKind.Number && value.TryGetInt64(out var number) ? number : null;
        var titles = new Dictionary<string, string>();
        if (metadata is { ValueKind: JsonValueKind.Object } data)
        {
            foreach (var key in new[] { "title", "originalTitle" })
                if (data.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String) titles[key] = value.GetString()!;
            if (data.TryGetProperty("localizedTitles", out var localized) && localized.ValueKind == JsonValueKind.Object)
                foreach (var title in localized.EnumerateObject())
                    if (title.Value.ValueKind == JsonValueKind.String) titles[title.Name] = title.Value.GetString()!;
        }
        return new CollectionItem { Id = id, Name = name, MediaType = type, MediaFormat = format, Platform = platform,
            BookJson = type == MediaType.Book && metadata is { ValueKind: JsonValueKind.Object } bookData ? JsonSerializer.Serialize(new BookMetadata {
 GooglebooksId = bookData.TryGetProperty("googlebooksId",out var bookId) && bookId.ValueKind==JsonValueKind.String ? bookId.GetString() : null,
 Authors = bookData.TryGetProperty("authors",out var authors) && authors.ValueKind==JsonValueKind.Array ? authors.EnumerateArray().Where(value=>value.ValueKind==JsonValueKind.String).Select(value=>value.GetString()!).ToArray() : [],
 Isbn = bookData.TryGetProperty("isbn",out var isbn) && isbn.ValueKind==JsonValueKind.Array ? isbn.EnumerateArray().Where(value=>value.ValueKind==JsonValueKind.String).Select(value=>value.GetString()!).ToArray() : [] }) : null,
            MusicJson = type == MediaType.Music ? JsonSerializer.Serialize(new MusicMetadata { DiscogsId = (int?)SourceId("discogsId"), Artist = metadata is { ValueKind: JsonValueKind.Object } music && music.TryGetProperty("artist", out var artist) && artist.ValueKind == JsonValueKind.String ? artist.GetString()! : "" }) : null,
            TmdbId = SourceId("tmdbId"), IgdbId = SourceId("igdbId"), BggId = SourceId("bggId"), LocalizedTitles = titles };
    }
    public async Task<bool> DeleteWishlistAsync(long id, CancellationToken ct)
    {
        await using var db = CreateConnection(); await db.OpenAsync(ct);
        return await db.ExecuteAsync(new CommandDefinition("DELETE FROM Wishlist WHERE Id=@id", new { id }, cancellationToken: ct)) > 0;
    }
    private static async Task CompleteWishlistAsync(SqliteConnection db, SqliteTransaction transaction, CreateCollectionItemRequest request, CollectionItem item, CancellationToken ct)
    {
        if (request.WishlistId is not long id) return;
        var wish = await db.QuerySingleOrDefaultAsync<WishlistEntry>(new CommandDefinition("SELECT * FROM Wishlist WHERE Id=@id", new { id }, transaction, cancellationToken: ct));
        if (wish is null || wish.MediaType != item.MediaType || item.IsCollection)
            throw new CollectionValidationException("The wishlist selection is no longer available.");
        if (wish.Source is not null && wish.Metadata is { } metadata)
        {
            var original = metadata.GetProperty(wish.Source + "Id").ToString();
            var actual = wish.Source switch { "tmdb" => item.TmdbId, "igdb" => item.IgdbId, "discogs" => item.Music?.DiscogsId, _ => item.BggId };
            if ((wish.Source == "googlebooks" ? item.Book?.GooglebooksId : actual?.ToString()) != original &&
                !(wish.Source == "googlebooks" && CollectionDuplicates.SameItem(WishlistIdentity(long.MinValue, wish.Name, wish.MediaType, wish.MediaFormat, wish.Platform, wish.Metadata), item)))
                throw new CollectionValidationException("The wishlist source does not match the title.");
        }
        await db.ExecuteAsync(new CommandDefinition("DELETE FROM Wishlist WHERE Id=@id", new { id }, transaction, cancellationToken: ct));
    }
}
