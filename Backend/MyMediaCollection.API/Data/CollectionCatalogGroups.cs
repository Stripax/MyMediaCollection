using System.Text.Json;
using Dapper;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    public async Task CacheCatalogGroupsAsync(string source, long externalId, IReadOnlyList<CatalogGroup> groups,
        string language, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await SaveCatalogGroupsAsync(connection, source, externalId, groups, language, cancellationToken);
    }

    private static Task SaveCatalogGroupsAsync(SqliteConnection connection, string source, long externalId,
        IReadOnlyList<CatalogGroup> groups, string language, CancellationToken cancellationToken, SqliteTransaction? transaction = null)
        => connection.ExecuteAsync(new CommandDefinition(
            """
            INSERT INTO CatalogGroups (Source, ExternalId, GroupsJson, Language) VALUES (@Source, @ExternalId, @Json, @Language)
            ON CONFLICT (Source, ExternalId) DO UPDATE SET GroupsJson=excluded.GroupsJson, Language=excluded.Language
            WHERE excluded.Language='en-US' OR CatalogGroups.Language<>'en-US';
            """, new { Source = source, ExternalId = externalId, Json = JsonSerializer.Serialize(groups), Language = language },
            transaction, cancellationToken: cancellationToken));

    private static IReadOnlyList<CatalogGroup>? ReadCatalogGroups(string? json)
    {
        if (json is null) return null;
        try { return JsonSerializer.Deserialize<CatalogGroup[]>(json) ?? []; }
        catch (JsonException) { return null; }
    }
}
