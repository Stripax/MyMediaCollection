using System.Text.Json;
using Dapper;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Data;

public sealed partial class CollectionRepository
{
    private sealed record MusicArtistMetadataRow(long Id, string MusicJson);
    public async Task<bool> CacheMusicArtistsAsync(int discogsId, MusicMetadata details, CancellationToken ct)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(ct);
        using var transaction = connection.BeginTransaction(deferred: false);
        var rows = await connection.QueryAsync<MusicArtistMetadataRow>(new CommandDefinition("SELECT Id,MusicJson FROM Collection WHERE MediaType=5 AND DeletedAt IS NULL AND json_extract(MusicJson,'$.DiscogsId')=@Id;",new {Id=discogsId},transaction,cancellationToken:ct));
        var changed = false;
        foreach (var row in rows)
        {
            var stored = JsonSerializer.Deserialize<MusicMetadata>(row.MusicJson);
            if (stored is null || stored.DiscogsId != details.DiscogsId || stored.Artists is not null) continue;
            var tracks = details.Tracklist.ToLookup(track => (track.Position,track.Title,track.Type));
            var updated = stored with
            {
                Artists = details.Artists ?? [], Artist = details.Artist,
                Tracklist = stored.Tracklist.Select(track => tracks[(track.Position,track.Title,track.Type)].FirstOrDefault() is { } source
                    ? track with { Artists=source.Artists,Artist=source.Artist } : track).ToArray()
            };
            changed |= await connection.ExecuteAsync(new CommandDefinition("UPDATE Collection SET MusicJson=@Json WHERE Id=@Id;",new {row.Id,Json=JsonSerializer.Serialize(updated)},transaction,cancellationToken:ct))>0;
        }
        transaction.Commit();
        return changed;
    }
}
