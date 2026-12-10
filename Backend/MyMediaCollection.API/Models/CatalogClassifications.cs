using System.Text.Json;

namespace MyMediaCollection.API.Models;

public sealed record CatalogTerm(long Id, string Name);

public sealed record CatalogClassifications
{
    public IReadOnlyList<CatalogTerm> Genres { get; init; } = [];
    public IReadOnlyList<CatalogTerm> Topics { get; init; } = [];
    public IReadOnlyList<CatalogTerm> Mechanics { get; init; } = [];

    public static IReadOnlyList<CatalogTerm> ReadTerms(JsonElement root, string field)
    {
        if (!root.TryGetProperty(field, out var terms) || terms.ValueKind != JsonValueKind.Array) return [];
        return terms.EnumerateArray().Where(term => term.ValueKind == JsonValueKind.Object)
            .Select(term => new CatalogTerm(
                term.TryGetProperty("id", out var identifier) && identifier.ValueKind == JsonValueKind.Number && identifier.TryGetInt64(out var id) ? id : 0,
                term.TryGetProperty("name", out var name) && name.ValueKind == JsonValueKind.String ? name.GetString()!.Trim() : ""))
            .Where(term => term.Id > 0 && term.Name.Length > 0).DistinctBy(term => term.Id).ToArray();
    }
}
