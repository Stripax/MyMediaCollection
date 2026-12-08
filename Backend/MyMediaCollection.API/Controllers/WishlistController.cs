using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;
namespace MyMediaCollection.API.Controllers;

[ApiController, Route("api/wishlist"), RequestSizeLimit(524288)]
public sealed class WishlistController(CollectionRepository repository, ILogger<WishlistController> logger) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<WishlistEntry>>> Get(CancellationToken ct)
    { try { return Ok(await repository.GetWishlistAsync(ct)); } catch (SqliteException ex) { return Unavailable(ex); } }
    [HttpPost] public Task<ActionResult<WishlistEntry>> Create(WishlistRequest request, CancellationToken ct) => Save(null, request, ct);
    [HttpPut("{id:long:min(1)}")] public Task<ActionResult<WishlistEntry>> Update(long id, WishlistRequest request, CancellationToken ct) => Save(id, request, ct);
    private async Task<ActionResult<WishlistEntry>> Save(long? id, WishlistRequest request, CancellationToken ct)
    { try { var entry = await repository.SaveWishlistAsync(id, request, ct); return entry is null ? NotFound() : StatusCode(id.HasValue ? 200 : 201, entry); } catch (WishlistConflictException ex) { return Conflict(new { code = ex.Code }); } catch (SqliteException ex) { return Unavailable(ex); } }
    [HttpDelete("{id:long:min(1)}")]
    public async Task<IActionResult> Delete(long id, CancellationToken ct)
    { try { return await repository.DeleteWishlistAsync(id, ct) ? NoContent() : NotFound(); } catch (SqliteException ex) { return Unavailable(ex); } }
    private ObjectResult Unavailable(SqliteException ex) { logger.LogError(ex, "Wishlist request failed"); return Problem(statusCode: 503, title: "Wishlist is unavailable."); }
}
