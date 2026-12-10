using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.LocalWindows;

if (args.Length != 2) throw new ArgumentException("Supply the development database and demo output directory.");
var source = Path.GetFullPath(args[0]);
var output = Path.GetFullPath(args[1]);
var backups = Path.GetFullPath(Path.Combine(output, "../../../artifacts/demo-export"));
Directory.CreateDirectory(backups);
var snapshot = Path.Combine(backups, $"development-{DateTimeOffset.UtcNow:yyyyMMdd-HHmmssfff}.db");
CollectionBackup.Create(source, snapshot);
// Repository reads operate only on the snapshot; no controllers or HTTP services run.
var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = Environments.Production });
builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> {
    ["ConnectionStrings:Collection"] = $"Data Source={snapshot};Pooling=False"
});
var collection = await new CollectionRepository(builder.Configuration, builder.Environment).GetAllAsync(CancellationToken.None);
var history = await new VersionHistoryRepository(builder.Configuration, builder.Environment).GetAllAsync(CancellationToken.None);
var jsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true };
var privateKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
    "info", "userId", "createdAt", "updatedAt", "fetchedAt", "deletionToken", "userRating",
    "tmdbMetadataId", "igdbMetadataId", "bggMetadataId", "borrower", "undoToken"
};
void Sanitize(JsonNode? node) {
    if (node is JsonArray array) { foreach (var child in array) Sanitize(child); }
    if (node is not JsonObject obj) return;
    foreach (var key in obj.Select(pair => pair.Key).ToArray()) {
        if (key == "loans") obj[key] = new JsonArray();
        else if (privateKeys.Contains(key)) obj[key] = null;
        else Sanitize(obj[key]);
    }
}
var data = JsonSerializer.SerializeToNode(collection, jsonOptions)!;
Sanitize(data);
var releases = JsonSerializer.SerializeToNode(history.Select(entry => new {
    entry.Id, entry.VersionNumber, entry.Description, entry.CreatedAt, UserId = (string?)null
}), jsonOptions)!;
Directory.CreateDirectory(output);
await File.WriteAllTextAsync(Path.Combine(output, "collection.json"), data.ToJsonString(jsonOptions) + "\n");
await File.WriteAllTextAsync(Path.Combine(output, "version-history.json"), releases.ToJsonString(jsonOptions) + "\n");
Console.WriteLine($"Exported {collection.Count} items and {history.Count} release entries from the development snapshot. Personal notes, ratings, loans and ownership timestamps omitted.");
