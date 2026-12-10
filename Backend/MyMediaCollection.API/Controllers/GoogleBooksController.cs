using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;
using MyMediaCollection.API.Services;
namespace MyMediaCollection.API.Controllers;

[ApiController, Route("api/googlebooks")]
public sealed class GoogleBooksController(GoogleBooksClient books, CollectionRepository repository) : ControllerBase
{
    [HttpGet("search")]
    public async Task<IActionResult> Search([FromQuery, Required, StringLength(200, MinimumLength = 1)] string query, CancellationToken ct, [FromQuery, Range(1, 1000)] int page = 1)
    {
        if (string.IsNullOrWhiteSpace(query) || query.Any(char.IsControl)) return BadRequest();
        try { return Ok(await books.SearchAsync(query.Trim(), page, ct)); } catch (BooksException ex) { return Failure(ex); }
    }
    [HttpGet("details")]
    public async Task<IActionResult> Details([FromQuery, Required, RegularExpression("^[A-Za-z0-9_-]{1,100}$")] string id, CancellationToken ct)
    { try { return Ok(await books.DetailsAsync(id, ct)); } catch (BooksException ex) { return Failure(ex); } }
    [HttpPost("import")]
    public async Task<IActionResult> Import(BooksImportRequest request, CancellationToken ct)
    {
        try { return StatusCode(201, await repository.CreateAsync(request.Item, ct, bookMetadata: await books.DetailsAsync(request.GooglebooksId, ct))); }
        catch (BooksException ex) { return Failure(ex); }
        catch (DuplicateCollectionItemException ex) { return Conflict(new { code = "collection_duplicate", existingItemId = ex.ExistingItemId, name = ex.ExistingName }); }
        catch (CollectionValidationException) { return BadRequest(); }
        catch (SqliteException) { return Problem(statusCode: 503, title: "The book could not be saved."); }
    }
    private ObjectResult Failure(BooksException ex) => Problem(statusCode: ex.StatusCode, title: "Google Books request failed.", extensions: new Dictionary<string, object?> { { "code", ex.Code } });
}
