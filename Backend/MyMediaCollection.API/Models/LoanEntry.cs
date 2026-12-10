using System.ComponentModel.DataAnnotations;
namespace MyMediaCollection.API.Models;

public sealed record LoanEntry
{
    public long Id { get; init; }
    public long CollectionItemId { get; init; }
    public long VersionId { get; init; }
    public string Borrower { get; init; } = "";
    public string CreatedAt { get; init; } = "";
    public string? UserId { get; init; }
}
public sealed class CreateLoanRequest
{
    [Range(1, long.MaxValue)] public long CollectionItemId { get; init; }
    [Range(0, long.MaxValue)] public long VersionId { get; init; }
    [Required, StringLength(200)] public string Borrower { get; init; } = "";
}
public sealed class LoanConflictException(string code) : Exception(code)
{
    public string Code { get; } = code;
}
