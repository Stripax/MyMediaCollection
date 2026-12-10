using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;

namespace MyMediaCollection.API.Controllers;

[ApiController]
[Route("api/version-history")]
public sealed class VersionHistoryController(VersionHistoryRepository repository, ILogger<VersionHistoryController> logger) : ControllerBase
{
    [HttpPut("{id:long:min(1)}")]
    [ProducesResponseType<VersionHistoryEntry>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<VersionHistoryEntry>> Update(long id, CreateVersionHistoryRequest request, CancellationToken cancellationToken)
    {
        try
        {
            var entry = await repository.UpdateAsync(id, request, cancellationToken);
            if (entry is null) return NotFound();
            return Ok(entry);
        }
        catch (SqliteException exception) when (exception.SqliteExtendedErrorCode == 2067)
        {
            return Conflict(new { code = "version_exists" });
        }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not update version history entry {EntryId}.", id);
            return Problem(statusCode: 503, title: "Version history could not be updated.");
        }
    }

    [HttpDelete("{id:long:min(1)}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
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
            logger.LogError(exception, "Could not delete version history entry {EntryId}.", id);
            return Problem(statusCode: 503, title: "Version history could not be deleted.");
        }
    }

    [HttpPost("{id:long:min(1)}/undo-delete")]
    public async Task<ActionResult<VersionHistoryEntry>> UndoDelete(long id, UndoDeleteRequest request, CancellationToken cancellationToken)
    {
        try
        {
            var entry = await repository.UndoDeleteAsync(id, request.Token, cancellationToken);
            return entry is null ? NotFound() : Ok(entry);
        }
        catch (VersionNumberException exception) { return Conflict(new { code = exception.Code }); }
        catch (SqliteException exception) when (exception.SqliteExtendedErrorCode is 2067 or 1555)
        { return Conflict(new { code = "version_undo_conflict" }); }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not undo deletion of version history entry {EntryId}.", id);
            return Problem(statusCode: 503, title: "The version history entry could not be restored.");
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
            logger.LogError(exception, "Could not finalize deletion of version history entry {EntryId}.", id);
            return Problem(statusCode: 503, title: "The version history deletion could not be finalized.");
        }
    }

    [HttpGet]
    [ProducesResponseType<IReadOnlyList<VersionHistoryEntry>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<IReadOnlyList<VersionHistoryEntry>>> GetAll(CancellationToken cancellationToken)
    {
        try { return Ok(await repository.GetAllAsync(cancellationToken)); }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not load version history.");
            return Problem(statusCode: 503, title: "Version history could not be loaded.");
        }
    }

    [HttpPost]
    [ProducesResponseType<VersionHistoryEntry>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<VersionHistoryEntry>> Create(CreateVersionHistoryRequest request, CancellationToken cancellationToken)
    {
        try { return StatusCode(201, await repository.CreateAsync(request, cancellationToken)); }
        catch (VersionNumberException exception)
        {
            if (exception.Code == "version_invalid") return BadRequest(new { code = exception.Code });
            return Conflict(new { code = exception.Code, currentVersion = exception.CurrentVersion });
        }
        catch (SqliteException exception) when (exception.SqliteExtendedErrorCode == 2067)
        {
            return Conflict(new { code = "version_exists" });
        }
        catch (SqliteException exception)
        {
            logger.LogError(exception, "Could not save version history.");
            return Problem(statusCode: 503, title: "Version history could not be saved.");
        }
    }
}
