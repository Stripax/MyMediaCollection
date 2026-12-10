using System.Text.Json;
using Dapper;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    private sealed class ClassificationRow
    {
        public string Source { get; init; } = "";
        public long ExternalId { get; init; }
        public int MediaType { get; init; }
        public string Language { get; init; } = "";
        public string ClassificationsJson { get; init; } = "";
    }

    public async Task CacheClassificationsAsync(string source, long id, MediaType type, string language,
        CatalogClassifications? classifications, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await SaveClassificationsAsync(connection, source, id, type, language, classifications, cancellationToken);
    }

    private static Task SaveClassificationsAsync(SqliteConnection connection, string source, long id, MediaType type,
        string language, CatalogClassifications? classifications, CancellationToken cancellationToken, SqliteTransaction? transaction = null)
    {
        if (classifications is null) return Task.CompletedTask;
        return connection.ExecuteAsync(new CommandDefinition("""
            INSERT INTO CatalogClassifications (Source,ExternalId,MediaType,Language,ClassificationsJson,FetchedAt)
            VALUES (@Source,@Id,@Type,@Language,@Json,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            ON CONFLICT (Source,ExternalId,MediaType,Language) DO UPDATE
            SET ClassificationsJson=excluded.ClassificationsJson,FetchedAt=excluded.FetchedAt;
            """, new { Source = source, Id = id, Type = (int)type, Language = language.StartsWith("fi") ? "fi" : "en", Json = JsonSerializer.Serialize(classifications) }, transaction, cancellationToken: cancellationToken));
    }

    private static async Task<IReadOnlyList<CollectionItem>> AttachClassificationsAsync(SqliteConnection connection,
        IReadOnlyList<CollectionItem> items, CancellationToken cancellationToken, SqliteTransaction? transaction)
    {
        if (items.Count == 0) return items;
        var rows = await connection.QueryAsync<ClassificationRow>(new CommandDefinition(
            "SELECT Source,ExternalId,MediaType,Language,ClassificationsJson FROM CatalogClassifications;", transaction: transaction, cancellationToken: cancellationToken));
        var terms = new Dictionary<(string, long, int), Dictionary<string, CatalogClassifications>>();
        foreach (var row in rows)
        {
            try
            {
                var value = JsonSerializer.Deserialize<CatalogClassifications>(row.ClassificationsJson);
                if (value is null) continue;
                var key = (row.Source, row.ExternalId, row.MediaType);
                if (!terms.TryGetValue(key, out var languages)) terms[key] = languages = [];
                languages[row.Language] = value;
            }
            catch (JsonException) { }
        }
        CollectionSourceMetadata? Attach(CollectionSourceMetadata? metadata, long? id, MediaType type)
        {
            if (metadata is null || id is null || !terms.TryGetValue((metadata.Source, id.Value, (int)type), out var languages)) return metadata;
            return metadata with { Classifications = languages.GetValueOrDefault("en") ?? languages.Values.First(), LocalizedClassifications = languages };
        }
        return items.Select(item => item with
        {
            SourceMetadata = Attach(item.SourceMetadata, item.MediaType == MediaType.VideoGame ? item.IgdbId : item.MediaType == MediaType.BoardGame ? item.BggId : item.TmdbId, item.MediaType),
            CollectionContents = item.CollectionContents.Select(entry => entry with { SourceMetadata = Attach(entry.SourceMetadata, entry.TmdbId, item.MediaType) }).ToArray()
        }).ToArray();
    }
}
