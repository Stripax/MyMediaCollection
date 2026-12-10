using System.Text.RegularExpressions;

namespace MyMediaCollection.API.Models;

public static class VersionNumber
{
    public static bool IsValid(string value) => value.Trim().Length is > 0 and <= 64 &&
        Regex.IsMatch(value.Trim(), @"^[0-9]+(?:\.[0-9]+)*$", RegexOptions.CultureInvariant);

    // Compare each integer without machine-integer limits or decimal rounding.
    // Missing revision parts are zero, so 1.2 and 1.2.0 are the same version.
    public static int Compare(string first, string second)
    {
        var left = first.Trim().Split('.');
        var right = second.Trim().Split('.');
        for (var index = 0; index < Math.Max(left.Length, right.Length); index++)
        {
            var a = index < left.Length ? left[index].TrimStart('0') : "";
            var b = index < right.Length ? right[index].TrimStart('0') : "";
            var comparison = a.Length.CompareTo(b.Length);
            if (comparison == 0) comparison = string.CompareOrdinal(a, b);
            if (comparison != 0) return comparison;
        }
        return 0;
    }
}

public sealed class VersionNumberException(string code, string? currentVersion = null) : Exception(code)
{
    public string Code { get; } = code;
    public string? CurrentVersion { get; } = currentVersion;
}
