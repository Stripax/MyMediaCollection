using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;
using MyMediaCollection.API.Services;

namespace MyMediaCollection.API.Controllers;

[ApiController]
[Route("api/collection")]
public sealed class CollectionController(CollectionRepository repository, TmdbTitleService titles, IgdbSourceService sources, BggExpansionService expansions, CatalogGroupService groups, CatalogRatingService ratings, MusicArtistService artists, TmdbClient tmdb, ILogger<CollectionController> logger) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<CollectionItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<IReadOnlyList<CollectionItem>>> GetAll(CancellationToken cancellationToken)
    {
        try
        {
            var items = await repository.GetAllAsync(cancellationToken);
            if (await titles.EnsureTitlesAsync(items, cancellationToken)) items = await repository.GetAllAsync(cancellationToken);
            if (await sources.EnsureUrlsAsync(items, cancellationToken)) items = await repository.GetAllAsync(cancellationToken);
            if (await expansions.EnsureDetailsAsync(items, cancellationToken)) items = await repository.GetAllAsync(cancellationToken);
            if (await groups.EnsureGroupsAsync(items, cancellationToken)) items = await repository.GetAllAsync(cancellationToken);
            if (await ratings.EnsureAsync(items,cancellationToken)) items=await repository.GetAllAsync(cancellationToken);
            if (await artists.EnsureAsync(items,cancellationToken)) items=await repository.GetAllAsync(cancellationToken);
            return Ok(items);
        }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not load the collection.");
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable,
                title: "The collection could not be loaded. Please try again later.");
        }
    }

    [HttpPut("{id:long:min(1)}")]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType<CollectionItem>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<CollectionItem>> Update(long id, CreateCollectionItemRequest request, CancellationToken cancellationToken)
    {
        try
        {
            var members = new List<TmdbMetadata>();
            var translations = new List<TmdbMetadata>();
            if (request.CollectionContents?.Any(entry => entry.TmdbId.HasValue) == true && request.MediaType is MediaType.Movie or MediaType.TvSeries && request.IsCollection != false)
            {
                var attached = await repository.GetTmdbMemberIdsAsync(id, cancellationToken);
                if (attached is null) return NotFound();
                foreach (var memberId in request.CollectionContents.Select(entry => entry.TmdbId).OfType<long>().Distinct().Where(memberId => !attached.Contains(memberId)))
                {
                    var metadata = await tmdb.DetailsAsync(request.MediaType, checked((int)memberId), request.TmdbLanguage, cancellationToken);
                    members.Add(metadata);
                    try
                    {
                        translations.Add(await tmdb.DetailsAsync(request.MediaType, checked((int)memberId),
                            request.TmdbLanguage == "fi-FI" ? "en-US" : "fi-FI", cancellationToken));
                    }
                    catch (TmdbException) { /* A missing secondary translation must not block saving. */ }
                }
            }
            var item = await repository.UpdateAsync(id, request, cancellationToken, members, translations);
            if (item is null) return NotFound();
            return Ok(item);
        }
        catch (LoanConflictException exception) { return Conflict(new { code = exception.Code }); }
        catch (DuplicateCollectionItemException exception) { return Conflict(new { code = "collection_duplicate", existingItemId = exception.ExistingItemId, name = exception.ExistingName }); }
        catch (TmdbException exception)
        {
            return Problem(statusCode: exception.StatusCode, title: "TMDB request failed.",
                extensions: new Dictionary<string, object?> { ["code"] = exception.Code });
        }
        catch (CollectionValidationException exception) { return BadRequest(new { message = exception.Message }); }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not update collection item {ItemId}.", id);
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable,
                title: "The collection item could not be updated. Please try again later.");
        }
    }

    [HttpPost("{id:long:min(1)}/versions")]
    [ProducesResponseType<CollectionItem>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CollectionItem>> AddVersion(long id, CreateCollectionItemRequest request, CancellationToken cancellationToken)
    {
        try
        {
            var item = await repository.AddVersionAsync(id, request, cancellationToken);
            return item is null ? NotFound() : StatusCode(StatusCodes.Status201Created, item);
        }
        catch (DuplicateCollectionItemException exception) { return Conflict(new { code = "collection_duplicate", existingItemId = exception.ExistingItemId, name = exception.ExistingName }); }
        catch (CollectionValidationException exception) { return BadRequest(new { message = exception.Message }); }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not add a version to collection item {ItemId}.", id);
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable, title: "The owned version could not be saved. Please try again later.");
        }
    }

    [HttpDelete("{id:long:min(1)}/versions/{versionId:long:min(0)}")]
    [ProducesResponseType<CollectionItem>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status412PreconditionFailed)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<CollectionItem>> DeleteVersion(long id, long versionId,
        [FromHeader(Name = "If-Match")] string? deletionToken, CancellationToken cancellationToken, [FromQuery] bool undo = false)
    {
        if (string.IsNullOrWhiteSpace(deletionToken)) return BadRequest(new { code = "collection_version_token_required" });
        try
        {
            var (item, error, undoToken) = await repository.DeleteVersionAsync(id, versionId, deletionToken.Trim('"'), cancellationToken, undo);
            if (error is not null) return StatusCode(error == "collection_version_changed" ? 412 : 409, new { code = error });
            if (item is null) return NotFound();
            return undo ? Ok(new { item, undoToken }) : Ok(item);
        }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not delete version {VersionId} of collection item {ItemId}.", versionId, id);
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable, title: "The owned version could not be deleted. Please try again later.");
        }
    }

    [HttpPost("{id:long:min(1)}/versions/undo-delete")]
    public async Task<ActionResult<CollectionItem>> UndoVersionDelete(long id, UndoDeleteRequest request, CancellationToken cancellationToken)
    {
        try
        {
            var item = await repository.UndoVersionDeleteAsync(id, request.Token, cancellationToken);
            return item is null ? NotFound() : Ok(item);
        }
        catch (DuplicateCollectionItemException exception) { return Conflict(new { code = "collection_duplicate", existingItemId = exception.ExistingItemId, name = exception.ExistingName }); }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not undo version deletion for collection item {ItemId}.", id);
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable, title: "The version deletion could not be undone.");
        }
    }

    [HttpPost("{id:long:min(1)}/versions/finalize-delete")]
    public async Task<IActionResult> FinalizeVersionDelete(long id, UndoDeleteRequest request, CancellationToken cancellationToken)
    {
        try
        {
            await repository.FinalizeVersionDeleteAsync(id, request.Token, cancellationToken);
            return NoContent();
        }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not finalize version deletion for collection item {ItemId}.", id);
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable, title: "The version deletion could not be finalized.");
        }
    }

    [HttpDelete("{id:long:min(1)}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> Delete(long id, CancellationToken cancellationToken, [FromQuery] bool undo = false)
    {
        try
        {
            if (undo)
            {
                var token = await repository.DeleteWithUndoAsync(id, cancellationToken);
                return token is null ? NotFound() : Ok(new { undoToken = token });
            }
            if (!await repository.DeleteAsync(id, cancellationToken)) return NotFound();
            return NoContent();
        }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not delete collection item {ItemId}.", id);
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable,
                title: "The collection item could not be deleted. Please try again later.");
        }
    }

    [HttpPost("{id:long:min(1)}/undo-delete")]
    public async Task<ActionResult<CollectionItem>> UndoDelete(long id, UndoDeleteRequest request, CancellationToken cancellationToken)
    {
        try
        {
            var item = await repository.UndoDeleteAsync(id, request.Token, cancellationToken);
            return item is null ? NotFound() : Ok(item);
        }
        catch (DuplicateCollectionItemException exception) { return Conflict(new { code = "collection_duplicate", existingItemId = exception.ExistingItemId, name = exception.ExistingName }); }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not undo deletion of collection item {ItemId}.", id);
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable, title: "The deletion could not be undone. Please try again later.");
        }
    }

    [HttpPost("{id:long:min(1)}/finalize-delete")]
    public async Task<IActionResult> FinalizeDelete(long id, UndoDeleteRequest request, CancellationToken cancellationToken)
    {
        try
        {
            await repository.FinalizeDeleteAsync(id, request.Token, cancellationToken);
            return NoContent();
        }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not finalize deletion of collection item {ItemId}.", id);
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable, title: "The deletion could not be finalized.");
        }
    }

    [HttpPost]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType<CollectionItem>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<CollectionItem>> Create(CreateCollectionItemRequest request, CancellationToken cancellationToken)
    {
        try
        {
            var item = await repository.CreateAsync(request, cancellationToken);
            return StatusCode(StatusCodes.Status201Created, item);
        }
        catch (DuplicateCollectionItemException exception) { return Conflict(new { code = "collection_duplicate", existingItemId = exception.ExistingItemId, name = exception.ExistingName }); }
        catch (CollectionValidationException exception) { return BadRequest(new { message = exception.Message }); }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not save a collection item.");
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable,
                title: "The collection could not be saved. Please try again later.");
        }
    }
}
