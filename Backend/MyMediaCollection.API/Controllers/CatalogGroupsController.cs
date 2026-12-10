using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Controllers;

[ApiController]
public sealed class CatalogGroupsController(CollectionRepository repository, ILogger<CatalogGroupsController> logger) : ControllerBase
{
    [HttpGet("api/catalog-groups")]
    public async Task<ActionResult<IReadOnlyList<CatalogGroup>>> Get([FromQuery, Required] int mediaType, CancellationToken cancellationToken)
    {
        if (mediaType is not (1 or 3 or 6)) return BadRequest();
        try { return Ok(await repository.GetAvailableGroupsAsync((MediaType)mediaType, cancellationToken)); }
        catch (SqliteException exception) { logger.LogError(exception, "Could not load franchises."); return Problem(statusCode: 503, title: "Franchises could not be loaded."); }
    }

    [HttpPost("api/collection/{id:long:min(1)}/catalog-groups")]
    public async Task<ActionResult<CollectionItem>> Link(long id, ManualCatalogGroupSelection selection, CancellationToken cancellationToken)
    {
        try { var item = await repository.LinkCatalogGroupAsync(id, selection, cancellationToken); return item is null ? NotFound() : Ok(item); }
        catch (CollectionValidationException exception) { return BadRequest(new { message = exception.Message }); }
        catch (SqliteException exception) { logger.LogError(exception, "Could not link item {ItemId} to a franchise.", id); return Problem(statusCode: 503, title: "The franchise link could not be saved."); }
    }
}
