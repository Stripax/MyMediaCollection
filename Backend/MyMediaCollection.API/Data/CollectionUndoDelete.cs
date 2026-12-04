using Dapper;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    public async Task<string?> DeleteWithUndoAsync(long id, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        using var transaction = connection.BeginTransaction(deferred: false);
        // Bound retention for tabs closed before their notification expires.
        await connection.ExecuteAsync(new CommandDefinition(
            "DELETE FROM Collection WHERE DeletedAt < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day');",
            transaction: transaction, cancellationToken: cancellationToken));
        var token = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
        var changed = await connection.ExecuteAsync(new CommandDefinition(
            "UPDATE Collection SET DeletedAt=strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), UndoDeleteToken=@Token WHERE Id=@Id AND DeletedAt IS NULL;",
            new { Id = id, Token = token }, transaction, cancellationToken: cancellationToken));
        transaction.Commit();
        return changed == 1 ? token : null;
    }

    public async Task<CollectionItem?> UndoDeleteAsync(long id, string token, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        using var transaction = connection.BeginTransaction(deferred: false);
        var changed = await connection.ExecuteAsync(new CommandDefinition(
            """
            UPDATE Collection SET DeletedAt=NULL, UndoDeleteToken=NULL
            WHERE Id=@Id AND UndoDeleteToken=@Token
                AND DeletedAt >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day');
            """, new { Id = id, Token = token }, transaction, cancellationToken: cancellationToken));
        if (changed == 0) return null;
        var items = await ReadItemsAsync(connection, cancellationToken, transaction);
        var restored = items.Single(item => item.Id == id);
        var duplicate = items.FirstOrDefault(item => CollectionDuplicates.Matches(restored, item));
        if (duplicate is not null) throw new DuplicateCollectionItemException(duplicate);
        transaction.Commit();
        return restored;
    }

    public async Task FinalizeDeleteAsync(long id, string token, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await connection.ExecuteAsync(new CommandDefinition(
            "DELETE FROM Collection WHERE Id=@Id AND UndoDeleteToken=@Token AND DeletedAt IS NOT NULL;",
            new { Id = id, Token = token }, cancellationToken: cancellationToken));
    }
}
