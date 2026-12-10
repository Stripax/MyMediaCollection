using System.Text.Json;
using Dapper;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    private sealed class RatingRow
    {
        public string Source { get; init; } = "";
        public long ExternalId { get; init; }
        public int MediaType { get; init; }
        public string? RatingsJson { get; init; }
        public string FetchedAt { get; init; } = "";
    }
    private sealed record UserRatingRow(long CollectionId, double Rating);

    public async Task CacheRatingsAsync(string source, long id, MediaType type, SourceRating? rating, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await SaveRatingsAsync(connection, source, id, type, rating, cancellationToken, overwriteEmpty: true);
    }
    private static Task SaveRatingsAsync(SqliteConnection connection, string source, long id, MediaType type, SourceRating? rating, CancellationToken cancellationToken, SqliteTransaction? transaction = null, bool overwriteEmpty = false)
        => connection.ExecuteAsync(new CommandDefinition("""
            INSERT INTO CatalogRatings (Source,ExternalId,MediaType,RatingsJson,FetchedAt)
            VALUES (@Source,@Id,@Type,@Json,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            ON CONFLICT (Source,ExternalId,MediaType) DO UPDATE SET RatingsJson=excluded.RatingsJson,FetchedAt=excluded.FetchedAt
            WHERE excluded.RatingsJson IS NOT NULL OR @OverwriteEmpty;
            """, new { Source = source, Id = id, Type = (int)type, Json = rating is null ? null : JsonSerializer.Serialize(rating), OverwriteEmpty = overwriteEmpty }, transaction, cancellationToken: cancellationToken));

    private static async Task SaveUserRatingAsync(SqliteConnection connection, SqliteTransaction transaction, CollectionItem item, CreateCollectionItemRequest request, CancellationToken cancellationToken, bool merge = false)
    {
        if (merge && await connection.ExecuteScalarAsync<long>(new CommandDefinition("SELECT COUNT(*) FROM CollectionUserRatings WHERE CollectionId=@Id;", new { item.Id }, transaction, cancellationToken: cancellationToken)) > 0) return;
        if (request.UserRating is double rating)
            await connection.ExecuteAsync(new CommandDefinition("INSERT INTO CollectionUserRatings (CollectionId,Rating) VALUES (@Id,@Rating) ON CONFLICT (CollectionId) DO UPDATE SET Rating=excluded.Rating;", new { item.Id, Rating = rating }, transaction, cancellationToken: cancellationToken));
        else if (request.ClearUserRating == true && !merge)
            await connection.ExecuteAsync(new CommandDefinition("DELETE FROM CollectionUserRatings WHERE CollectionId=@Id;", new { item.Id }, transaction, cancellationToken: cancellationToken));
    }
    private static async Task<IReadOnlyList<CollectionItem>> AttachRatingsAsync(SqliteConnection connection, IReadOnlyList<CollectionItem> items, CancellationToken cancellationToken, SqliteTransaction? transaction)
    {
        if (items.Count == 0) return items;
        var rows = (await connection.QueryAsync<RatingRow>(new CommandDefinition("SELECT Source,ExternalId,MediaType,RatingsJson,FetchedAt FROM CatalogRatings;", transaction: transaction, cancellationToken: cancellationToken))).ToDictionary(row => (row.Source, row.ExternalId, row.MediaType));
        var personal = (await connection.QueryAsync<UserRatingRow>(new CommandDefinition("SELECT CollectionId,Rating FROM CollectionUserRatings WHERE CollectionId IN @Ids;", new { Ids = items.Select(item => item.Id).ToArray() }, transaction, cancellationToken: cancellationToken))).ToDictionary(row => row.CollectionId, row => (double?)row.Rating);
        CollectionSourceMetadata? Attach(CollectionSourceMetadata? metadata, long? id, int type)
        {
            if (metadata is null || id is null || !rows.TryGetValue((metadata.Source, id.Value, type), out var row)) return metadata;
            SourceRating? rating = null;
            try { if (row.RatingsJson is not null) rating = JsonSerializer.Deserialize<SourceRating>(row.RatingsJson); } catch (JsonException) { }
            return metadata with { Ratings = rating, RatingsFetchedAt = row.FetchedAt };
        }
        return items.Select(item => item with
        {
            UserRating = personal.GetValueOrDefault(item.Id),
            SourceMetadata = Attach(item.SourceMetadata, item.MediaType == MediaType.VideoGame ? item.IgdbId : item.MediaType == MediaType.BoardGame ? item.BggId : item.TmdbId, (int)item.MediaType),
            CollectionContents = item.CollectionContents.Select(entry => entry with { SourceMetadata = Attach(entry.SourceMetadata, entry.TmdbId, (int)item.MediaType) }).ToArray()
        }).ToArray();
    }
}
