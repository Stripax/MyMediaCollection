using System.Text;
using Dapper;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    private sealed record LocalGroupRow(long Id, string Name);
    private sealed record ManualGroupRow(long CollectionId, string Source, long GroupId, string Name);
    private static string NormalizeGroupName(string name) => string.Join(' ', name.Normalize(NormalizationForm.FormKC).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    public async Task<IReadOnlyList<CatalogGroup>> GetAvailableGroupsAsync(MediaType mediaType, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        return await AvailableGroupsAsync(connection, mediaType, cancellationToken);
    }

    private static async Task<IReadOnlyList<CatalogGroup>> AvailableGroupsAsync(SqliteConnection connection, MediaType type, CancellationToken cancellationToken, SqliteTransaction? transaction = null)
    {
        var source = type == MediaType.Book ? "LOCAL" : type == MediaType.Movie ? "TMDB" : "IGDB";
        var json = await connection.QueryAsync<string>(new CommandDefinition("SELECT GroupsJson FROM CatalogGroups WHERE Source=@Source;", new { Source = source }, transaction, cancellationToken: cancellationToken));
        var local = await connection.QueryAsync<LocalGroupRow>(new CommandDefinition("SELECT Id, Name FROM LocalCatalogGroups WHERE MediaType=@Type;", new { Type = (int)type }, transaction, cancellationToken: cancellationToken));
        var manual = await connection.QueryAsync<CatalogGroup>(new CommandDefinition("SELECT m.Source, m.GroupId AS Id, m.Name FROM CollectionManualCatalogGroups m JOIN Collection c ON c.Id=m.CollectionId WHERE c.MediaType=@Type;", new { Type = (int)type }, transaction, cancellationToken: cancellationToken));
        return json.SelectMany(value => ReadCatalogGroups(value) ?? []).Where(group => group.Source == source)
            .Concat(local.Select(row => new CatalogGroup("LOCAL", row.Id, row.Name))).Concat(manual)
            .DistinctBy(group => (group.Source, group.Id)).OrderBy(group => group.Name, StringComparer.OrdinalIgnoreCase).ToArray();
    }

    private static async Task SaveManualGroupsAsync(SqliteConnection connection, SqliteTransaction transaction, CollectionItem item,
        IReadOnlyList<ManualCatalogGroupSelection>? selections, CancellationToken cancellationToken, bool merge = false)
    {
        if (selections is null) return;
        if (item.MediaType is not (MediaType.Movie or MediaType.VideoGame or MediaType.Book) && selections.Count > 0)
            throw new CollectionValidationException("Manual series are available for movies, video games and books.");
        var available = selections.Count > 0 ? await AvailableGroupsAsync(connection, item.MediaType, cancellationToken, transaction) : [];
        if (!merge) await connection.ExecuteAsync(new CommandDefinition("DELETE FROM CollectionManualCatalogGroups WHERE CollectionId=@Id;", new { item.Id }, transaction, cancellationToken: cancellationToken));
        foreach (var selection in selections)
        {
            if (selection is null) throw new CollectionValidationException("Select a valid franchise.");
            CatalogGroup? group;
            if (selection.Id is long id)
                group = available.FirstOrDefault(group => group.Id == id && group.Source == selection.Source);
            else
            {
                var name = NormalizeGroupName(selection.Name ?? "");
                if (name.Length is 0 or > 200) throw new CollectionValidationException("Enter a franchise name of at most 200 characters.");
                group = available.FirstOrDefault(group => NormalizeGroupName(group.Name).Equals(name, StringComparison.OrdinalIgnoreCase));
                if (group is null)
                {
                    var row = await connection.QuerySingleAsync<LocalGroupRow>(new CommandDefinition("""
                        INSERT INTO LocalCatalogGroups (MediaType, Name, NormalizedName) VALUES (@Type,@Name,@Normalized)
                        ON CONFLICT (MediaType,NormalizedName) DO UPDATE SET NormalizedName=excluded.NormalizedName
                        RETURNING Id, Name;
                        """, new { Type = (int)item.MediaType, Name = name, Normalized = name.ToUpperInvariant() }, transaction, cancellationToken: cancellationToken));
                    group = new("LOCAL", row.Id, row.Name);
                }
            }
            if (group is null) throw new CollectionValidationException("The selected franchise is unavailable for this category.");
            await connection.ExecuteAsync(new CommandDefinition("""
                INSERT INTO CollectionManualCatalogGroups (CollectionId,Source,GroupId,Name) VALUES (@CollectionId,@Source,@Id,@Name)
                ON CONFLICT (CollectionId,Source,GroupId) DO NOTHING;
                """, new { CollectionId = item.Id, group.Source, group.Id, group.Name }, transaction, cancellationToken: cancellationToken));
        }
        var count = await connection.ExecuteScalarAsync<long>(new CommandDefinition("SELECT COUNT(*) FROM CollectionManualCatalogGroups WHERE CollectionId=@Id;", new { item.Id }, transaction, cancellationToken: cancellationToken));
        if (count > 20) throw new CollectionValidationException("A title can have at most 20 manual franchise memberships.");
    }

    private static async Task<IReadOnlyList<CollectionItem>> AttachManualGroupsAsync(SqliteConnection connection, IReadOnlyList<CollectionItem> items,
        CancellationToken cancellationToken, SqliteTransaction? transaction)
    {
        if (items.Count == 0) return items;
        var rows = await connection.QueryAsync<ManualGroupRow>(new CommandDefinition("SELECT CollectionId, Source, GroupId, Name FROM CollectionManualCatalogGroups WHERE CollectionId IN @Ids ORDER BY Name;", new { Ids = items.Select(item => item.Id).ToArray() }, transaction, cancellationToken: cancellationToken));
        var groups = rows.GroupBy(row => row.CollectionId).ToDictionary(group => group.Key, group => (IReadOnlyList<CatalogGroup>)group.Select(row => new CatalogGroup(row.Source, row.GroupId, row.Name)).ToArray());
        return items.Select(item => item with { ManualGroups = groups.GetValueOrDefault(item.Id) }).ToArray();
    }

    public async Task<CollectionItem?> LinkCatalogGroupAsync(long id, ManualCatalogGroupSelection selection, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        using var transaction = connection.BeginTransaction();
        var item = (await ReadItemsAsync(connection, cancellationToken, transaction)).SingleOrDefault(item => item.Id == id);
        if (item is null) return null;
        await SaveManualGroupsAsync(connection, transaction, item, [selection], cancellationToken, merge: true);
        await connection.ExecuteAsync(new CommandDefinition("UPDATE Collection SET UpdatedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE Id=@Id;", new { Id = id }, transaction, cancellationToken: cancellationToken));
        var result = (await ReadItemsAsync(connection, cancellationToken, transaction)).Single(item => item.Id == id);
        transaction.Commit();
        return result;
    }
}
