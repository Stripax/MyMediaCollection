using Dapper;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class VersionHistoryRepository(IConfiguration configuration, IWebHostEnvironment environment)
{
    private SqliteConnection CreateConnection()
    {
        var settings = new SqliteConnectionStringBuilder(configuration.GetConnectionString("Collection")
            ?? throw new InvalidOperationException("The Collection connection string is missing."));
        if (!Path.IsPathRooted(settings.DataSource)) settings.DataSource = Path.Combine(environment.ContentRootPath, settings.DataSource);
        settings.Mode = SqliteOpenMode.ReadWrite;
        settings.ForeignKeys = true;
        return new SqliteConnection(settings.ToString());
    }

    public async Task<IReadOnlyList<VersionHistoryEntry>> GetAllAsync(CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        return (await connection.QueryAsync<VersionHistoryEntry>(new CommandDefinition(
            "SELECT Id, VersionNumber, Description, CreatedAt, UserId FROM VersionHistory ORDER BY Id DESC;",
            cancellationToken: cancellationToken))).AsList();
    }

    public async Task<VersionHistoryEntry> CreateAsync(CreateVersionHistoryRequest request, CancellationToken cancellationToken)
    {
        var number = request.VersionNumber.Trim();
        if (!VersionNumber.IsValid(number)) throw new VersionNumberException("version_invalid");
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        // Serialize the comparison and insert so concurrent additions cannot
        // both validate against the same outdated latest version.
        using var transaction = connection.BeginTransaction(deferred: false);
        var versions = (await connection.QueryAsync<string>(new CommandDefinition(
            "SELECT VersionNumber FROM VersionHistory;", transaction: transaction, cancellationToken: cancellationToken)))
            .Where(VersionNumber.IsValid).ToArray();
        if (versions.Any(version => VersionNumber.Compare(number, version) == 0))
            throw new VersionNumberException("version_exists");
        var current = versions.Aggregate((string?)null, (latest, version) => latest is null || VersionNumber.Compare(version, latest) > 0 ? version : latest);
        if (current is not null && VersionNumber.Compare(number, current) <= 0)
            throw new VersionNumberException("version_not_newer", current);
        var entry = await connection.QuerySingleAsync<VersionHistoryEntry>(new CommandDefinition(
            """
            INSERT INTO VersionHistory (Id, VersionNumber, Description)
            VALUES ((SELECT COALESCE(MAX(Id),0)+1 FROM (SELECT Id FROM VersionHistory UNION ALL SELECT EntryId AS Id FROM VersionHistoryUndo)), @VersionNumber, @Description)
            RETURNING Id, VersionNumber, Description, CreatedAt, UserId;
            """, new { VersionNumber = number, Description = request.Description.Trim() },
            transaction, cancellationToken: cancellationToken));
        transaction.Commit();
        return entry;
    }

    public async Task<VersionHistoryEntry?> UpdateAsync(long id, CreateVersionHistoryRequest request, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        return await connection.QuerySingleOrDefaultAsync<VersionHistoryEntry>(new CommandDefinition(
            """
            UPDATE VersionHistory SET VersionNumber=@VersionNumber, Description=@Description WHERE Id=@Id
            RETURNING Id, VersionNumber, Description, CreatedAt, UserId;
            """, new { Id = id, VersionNumber = request.VersionNumber.Trim(), Description = request.Description.Trim() },
            cancellationToken: cancellationToken));
    }

    public async Task<bool> DeleteAsync(long id, CancellationToken cancellationToken)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        return await connection.ExecuteAsync(new CommandDefinition("DELETE FROM VersionHistory WHERE Id=@Id;",
            new { Id = id }, cancellationToken: cancellationToken)) > 0;
    }
}
