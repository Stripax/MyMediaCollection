using Microsoft.Data.Sqlite;

namespace MyMediaCollection.API.LocalWindows;

public static class CollectionBackup
{
    public static long Create(string sourcePath, string destinationPath)
    {
        sourcePath = Path.GetFullPath(sourcePath);
        destinationPath = Path.GetFullPath(destinationPath);
        if (!File.Exists(sourcePath)) throw new FileNotFoundException("Kokoelman tietokantaa ei löytynyt.", sourcePath);
        if (sourcePath.Equals(destinationPath, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Varmuuskopio ei voi korvata lähdetietokantaa.");
        Directory.CreateDirectory(Path.GetDirectoryName(destinationPath)!);
        // CreateNew protects existing collections even if the caller supplies the wrong path.
        using (File.Open(destinationPath, FileMode.CreateNew, FileAccess.Write, FileShare.None)) { }
        try
        {
            using var source = new SqliteConnection(new SqliteConnectionStringBuilder
            {
                DataSource = sourcePath, Mode = SqliteOpenMode.ReadOnly, Pooling = false
            }.ToString());
            using var destination = new SqliteConnection(new SqliteConnectionStringBuilder
            {
                DataSource = destinationPath, Mode = SqliteOpenMode.ReadWrite, Pooling = false
            }.ToString());
            source.Open();
            destination.Open();
            // SQLite's backup API includes committed WAL data, unlike copying just the .db file.
            source.BackupDatabase(destination);
            using var check = destination.CreateCommand();
            check.CommandText = "PRAGMA integrity_check;";
            if (!string.Equals(check.ExecuteScalar()?.ToString(), "ok", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Tietokannan eheystarkistus epäonnistui.");
            check.CommandText = "SELECT COUNT(*) FROM Collection;";
            return (long)check.ExecuteScalar()!;
        }
        catch
        {
            // Delete only the newly created incomplete backup, never the source or an existing file.
            File.Delete(destinationPath);
            throw;
        }
    }
}
