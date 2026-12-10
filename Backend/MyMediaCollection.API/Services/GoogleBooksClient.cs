using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;
using MyMediaCollection.API.Models;
namespace MyMediaCollection.API.Services;

public sealed class BooksException(string code, int statusCode = 502) : Exception(code)
{
    public string Code { get; } = code;
    public int StatusCode { get; } = statusCode;
}
public sealed class GoogleBooksClient(HttpClient http, IConfiguration config, IMemoryCache cache)
{
    public async Task<BooksSearchPage> SearchAsync(string query, int page, CancellationToken ct)
    {
        query = NormalizeSearchQuery(query);
        var key = $"books:search:{query}:{page}";
        if (cache.TryGetValue(key, out BooksSearchPage? cached) && cached is not null) return cached;
        using var doc = await GetAsync($"volumes?q={Uri.EscapeDataString(query)}&printType=books&maxResults=20&startIndex={(page - 1) * 20}", ct);
        var root = doc.RootElement;
        var items = root.TryGetProperty("items", out var array) && array.ValueKind == JsonValueKind.Array
            ? array.EnumerateArray().Where(item => Regex.IsMatch(Text(item, "id"), "^[A-Za-z0-9_-]{1,100}$") && item.TryGetProperty("volumeInfo", out var info) && info.ValueKind == JsonValueKind.Object).Select(Map).Where(book => book.Title.Length > 0).ToArray() : [];
        var total = Number(root, "totalItems") ?? 0;
        var result = new BooksSearchPage(page, items.Length > 0 && total > page * 20, items);
        cache.Set(key, result, TimeSpan.FromMinutes(5)); return result;
    }
    private static string NormalizeSearchQuery(string query)
    {
        var trimmed = query.Trim();
        var candidate = Regex.Replace(trimmed, @"^ISBN(?:\s*-\s*(?:10|13))?\s*:?\s*", "", RegexOptions.IgnoreCase);
        var isbn = Regex.Replace(candidate, @"[\s\-\u2010-\u2015\u2212]", "");
        if (Regex.IsMatch(isbn, @"^(?:[0-9]{13}|[0-9]{9}[0-9Xx])$"))
            return "isbn:" + isbn.ToUpperInvariant();
        // Keep title/author searches and combined Google Books search operators intact.
        return trimmed;
    }
    public async Task<BookMetadata> DetailsAsync(string id, CancellationToken ct)
    {
        var key = $"books:details:{id}";
        if (cache.TryGetValue(key, out BookMetadata? cached) && cached is not null) return cached;
        using var doc = await GetAsync("volumes/" + Uri.EscapeDataString(id), ct);
        if (Text(doc.RootElement, "id") != id || !doc.RootElement.TryGetProperty("volumeInfo", out var info) || info.ValueKind != JsonValueKind.Object) throw new BooksException("books_unavailable");
        var result = Map(doc.RootElement);
        if (result.Title.Length == 0) throw new BooksException("books_not_found", 404);
        cache.Set(key, result, TimeSpan.FromMinutes(15)); return result;
    }
    private async Task<JsonDocument> GetAsync(string path, CancellationToken ct)
    {
        var key = config["GoogleBooks:ApiKey"];
        if (string.IsNullOrWhiteSpace(key)) throw new BooksException("books_not_configured", 503);
        try
        {
            using var response = await http.GetAsync(path + (path.Contains('?') ? "&" : "?") + "key=" + Uri.EscapeDataString(key), ct);
            if (!response.IsSuccessStatusCode) throw response.StatusCode switch
            {
                HttpStatusCode.NotFound => new BooksException("books_not_found", 404),
                HttpStatusCode.TooManyRequests => new BooksException("books_rate_limited", 429),
                HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => new BooksException("books_credentials", 503),
                _ => new BooksException("books_unavailable")
            };
            var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
            if (doc.RootElement.ValueKind == JsonValueKind.Object) return doc;
            doc.Dispose(); throw new BooksException("books_unavailable");
        }
        catch (HttpRequestException) { throw new BooksException("books_unavailable"); }
        catch (JsonException) { throw new BooksException("books_unavailable"); }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new BooksException("books_unavailable"); }
    }
    private static string Text(JsonElement item, string key) => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()! : "";
    private static int? Number(JsonElement item, string key) => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number) ? number : null;
    private static string[] Strings(JsonElement item, string key) => item.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.Array ? value.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!.Trim()).Where(x => x.Length is > 0 and <= 500).Distinct().Take(100).ToArray() : [];
    private static BookMetadata Map(JsonElement item)
    {
        var info = item.GetProperty("volumeInfo");
        double? average = info.TryGetProperty("averageRating", out var rating) && rating.ValueKind == JsonValueKind.Number && rating.TryGetDouble(out var score) ? score : null;
        var isbn = info.TryGetProperty("industryIdentifiers", out var ids) && ids.ValueKind == JsonValueKind.Array ? ids.EnumerateArray().Where(x => Text(x, "type") is "ISBN_10" or "ISBN_13").Select(x => Text(x, "identifier")).Where(x => x.Length is > 0 and <= 30).Distinct().ToArray() : [];
        var image = info.TryGetProperty("imageLinks", out var images) ? Text(images, "thumbnail") : "";
        string? safeImage = null;
        if (Uri.TryCreate(image, UriKind.Absolute, out var uri) && uri.Host is "books.google.com" or "books.googleusercontent.com" && string.IsNullOrEmpty(uri.UserInfo) && uri.IsDefaultPort && uri.Scheme is "http" or "https") safeImage = new UriBuilder(uri) { Scheme = "https", Port = -1 }.Uri.AbsoluteUri;
        var title = Text(info, "title");
        return new() { GooglebooksId = Text(item, "id"), Title = title[..Math.Min(title.Length, 300)], Subtitle = Text(info, "subtitle"), Authors = Strings(info, "authors"), Publisher = Text(info, "publisher"), PublishedDate = Text(info, "publishedDate"), Overview = Regex.Replace(WebUtility.HtmlDecode(Regex.Replace(Text(info, "description"), "<[^>]*>", " ")), "[ \t]+", " ").Trim(), Isbn = isbn, PageCount = Number(info, "pageCount"), Language = Text(info, "language"), Genres = Strings(info, "categories"), ImageUrl = safeImage, Ratings = SourceRating.Create("Google Books", 5, average, Number(info, "ratingsCount")), FetchedAt = DateTimeOffset.UtcNow.ToString("O") };
    }
}
