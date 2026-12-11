using System.Net;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Services;

public sealed class DiscogsException(string code, int statusCode = 502) : Exception(code)
{
    public string Code { get; } = code;
    public int StatusCode { get; } = statusCode;
}

// Shared by all clients; keep authenticated traffic below Discogs' per-minute limit.
public sealed class DiscogsRequestGate
{
    public SemaphoreSlim Lock { get; } = new(1, 1);
    public DateTimeOffset NextRequest { get; set; }
}

public sealed class DiscogsClient(HttpClient http, IConfiguration configuration, IMemoryCache cache, DiscogsRequestGate gate)
{
    public async Task<DiscogsSearchPage> SearchAsync(string query, int page, CancellationToken ct)
    {
        var key = $"discogs:search:{query}:{page}";
        if (cache.TryGetValue(key, out DiscogsSearchPage? cached) && cached is not null) return cached;
        using var document = await GetAsync($"database/search?q={Uri.EscapeDataString(query)}&type=release&per_page=25&page={page}", ct);
        var root = document.RootElement;
        if (!root.TryGetProperty("results", out var results) || results.ValueKind != JsonValueKind.Array)
            throw new DiscogsException("discogs_unavailable");
        var items = results.EnumerateArray().Where(item => item.ValueKind == JsonValueKind.Object && Text(item, "type") == "release" && Number(item, "id") > 0)
            .Select(item => Map(item, true)).Where(item => !string.IsNullOrWhiteSpace(item.Title)).ToArray();
        var pages = root.TryGetProperty("pagination", out var pagination) ? Number(pagination, "pages") : null;
        var result = new DiscogsSearchPage(page, pages > page, items);
        cache.Set(key, result, TimeSpan.FromMinutes(5));
        return result;
    }

    public async Task<MusicMetadata> DetailsAsync(int id, CancellationToken ct)
    {
        var key = $"discogs:release:{id}";
        if (cache.TryGetValue(key, out MusicMetadata? cached) && cached is not null) return cached;
        using var document = await GetAsync($"releases/{id}", ct);
        var root = document.RootElement;
        if (Number(root, "id") != id || string.IsNullOrWhiteSpace(Text(root, "title")))
            throw new DiscogsException("discogs_unavailable");
        var result = Map(root, false);
        if (Number(root, "master_id") is > 0 and var masterId)
        {
            try
            {
                using var master = await GetAsync($"masters/{masterId}", ct);
                result = result with { OriginalYear = Number(master.RootElement, "year") is > 0 and var year ? year : null };
            }
            catch (DiscogsException)
            {
                // A missing/unavailable master leaves the original year unknown, not the pressing year.
            }
        }
        cache.Set(key, result, TimeSpan.FromMinutes(15));
        return result;
    }

    private async Task<JsonDocument> GetAsync(string path, CancellationToken ct)
    {
        var key = configuration["Discogs:ConsumerKey"];
        var secret = configuration["Discogs:ConsumerSecret"];
        if (string.IsNullOrWhiteSpace(key) || string.IsNullOrWhiteSpace(secret)) throw new DiscogsException("discogs_not_configured", 503);
        if (!key.All(char.IsAsciiLetterOrDigit) || !secret.All(char.IsAsciiLetterOrDigit)) throw new DiscogsException("discogs_credentials");
        await gate.Lock.WaitAsync(ct);
        try
        {
            var delay = gate.NextRequest - DateTimeOffset.UtcNow;
            if (delay > TimeSpan.Zero) await Task.Delay(delay, ct);
            using var request = new HttpRequestMessage(HttpMethod.Get, path);
            request.Headers.UserAgent.ParseAdd("MyMediaCollection/1.0");
            request.Headers.TryAddWithoutValidation("Authorization", $"Discogs key={key}, secret={secret}");
            using var response = await http.SendAsync(request, ct);
            gate.NextRequest = DateTimeOffset.UtcNow.AddMilliseconds(1100);
            if (!response.IsSuccessStatusCode)
            {
                if (response.StatusCode == HttpStatusCode.TooManyRequests)
                    gate.NextRequest = DateTimeOffset.UtcNow.Add(response.Headers.RetryAfter?.Delta ?? TimeSpan.FromSeconds(60));
                throw response.StatusCode switch
                {
                    HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => new DiscogsException("discogs_credentials"),
                    HttpStatusCode.NotFound => new DiscogsException("discogs_not_found", 404),
                    HttpStatusCode.TooManyRequests => new DiscogsException("discogs_rate_limited", 429),
                    _ => new DiscogsException("discogs_unavailable")
                };
            }
            var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
            if (document.RootElement.ValueKind != JsonValueKind.Object)
            {
                document.Dispose();
                throw new DiscogsException("discogs_unavailable");
            }
            return document;
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new DiscogsException("discogs_unavailable"); }
        catch (HttpRequestException) { throw new DiscogsException("discogs_unavailable"); }
        catch (JsonException) { throw new DiscogsException("discogs_unavailable"); }
        finally { gate.Lock.Release(); }
    }

