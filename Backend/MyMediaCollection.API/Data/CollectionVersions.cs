using System.Text.Json;
using Dapper;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    public async Task<CollectionItem?> AddVersionAsync(long itemId, CreateCollectionItemRequest request,
        CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        using var transaction = connection.BeginTransaction(deferred: false);
        var item = (await ReadItemsAsync(connection, cancellationToken, transaction)).FirstOrDefault(item => item.Id == itemId);
        if (item is null) return null;
        if (item.MediaType is not (MediaType.Movie or MediaType.TvSeries or MediaType.VideoGame or MediaType.Book) || request.MediaType != item.MediaType)
            throw new CollectionValidationException("Select a platform or format for this item's category.");
        var version = new CollectionVersion
        {
            CollectionItemId = itemId, MediaFormat = request.MediaFormat, Platform = request.Platform,
            Store = request.IsPhysical == true ? null : request.Store,
            IsPhysical = item.MediaType == MediaType.VideoGame ? request.IsPhysical ?? false : null,
            IsCompleteBox = item.MediaType == MediaType.TvSeries && !item.IsCollection && request.IsCompleteBox == true,
            Info = string.IsNullOrWhiteSpace(request.Info) ? null : request.Info.Trim()
        };
        version = version with { OwnedSeasons = VersionSeasons(item, request, version) };
        if (item.Versions.Any(existing => CollectionDuplicates.SameVersion(item.MediaType, existing, version)))
            throw new DuplicateCollectionItemException(item);
        await connection.ExecuteAsync(new CommandDefinition(
            """
            INSERT INTO CollectionVersions (CollectionItemId, MediaFormat, Platform, Store, IsPhysical, IsCompleteBox, OwnedSeasonsJson, Info, CreatedAt, UpdatedAt)
            VALUES (@CollectionItemId, @MediaFormat, @Platform, @Store, @IsPhysical, @IsCompleteBox, @OwnedSeasonsJson, @Info,
                strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
            UPDATE Collection SET UpdatedAt=strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE Id=@CollectionItemId;
            """, new { version.CollectionItemId, version.MediaFormat, version.Platform, version.Store, version.IsPhysical,
                version.IsCompleteBox, OwnedSeasonsJson = JsonSerializer.Serialize(version.OwnedSeasons), version.Info },
            transaction, cancellationToken: cancellationToken));
        var result = (await ReadItemsAsync(connection, cancellationToken, transaction)).Single(item => item.Id == itemId);
        transaction.Commit();
        return result with { VersionAdded = true };
    }

    public async Task<(CollectionItem? Item, string? Error, string? UndoToken)> DeleteVersionAsync(long itemId, long versionId,
        string deletionToken, CancellationToken cancellationToken, bool undo = false)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        using var transaction = connection.BeginTransaction(deferred: false);
        var item = (await ReadItemsAsync(connection, cancellationToken, transaction)).FirstOrDefault(item => item.Id == itemId);
        var version = item?.Versions.FirstOrDefault(version => version.Id == versionId);
        if (item is null || version is null || item.MediaType is not (MediaType.Movie or MediaType.TvSeries or MediaType.VideoGame or MediaType.Book)) return (null, null, null);
        if (version.DeletionToken != deletionToken) return (null, "collection_version_changed", null);
        if (item.Loans?.Any(loan => loan.VersionId == versionId) == true) return (null, "loan_active", null);
        if (item.Versions.Count <= 1) return (null, "collection_last_version", null);
        string? undoToken = null;
        if (undo)
        {
            undoToken = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
            await connection.ExecuteAsync(new CommandDefinition(
                """
                DELETE FROM CollectionVersionUndo WHERE DeletedAt < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day');
                INSERT INTO CollectionVersionUndo (Token, CollectionItemId, VersionJson, DeletedAt)
                VALUES (@Token, @ItemId, @VersionJson, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
                """, new { Token = undoToken, ItemId = itemId, VersionJson = JsonSerializer.Serialize(version) }, transaction,
                cancellationToken: cancellationToken));
        }

        if (versionId == 0)
        {
            var replacement = item.Versions.First(version => version.Id > 0);
            await connection.ExecuteAsync(new CommandDefinition(
                """
                UPDATE Collection SET MediaFormat=@MediaFormat, Platform=@Platform, Store=@Store,
                    IsPhysical=@IsPhysical, IsCompleteBox=@IsCompleteBox, Info=@Info,
                    UpdatedAt=strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE Id=@ItemId;
                DELETE FROM CollectionSeasons WHERE CollectionItemId=@ItemId;
                DELETE FROM CollectionVersions WHERE Id=@Id AND CollectionItemId=@ItemId;
                UPDATE Loans SET VersionId=0 WHERE CollectionItemId=@ItemId AND VersionId=@Id AND ReturnedAt IS NULL;
                """, new { ItemId = itemId, replacement.Id, replacement.MediaFormat, replacement.Platform,
                    replacement.Store, replacement.IsPhysical, replacement.IsCompleteBox, replacement.Info }, transaction,
                cancellationToken: cancellationToken));
            foreach (var season in replacement.OwnedSeasons)
                await connection.ExecuteAsync(new CommandDefinition(
                    "INSERT INTO CollectionSeasons (CollectionItemId, SeasonNumber, MediaFormat) VALUES (@ItemId, @SeasonNumber, @MediaFormat);",
                    new { ItemId = itemId, season.SeasonNumber, season.MediaFormat }, transaction, cancellationToken: cancellationToken));
        }
        else
            await connection.ExecuteAsync(new CommandDefinition(
                """
                DELETE FROM CollectionVersions WHERE Id=@VersionId AND CollectionItemId=@ItemId;
                UPDATE Collection SET UpdatedAt=strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE Id=@ItemId;
                """, new { ItemId = itemId, VersionId = versionId }, transaction, cancellationToken: cancellationToken));

        var result = (await ReadItemsAsync(connection, cancellationToken, transaction)).Single(item => item.Id == itemId);
        transaction.Commit();
        return (result, null, undoToken);
    }

    private static async Task<IReadOnlyList<CollectionItem>> AttachVersionsAsync(SqliteConnection connection,
        SqliteTransaction? transaction, IReadOnlyList<CollectionItem> items, CancellationToken cancellationToken)
    {
        if (items.Count == 0) return items;
        var versions = (await connection.QueryAsync<CollectionVersion>(new CommandDefinition(
            "SELECT * FROM CollectionVersions WHERE CollectionItemId IN @Ids ORDER BY Id;",
            new { Ids = items.Select(item => item.Id).ToArray() }, transaction, cancellationToken: cancellationToken)))
            .Select(version => version with { OwnedSeasons = JsonSerializer.Deserialize<OwnedSeason[]>(version.OwnedSeasonsJson ?? "[]") ?? [] })
            .ToLookup(version => version.CollectionItemId);
        return items.Select(item => item with { Versions = new[] { CollectionVersion.Original(item) }.Concat(versions[item.Id]).ToArray() }).ToArray();
    }

    private static async Task<CollectionItem> MergeCreatedAsync(SqliteConnection connection, SqliteTransaction transaction,
        CollectionItem item, CancellationToken cancellationToken)
    {
        var candidates = await ReadItemsAsync(connection, cancellationToken, transaction, item.MediaType);
        var related = candidates.Where(candidate => CollectionDuplicates.SameItem(item, candidate)).ToArray();
        var duplicate = related.FirstOrDefault(candidate => CollectionDuplicates.Matches(item, candidate));
        if (duplicate is not null) throw new DuplicateCollectionItemException(duplicate);
        if (item.MediaType is not (MediaType.Movie or MediaType.TvSeries or MediaType.VideoGame or MediaType.Book) || related.Length == 0) return item;
        var existing = related.OrderBy(candidate => candidate.Id).First();
        foreach (var version in item.Versions)
            await connection.ExecuteAsync(new CommandDefinition(
                """
                INSERT INTO CollectionVersions (CollectionItemId, MediaFormat, Platform, Store, IsPhysical, IsCompleteBox, OwnedSeasonsJson, Info, CreatedAt, UpdatedAt)
                VALUES (@CollectionItemId, @MediaFormat, @Platform, @Store, @IsPhysical, @IsCompleteBox, @OwnedSeasonsJson, @Info, @CreatedAt, @UpdatedAt);
                """,
                new { CollectionItemId = existing.Id, version.MediaFormat, version.Platform, version.Store, version.IsPhysical,
                    version.IsCompleteBox, OwnedSeasonsJson = JsonSerializer.Serialize(version.OwnedSeasons), version.Info, version.CreatedAt, version.UpdatedAt },
                transaction, cancellationToken: cancellationToken));
        await connection.ExecuteAsync(new CommandDefinition(
            """
            UPDATE Collection SET UpdatedAt = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                TmdbMetadataId = COALESCE(TmdbMetadataId, @TmdbMetadataId),
                IgdbMetadataId = COALESCE(IgdbMetadataId, @IgdbMetadataId)
            WHERE Id = @CollectionItemId;
            INSERT INTO CollectionManualCatalogGroups (CollectionId,Source,GroupId,Name)
            SELECT @CollectionItemId,Source,GroupId,Name FROM CollectionManualCatalogGroups WHERE CollectionId=@Id
            ON CONFLICT (CollectionId,Source,GroupId) DO NOTHING;
            INSERT INTO CollectionUserRatings (CollectionId,Rating)
            SELECT @CollectionItemId,Rating FROM CollectionUserRatings WHERE CollectionId=@Id
            ON CONFLICT (CollectionId) DO NOTHING;
            DELETE FROM Collection WHERE Id = @Id;
            """,
            new { CollectionItemId = existing.Id, item.Id, item.TmdbMetadataId, item.IgdbMetadataId }, transaction, cancellationToken: cancellationToken));
        return (await ReadItemsAsync(connection, cancellationToken, transaction, item.MediaType)).Single(candidate => candidate.Id == existing.Id) with { VersionAdded = true };
    }

    public async Task<int> ConsolidateVersionsAsync(CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        using var transaction = connection.BeginTransaction(deferred: false);
        var merged = 0;
        var items = (await ReadItemsAsync(connection, cancellationToken, transaction)).ToList();
        var ids = items.Where(item => item.MediaType is MediaType.Movie or MediaType.TvSeries or MediaType.VideoGame or MediaType.Book)
            .Select(item => item.Id).OrderDescending().ToArray();
        foreach (var id in ids)
        {
            var item = items.FirstOrDefault(item => item.Id == id);
            if (item is null) continue;
            var related = items.Where(other => CollectionDuplicates.SameItem(item, other)).ToArray();
            // Preserve historical exact duplicates rather than silently discarding any copy.
            if (related.Length == 0 || related.Any(other => CollectionDuplicates.Matches(item, other))) continue;
            var saved = await MergeCreatedAsync(connection, transaction, item, cancellationToken);
            items.RemoveAll(candidate => candidate.Id == item.Id || candidate.Id == saved.Id);
            items.Add(saved);
            merged++;
        }
        transaction.Commit();
        return merged;
    }

    private static IReadOnlyList<OwnedSeason> VersionSeasons(CollectionItem item,
        CreateCollectionItemRequest request, CollectionVersion existing)
    {
        var completeBox = request.IsCompleteBox ?? existing.IsCompleteBox;
        IReadOnlyList<OwnedSeason> seasons = request.OwnedSeasons ?? existing.OwnedSeasons;
        if (item.MediaType != MediaType.TvSeries || item.IsCollection) seasons = [];
        else if (completeBox)
        {
            var known = item.SourceMetadata?.Seasons.Select(season => season.SeasonNumber).ToArray() ?? [];
            if (known.Length == 0 && item.SourceMetadata?.NumberOfSeasons is > 0 and <= 1000)
                known = Enumerable.Range(1, item.SourceMetadata.NumberOfSeasons.Value).ToArray();
            seasons = known.Concat(seasons.Select(season => season.SeasonNumber)).Distinct().Order()
                .Select(number => seasons.FirstOrDefault(season => season.SeasonNumber == number)
                    ?? new OwnedSeason { SeasonNumber = number, MediaFormat = request.MediaFormat!.Value }).ToArray();
        }
        return seasons;
    }

    private static async Task SaveVersionAsync(SqliteConnection connection, SqliteTransaction transaction, CollectionItem item,
        CreateCollectionItemRequest request, CancellationToken cancellationToken)
    {
        var existing = item.Versions.Single(version => version.Id == request.VersionId);
        var completeBox = request.IsCompleteBox ?? existing.IsCompleteBox;
        var seasons = VersionSeasons(item, request, existing);
        await connection.ExecuteAsync(new CommandDefinition(
            """
            UPDATE CollectionVersions SET MediaFormat=@MediaFormat, Platform=@Platform, Store=@Store,
                IsPhysical=@IsPhysical, IsCompleteBox=@IsCompleteBox, OwnedSeasonsJson=@OwnedSeasonsJson, Info=@Info,
                UpdatedAt = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            WHERE CollectionItemId=@ItemId AND Id=@VersionId;
            """,
            new { ItemId = item.Id, request.VersionId, request.MediaFormat, request.Platform,
                Store = request.IsPhysical == true ? null : request.Store,
                IsPhysical = request.MediaType == MediaType.VideoGame ? request.IsPhysical ?? false : (bool?)null,
                IsCompleteBox = completeBox,
                OwnedSeasonsJson = JsonSerializer.Serialize(seasons),
                Info = string.IsNullOrWhiteSpace(request.Info) ? null : request.Info.Trim() }, transaction, cancellationToken: cancellationToken));
    }
}
