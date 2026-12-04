using Microsoft.Extensions.Caching.Memory;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Services;

public sealed class CatalogGroupService(TmdbClient tmdb, IgdbClient igdb, CollectionRepository repository,
    IMemoryCache cache, IConfiguration configuration)
{
    public async Task<bool> EnsureGroupsAsync(IReadOnlyList<CollectionItem> items, CancellationToken cancellationToken)
    {
        var missing = items.SelectMany(item =>
            (item.MediaType == MediaType.Movie
                ? item.CollectionContents.Select(entry => (Source: "TMDB", Id: entry.TmdbId, Metadata: entry.SourceMetadata))
                    .Append((Source: "TMDB", Id: item.TmdbId, Metadata: item.SourceMetadata))
                : item.MediaType == MediaType.VideoGame
                    ? [(Source: "IGDB", Id: item.IgdbId, Metadata: item.SourceMetadata)] :
                    Enumerable.Empty<(string Source, long? Id, CollectionSourceMetadata? Metadata)>()))
            .Where(entry => entry.Id is > 0 and <= int.MaxValue && entry.Metadata?.Groups is null)
            .DistinctBy(entry => (entry.Source, entry.Id)).ToArray();
        var changed = 0;
        await Parallel.ForEachAsync(missing, new ParallelOptions { MaxDegreeOfParallelism = 3, CancellationToken = cancellationToken }, async (entry, token) =>
        {
            var configured = entry.Source == "TMDB"
                ? !string.IsNullOrWhiteSpace(configuration["Tmdb:ApiKey"]) || !string.IsNullOrWhiteSpace(configuration["Tmdb:ReadAccessToken"])
                : !string.IsNullOrWhiteSpace(configuration["Igdb:ClientId"]) && !string.IsNullOrWhiteSpace(configuration["Igdb:ClientSecret"]);
            var key = $"catalog-group-retry:{entry.Source}:{entry.Id}";
            if (!configured || cache.TryGetValue(key, out _)) return;
            try
            {
                var groups = entry.Source == "TMDB"
                    ? (await tmdb.DetailsAsync(MediaType.Movie, (int)entry.Id!.Value, "en-US", token)).Groups
                    : (await igdb.DetailsAsync((int)entry.Id!.Value, token)).Groups;
                await repository.CacheCatalogGroupsAsync(entry.Source, entry.Id!.Value, groups ?? [], "en-US", token);
                Interlocked.Exchange(ref changed, 1);
            }
            catch (Exception exception) when (exception is TmdbException or IgdbException)
            { cache.Set(key, true, TimeSpan.FromMinutes(2)); }
        });
        return changed != 0;
    }
}
