using System.Text;
using Dapper;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    // Read only declared SQLite columns. A constant projection can be reported as
    // byte[] for an empty result, which Dapper then caches for constructor mapping.
    private sealed record TvFranchiseRow(long Id, string Name)
    {
        public CatalogGroup ToCatalogGroup() => new("TV", Id, Name);
    }

    public async Task<IReadOnlyList<CatalogGroup>> GetTvFranchisesAsync(CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        return (await connection.QueryAsync<TvFranchiseRow>(new CommandDefinition(
            "SELECT Id, Name FROM TvFranchises ORDER BY Name COLLATE NOCASE, Id;",
            cancellationToken: cancellationToken))).Select(row => row.ToCatalogGroup()).ToArray();
    }

    private static async Task<CollectionItem> SaveTvFranchiseAsync(SqliteConnection connection, SqliteTransaction transaction,
        CollectionItem item, TvFranchiseSelection? selection, CancellationToken cancellationToken)
    {
        if (item.MediaType == MediaType.TvSeries && selection is null) return item;
        CatalogGroup? group = null;
        if (item.MediaType == MediaType.TvSeries && selection is not null)
        {
            if (selection.Id is long id)
            {
                group = (await connection.QuerySingleOrDefaultAsync<TvFranchiseRow>(new CommandDefinition(
                    "SELECT Id, Name FROM TvFranchises WHERE Id=@Id;", new { Id = id }, transaction, cancellationToken: cancellationToken)))?.ToCatalogGroup();
                if (group is null) throw new CollectionValidationException("The selected TV franchise does not exist.");
            }
            else if (selection.Name is not null)
            {
                var name = string.Join(' ', selection.Name.Normalize(NormalizationForm.FormKC).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
                if (name.Length is 0 or > 200) throw new CollectionValidationException("Enter a franchise name of at most 200 characters.");
                group = (await connection.QuerySingleAsync<TvFranchiseRow>(new CommandDefinition(
                    """
                    INSERT INTO TvFranchises (Name, NormalizedName) VALUES (@Name, @Normalized)
                    ON CONFLICT (NormalizedName) DO UPDATE SET NormalizedName=excluded.NormalizedName
                    RETURNING Id, Name;
                    """, new { Name = name, Normalized = name.ToUpperInvariant() }, transaction, cancellationToken: cancellationToken))).ToCatalogGroup();
            }
        }
        await connection.ExecuteAsync(new CommandDefinition("UPDATE Collection SET TvFranchiseId=@GroupId WHERE Id=@Id;",
            new { GroupId = group?.Id, item.Id }, transaction, cancellationToken: cancellationToken));
        return item with { TvFranchiseId = group?.Id, TvFranchise = group };
    }

    private static async Task<IReadOnlyList<CollectionItem>> AttachTvFranchisesAsync(SqliteConnection connection,
        IReadOnlyList<CollectionItem> items, CancellationToken cancellationToken, SqliteTransaction? transaction)
    {
        var ids = items.Where(item => item.MediaType == MediaType.TvSeries).Select(item => item.TvFranchiseId).OfType<long>().Distinct().ToArray();
        if (ids.Length == 0) return items;
        var groups = (await connection.QueryAsync<TvFranchiseRow>(new CommandDefinition(
            "SELECT Id, Name FROM TvFranchises WHERE Id IN @Ids;", new { Ids = ids }, transaction, cancellationToken: cancellationToken)))
            .ToDictionary(row => row.Id, row => row.ToCatalogGroup());
        return items.Select(item => item with { TvFranchise = item.MediaType == MediaType.TvSeries && item.TvFranchiseId is long id ? groups.GetValueOrDefault(id) : null }).ToArray();
    }
}
