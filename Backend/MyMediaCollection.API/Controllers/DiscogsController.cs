using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;
using MyMediaCollection.API.Services;

namespace MyMediaCollection.API.Controllers;

[ApiController, Route("api/discogs")]
public sealed class DiscogsController(DiscogsClient discogs, CollectionRepository repository, ILogger<DiscogsController> logger) : ControllerBase
{
    [HttpGet("search")]
    public async Task<ActionResult<DiscogsSearchPage>> Search([FromQuery, Required, StringLength(200, MinimumLength = 1)] string query,
        CancellationToken ct, [FromQuery, Range(1, 400)] int page = 1)
    {
        if (string.IsNullOrWhiteSpace(query) || query.Any(char.IsControl)) return BadRequest();
        try { return Ok(await discogs.SearchAsync(query.Trim(), page, ct)); }
        catch (DiscogsException exception) { return DiscogsProblem(exception); }
    }

    [HttpGet("details")]
    public async Task<ActionResult<MusicMetadata>> Details([FromQuery, Range(1, int.MaxValue)] int discogsId, CancellationToken ct)
    {
        try { return Ok(await discogs.DetailsAsync(discogsId, ct)); }
        catch (DiscogsException exception) { return DiscogsProblem(exception); }
    }

    [HttpPost("import")]
    public async Task<ActionResult<CollectionItem>> Import(DiscogsImportRequest request, CancellationToken ct)
    {
        try
        {
            var metadata = await discogs.DetailsAsync(request.DiscogsId, ct);
            return StatusCode(201, await repository.CreateAsync(request.Item, ct, musicMetadata: metadata));
        }
        catch (DuplicateCollectionItemException exception) { return Conflict(new { code = "collection_duplicate", existingItemId = exception.ExistingItemId, name = exception.ExistingName }); }
        catch (CollectionValidationException exception) { return BadRequest(new { message = exception.Message }); }
        catch (DiscogsException exception) { return DiscogsProblem(exception); }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not import a Discogs release.");
            return Problem(statusCode: 503, title: "The music release could not be saved.");
        }
    }

    private ObjectResult DiscogsProblem(DiscogsException exception) => Problem(statusCode: exception.StatusCode,
        title: "Discogs request failed.", extensions: new Dictionary<string, object?> { ["code"] = exception.Code });
}
