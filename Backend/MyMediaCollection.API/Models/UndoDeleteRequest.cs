using System.ComponentModel.DataAnnotations;

namespace MyMediaCollection.API.Models;

public sealed class UndoDeleteRequest
{
    [Required, RegularExpression("^[A-F0-9]{64}$")]
    public string Token { get; init; } = "";
}
