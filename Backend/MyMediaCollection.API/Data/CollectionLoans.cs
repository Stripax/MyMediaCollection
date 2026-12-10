using Dapper;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Models;
namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    private static bool CanLend(CollectionItem item, CollectionVersion version) => item.MediaType switch
    {
        MediaType.VideoGame => version.IsPhysical == true,
        MediaType.Movie or MediaType.TvSeries => version.MediaFormat is MediaFormat.Dvd or MediaFormat.BluRay or MediaFormat.UltraHdBluRay or MediaFormat.ThreeDBluRay or MediaFormat.Other,
        MediaType.BoardGame => true,
        MediaType.Music => version.MediaFormat is MediaFormat.Cd or MediaFormat.Vinyl or MediaFormat.Cassette,
        MediaType.Book => version.MediaFormat is MediaFormat.Hardcover or MediaFormat.Paperback,
        _ => false
    };

    public async Task<IReadOnlyList<LoanEntry>> GetLoansAsync(CancellationToken ct)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(ct);
        return (await connection.QueryAsync<LoanEntry>(new CommandDefinition("SELECT l.Id,l.CollectionItemId,l.VersionId,l.Borrower,l.CreatedAt,l.UserId FROM Loans l JOIN Collection c ON c.Id=l.CollectionItemId WHERE l.ReturnedAt IS NULL AND c.DeletedAt IS NULL ORDER BY l.CreatedAt DESC,l.Id DESC;", cancellationToken: ct))).AsList();
    }

    public async Task<LoanEntry> CreateLoanAsync(CreateLoanRequest request, CancellationToken ct)
    {
        var borrower = request.Borrower.Trim();
        if (borrower.Length is 0 or > 200) throw new LoanConflictException("loan_borrower_required");
        await using var connection = CreateConnection();
        await connection.OpenAsync(ct);
        using var transaction = connection.BeginTransaction(deferred: false);
        var item = (await ReadItemsAsync(connection, ct, transaction)).FirstOrDefault(item => item.Id == request.CollectionItemId);
        var version = item?.Versions.FirstOrDefault(version => version.Id == request.VersionId);
        if (item is null || version is null) throw new LoanConflictException("loan_item_unavailable");
        if (!CanLend(item, version)) throw new LoanConflictException("loan_physical_only");
        if (item.Loans?.Any(loan => loan.VersionId == version.Id) == true) throw new LoanConflictException("loan_already_lent");
        var loan = await connection.QuerySingleAsync<LoanEntry>(new CommandDefinition("""
            INSERT INTO Loans(CollectionItemId,VersionId,Borrower,CreatedAt)
            VALUES(@CollectionItemId,@VersionId,@Borrower,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            RETURNING Id,CollectionItemId,VersionId,Borrower,CreatedAt,UserId;
            """, new { request.CollectionItemId, request.VersionId, Borrower = borrower }, transaction, cancellationToken: ct));
        transaction.Commit();
        return loan;
    }

    public async Task<bool> ReturnLoanAsync(long id, CancellationToken ct)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(ct);
        return await connection.ExecuteAsync(new CommandDefinition("UPDATE Loans SET ReturnedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE Id=@Id AND ReturnedAt IS NULL;", new { Id = id }, cancellationToken: ct)) > 0;
    }

    private static async Task<IReadOnlyList<CollectionItem>> AttachLoansAsync(SqliteConnection connection, IReadOnlyList<CollectionItem> items, CancellationToken ct, SqliteTransaction? transaction)
    {
        if (items.Count == 0) return items;
        var loans = (await connection.QueryAsync<LoanEntry>(new CommandDefinition("SELECT Id,CollectionItemId,VersionId,Borrower,CreatedAt,UserId FROM Loans WHERE ReturnedAt IS NULL AND CollectionItemId IN @Ids ORDER BY Id;", new { Ids = items.Select(item => item.Id).ToArray() }, transaction, cancellationToken: ct))).ToLookup(loan => loan.CollectionItemId);
        return items.Select(item => item with { Loans = loans[item.Id].Any() ? loans[item.Id].ToArray() : null }).ToArray();
    }

    private static void ValidateLoanedVersions(CollectionItem before, CollectionItem after)
    {
        foreach (var loan in before.Loans ?? [])
        {
            var oldVersion = before.Versions.Single(version => version.Id == loan.VersionId);
            var version = after.Versions.FirstOrDefault(version => version.Id == loan.VersionId);
            if (version is null || before.MediaType != after.MediaType || !CanLend(after, version) || version.MediaFormat != oldVersion.MediaFormat || version.Platform != oldVersion.Platform)
                throw new LoanConflictException("loan_active");
        }
    }
}
