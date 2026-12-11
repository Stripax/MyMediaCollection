using Microsoft.Extensions.Caching.Memory;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Services;

public sealed class MusicArtistService(DiscogsClient discogs, CollectionRepository repository, IMemoryCache cache, IConfiguration configuration)
{
    public async Task<bool> EnsureAsync(IReadOnlyList<CollectionItem> items, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(configuration["Discogs:ConsumerKey"]) || string.IsNullOrWhiteSpace(configuration["Discogs:ConsumerSecret"])) return false;
        var changed = false;
        foreach (var id in items.Where(item => item.MediaType==MediaType.Music && item.Music is { DiscogsId: >0, Artists:null }).Select(item=>item.Music!.DiscogsId!.Value).Distinct())
        {
            var key=$"discogs-artists-retry:{id}";
            if (cache.TryGetValue(key,out _)) continue;
            try
            {
                var details=await discogs.DetailsAsync(id,ct);
                changed |= await repository.CacheMusicArtistsAsync(id,details,ct);
            }
            catch (DiscogsException) { cache.Set(key,true,TimeSpan.FromMinutes(2)); }
        }
        return changed;
    }
}