    private static MusicMetadata Map(JsonElement item, bool search)
    {
        var title = Text(item, "title");
        var split = search ? title.IndexOf(" - ", StringComparison.Ordinal) : -1;
        var formats = search ? Strings(item, "format") : Array(item, "formats").Select(format => Text(format, "name")).ToArray();
        var description = search ? formats : Array(item, "formats").Select(format =>
            string.Join(", ", new[] { Text(format, "qty"), Text(format, "name"), Text(format, "text") }.Concat(Strings(format, "descriptions")).Where(value => value.Length > 0))).ToArray();
        var image = search ? Text(item, "cover_image") : Array(item, "images").OrderByDescending(image => Text(image, "type") == "primary").Select(image => Text(image, "uri")).FirstOrDefault();
        var artists = search ? null : ReadArtists(item);
        var searchArtist = split >= 0 ? title[..split] : "";
        return new MusicMetadata
        {
            DiscogsId = Number(item, "id"), Title = split >= 0 ? title[(split + 3)..] : title,
            Artists = artists,
            Artist = search ? IsVarious(searchArtist) ? "VA" : searchArtist : FormatArtists(artists!),
            YearPublished = Number(item, "year") is > 0 and var year ? year : null,
            Country = Text(item, "country"),
            Label = string.Join(" / ", search ? Strings(item, "label") : Array(item, "labels").Select(label => Text(label, "name"))),
            CatalogNumber = search ? Text(item, "catno") : string.Join(" / ", Array(item, "labels").Select(label => Text(label, "catno")).Distinct()),
            Genres = Strings(item, "genres").Concat(Strings(item, "genre")).Concat(Strings(item, "styles")).Distinct().ToArray(),
            MediaFormat = formats.Contains("Vinyl") ? MediaFormat.Vinyl : formats.Contains("CD") ? MediaFormat.Cd : formats.Contains("Cassette") ? MediaFormat.Cassette : formats.Contains("File") ? MediaFormat.Digital : MediaFormat.Other,
            FormatDescription = string.Join("; ", description), ImageUrl = SafeImage(image),
            Ratings = ReadRatings(item),
            Tracklist = Tracks(Array(item, "tracklist")).Take(1000).ToArray()
        };
    }

    private static SourceRating? ReadRatings(JsonElement item)
    {
        if (!item.TryGetProperty("community", out var community) || community.ValueKind != JsonValueKind.Object ||
            !community.TryGetProperty("rating", out var rating) || rating.ValueKind != JsonValueKind.Object ||
            !rating.TryGetProperty("average", out var average) || average.ValueKind != JsonValueKind.Number || !average.TryGetDouble(out var score) ||
            !rating.TryGetProperty("count", out var count) || count.ValueKind != JsonValueKind.Number || !count.TryGetInt64(out var votes) || votes <= 0)
            return null;
        return SourceRating.Create("Discogs", 5, score, votes);
    }

    private static bool IsVarious(string name) => name.Equals("Various", StringComparison.OrdinalIgnoreCase) || name.Equals("Various Artists", StringComparison.OrdinalIgnoreCase) || name.Equals("VA", StringComparison.OrdinalIgnoreCase);
    private static MusicArtist[] ReadArtists(JsonElement item) => Array(item, "artists")
        .Where(artist => !string.IsNullOrWhiteSpace(Text(artist, "name")))
        .Take(100).Select(artist => new MusicArtist
        {
            DiscogsId = Number(artist, "id") is > 0 and var id ? id : null,
            Name = Text(artist, "name"), NameVariation = Text(artist, "anv"), Join = Text(artist, "join")
        }).ToArray();
    private static string FormatArtists(IReadOnlyList<MusicArtist> artists) => artists.Any(artist => artist.DiscogsId == 194 || IsVarious(artist.Name))
        ? "VA" : string.Join(" ", artists.Select(artist => string.Join(" ", new[] { string.IsNullOrWhiteSpace(artist.NameVariation) ? artist.Name : artist.NameVariation, artist.Join }.Where(value => value.Length > 0)))).Trim();

    private static IEnumerable<MusicTrack> Tracks(IEnumerable<JsonElement> tracks, int depth = 0)
    {
        if (depth > 10) yield break;
        foreach (var track in tracks)
        {
            if (!string.IsNullOrWhiteSpace(Text(track, "title"))) yield return new MusicTrack
            {
                Position = Text(track, "position"), Title = Text(track, "title"), Duration = Text(track, "duration"),
                Type = Text(track, "type_"), Artists = ReadArtists(track), Artist = FormatArtists(ReadArtists(track))
            };
            foreach (var child in Tracks(Array(track, "sub_tracks"), depth + 1)) yield return child;
        }
    }
    private static string? SafeImage(string? value) => Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == "https" &&
        uri.Host is "i.discogs.com" or "img.discogs.com" or "s.pixogs.com" ? value : null;
    private static string Text(JsonElement item, string key) => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
    private static int? Number(JsonElement item, string key) => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number) ? number : null;
    private static JsonElement[] Array(JsonElement item, string key) => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.Array ? value.EnumerateArray().ToArray() : [];
    private static string[] Strings(JsonElement item, string key) => Array(item, key).Where(value => value.ValueKind == JsonValueKind.String).Select(value => value.GetString()!).Where(value => !string.IsNullOrWhiteSpace(value)).ToArray();
}
