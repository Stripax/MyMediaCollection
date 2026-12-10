using Dapper;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class VersionHistoryRepository
{
    public async Task<string?> DeleteWithUndoAsync(long id, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        using var transaction = connection.BeginTransaction(deferred: false);
        await connection.ExecuteAsync(new CommandDefinition(
            "DELETE FROM VersionHistoryUndo WHERE DeletedAt < strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day');",
            transaction: transaction, cancellationToken: cancellationToken));
        var entry = await connection.QuerySingleOrDefaultAsync<VersionHistoryEntry>(new CommandDefinition(
            "DELETE FROM VersionHistory WHERE Id=@Id RETURNING Id,VersionNumber,Description,CreatedAt,UserId;",
            new { Id = id }, transaction, cancellationToken: cancellationToken));
        if (entry is null) return null;
        var token = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
        await connection.ExecuteAsync(new CommandDefinition("""
            INSERT INTO VersionHistoryUndo (Token,EntryId,VersionNumber,Description,CreatedAt,UserId,DeletedAt)
            VALUES (@Token,@Id,@VersionNumber,@Description,@CreatedAt,@UserId,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
            """, new { Token = token, entry.Id, entry.VersionNumber, entry.Description, entry.CreatedAt, entry.UserId }, transaction, cancellationToken: cancellationToken));
        transaction.Commit();
        return token;
    }

    public async Task<VersionHistoryEntry?> UndoDeleteAsync(long id, string token, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        using var transaction = connection.BeginTransaction(deferred: false);
        var entry = await connection.QuerySingleOrDefaultAsync<VersionHistoryEntry>(new CommandDefinition("""
            SELECT EntryId AS Id,VersionNumber,Description,CreatedAt,UserId FROM VersionHistoryUndo
            WHERE EntryId=@Id AND Token=@Token AND DeletedAt >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day');
            """, new { Id = id, Token = token }, transaction, cancellationToken: cancellationToken));
        if (entry is null) return null;
        var existing = await connection.QueryAsync<VersionHistoryEntry>(new CommandDefinition(
            "SELECT Id,VersionNumber,Description,CreatedAt,UserId FROM VersionHistory;", transaction: transaction, cancellationToken: cancellationToken));
        if (existing.Any(other => other.Id == entry.Id || string.Equals(other.VersionNumber, entry.VersionNumber, StringComparison.OrdinalIgnoreCase) ||
                VersionNumber.IsValid(other.VersionNumber) && VersionNumber.IsValid(entry.VersionNumber) && VersionNumber.Compare(other.VersionNumber, entry.VersionNumber) == 0))
            throw new VersionNumberException("version_undo_conflict");
        await connection.ExecuteAsync(new CommandDefinition("""
            INSERT INTO VersionHistory (Id,VersionNumber,Description,CreatedAt,UserId)
            VALUES (@Id,@VersionNumber,@Description,@CreatedAt,@UserId);
            DELETE FROM VersionHistoryUndo WHERE EntryId=@Id AND Token=@Token;
            """, new { entry.Id, entry.VersionNumber, entry.Description, entry.CreatedAt, entry.UserId, Token = token }, transaction, cancellationToken: cancellationToken));
        transaction.Commit();
        return entry;
    }

    public async Task FinalizeDeleteAsync(long id, string token, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await connection.ExecuteAsync(new CommandDefinition("DELETE FROM VersionHistoryUndo WHERE EntryId=@Id AND Token=@Token;",
            new { Id = id, Token = token }, cancellationToken: cancellationToken));
    }
}
