using Microsoft.Extensions.Caching.Memory;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Services;

public sealed class CatalogRatingService(TmdbClient tmdb, IgdbClient igdb, BggClient bgg, CollectionRepository repository, IMemoryCache cache, IConfiguration configuration)
{
    public async Task<bool> EnsureAsync(IReadOnlyList<CollectionItem> items, CancellationToken cancellationToken)
    {
        var targets = items.SelectMany(item => item.CollectionContents.Select(entry => (Source: "TMDB", Id: entry.TmdbId, Type: item.MediaType, Metadata: entry.SourceMetadata))
            .Append((Source: item.MediaType == MediaType.VideoGame ? "IGDB" : item.MediaType == MediaType.BoardGame ? "BGG" : "TMDB", Id: item.MediaType == MediaType.VideoGame ? item.IgdbId : item.MediaType == MediaType.BoardGame ? item.BggId : item.TmdbId, Type: item.MediaType, Metadata: item.SourceMetadata)))
            .Where(entry => entry.Id is > 0 and <= int.MaxValue &&
                (entry.Metadata?.Classifications is null ||
                 entry.Source == "TMDB" && (entry.Metadata.LocalizedClassifications?.ContainsKey("fi") != true || entry.Metadata.LocalizedClassifications?.ContainsKey("en") != true) ||
                 !DateTimeOffset.TryParse(entry.Metadata?.RatingsFetchedAt, out var fetched) || fetched < DateTimeOffset.UtcNow.AddHours(-24)))
            .DistinctBy(entry => (entry.Source, entry.Id, entry.Type)).ToArray();
        var changed = 0;
        await Parallel.ForEachAsync(targets, new ParallelOptions { MaxDegreeOfParallelism = 3, CancellationToken = cancellationToken }, async (entry, token) =>
        {
            var configured = entry.Source switch
            {
                "TMDB" => !string.IsNullOrWhiteSpace(configuration["Tmdb:ApiKey"]) || !string.IsNullOrWhiteSpace(configuration["Tmdb:ReadAccessToken"]),
                "IGDB" => !string.IsNullOrWhiteSpace(configuration["Igdb:ClientId"]) && !string.IsNullOrWhiteSpace(configuration["Igdb:ClientSecret"]),
                _ => !string.IsNullOrWhiteSpace(configuration["Bgg:ApiKey"])
            };
            var key = $"catalog-rating-retry:{entry.Source}:{entry.Id}:{entry.Type}";
            if (!configured || cache.TryGetValue(key, out _)) return;
            try
            {
                SourceRating? rating;
                CatalogClassifications? classifications;
                if (entry.Source == "TMDB")
                {
                    var details = await tmdb.DetailsAsync(entry.Type, (int)entry.Id!.Value, "en-US", token);
                    rating = details.Ratings;
                    classifications = details.Classifications;
                }
                else if (entry.Source == "IGDB")
                {
                    var details = await igdb.DetailsAsync((int)entry.Id!.Value, token);
                    rating = details.Ratings;
                    classifications = details.Classifications;
                }
                else
                {
                    var details = await bgg.DetailsAsync((int)entry.Id!.Value, token);
                    rating = details.Ratings;
                    classifications = details.Classifications;
                }
                await repository.CacheClassificationsAsync(entry.Source, entry.Id!.Value, entry.Type, "en", classifications ?? new(), token);
                await repository.CacheRatingsAsync(entry.Source, entry.Id!.Value, entry.Type, rating, token);
                Interlocked.Exchange(ref changed, 1);
                if (entry.Source == "TMDB")
                {
                    var finnish = await tmdb.DetailsAsync(entry.Type, (int)entry.Id!.Value, "fi-FI", token);
                    await repository.CacheClassificationsAsync(entry.Source, entry.Id!.Value, entry.Type, "fi", finnish.Classifications ?? new(), token);
                }
            }
            catch (Exception exception) when (exception is TmdbException or IgdbException or BggException) { cache.Set(key, true, TimeSpan.FromMinutes(2)); }
        });
        return changed != 0;
    }
}
