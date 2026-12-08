namespace MyMediaCollection.API.Models;

public sealed record SourceRating
{
    public string Source { get; init; } = "";
    public int Scale { get; init; }
    public double? Average { get; init; }
    public long? Count { get; init; }
    public double? CriticAverage { get; init; }
    public long? CriticCount { get; init; }

    public static SourceRating? Create(string source, int scale, double? average, long? count, double? criticAverage = null, long? criticCount = null)
    {
        static double? Valid(double? value, int scale, long? count) => value is double number && double.IsFinite(number) && number >= 0 && number <= scale && count != 0 ? number : null;
        average = Valid(average, scale, count);
        criticAverage = Valid(criticAverage, scale, criticCount);
        return average is null && criticAverage is null ? null : new() { Source = source, Scale = scale, Average = average, Count = count is >= 0 ? count : null, CriticAverage = criticAverage, CriticCount = criticCount is >= 0 ? criticCount : null };
    }
}
