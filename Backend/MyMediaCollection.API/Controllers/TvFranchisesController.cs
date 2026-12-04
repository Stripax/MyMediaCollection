using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Controllers;

[ApiController]
[Route("api/tv-franchises")]
public sealed class TvFranchisesController(CollectionRepository repository, ILogger<TvFranchisesController> logger) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CatalogGroup>>> Get(CancellationToken cancellationToken)
    {
        try { return Ok(await repository.GetTvFranchisesAsync(cancellationToken)); }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not load TV franchises.");
            return Problem(statusCode: 503, title: "TV franchises could not be loaded.");
        }
    }
}
