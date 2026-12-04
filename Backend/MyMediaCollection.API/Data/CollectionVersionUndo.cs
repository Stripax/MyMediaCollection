using System.Text.Json;
using Dapper;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    public async Task<CollectionItem?> UndoVersionDeleteAsync(long itemId, string token, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        using var transaction = connection.BeginTransaction(deferred: false);
        var item = (await ReadItemsAsync(connection, cancellationToken, transaction)).FirstOrDefault(item => item.Id == itemId);
        if (item is null) return null;
        var json = await connection.QuerySingleOrDefaultAsync<string>(new CommandDefinition(
            """
            SELECT VersionJson FROM CollectionVersionUndo WHERE CollectionItemId=@ItemId AND Token=@Token
                AND DeletedAt >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day');
            """, new { ItemId = itemId, Token = token }, transaction, cancellationToken: cancellationToken));
        if (json is null) return null;
        var version = JsonSerializer.Deserialize<CollectionVersion>(json)!;
        if (item.Versions.Any(existing => CollectionDuplicates.SameVersion(item.MediaType, existing, version)))
            throw new DuplicateCollectionItemException(item);
        // Restore only the removed ownership. Later edits and primary-version promotions remain intact.
        await connection.ExecuteAsync(new CommandDefinition(
            """
            INSERT INTO CollectionVersions (CollectionItemId, MediaFormat, Platform, Store, IsPhysical, IsCompleteBox, OwnedSeasonsJson, Info, CreatedAt, UpdatedAt)
            VALUES (@ItemId, @MediaFormat, @Platform, @Store, @IsPhysical, @IsCompleteBox, @OwnedSeasonsJson, @Info, @CreatedAt, @UpdatedAt);
            DELETE FROM CollectionVersionUndo WHERE CollectionItemId=@ItemId AND Token=@Token;
            UPDATE Collection SET UpdatedAt=strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE Id=@ItemId;
            """, new { ItemId = itemId, Token = token, version.MediaFormat, version.Platform, version.Store, version.IsPhysical,
                version.IsCompleteBox, OwnedSeasonsJson = JsonSerializer.Serialize(version.OwnedSeasons), version.Info,
                CreatedAt = version.CreatedAt?.ToString("O"), UpdatedAt = version.UpdatedAt?.ToString("O") },
            transaction, cancellationToken: cancellationToken));
        var result = (await ReadItemsAsync(connection, cancellationToken, transaction)).Single(item => item.Id == itemId);
        transaction.Commit();
        return result;
    }

    public async Task FinalizeVersionDeleteAsync(long itemId, string token, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await connection.ExecuteAsync(new CommandDefinition(
            "DELETE FROM CollectionVersionUndo WHERE CollectionItemId=@ItemId AND Token=@Token;",
            new { ItemId = itemId, Token = token }, cancellationToken: cancellationToken));
    }
}
