using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using MyMediaCollection.API.Data;
using MyMediaCollection.API.Models;
namespace MyMediaCollection.API.Controllers;

[ApiController, Route("api/loans")]
public sealed class LoansController(CollectionRepository repository, ILogger<LoansController> logger) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<LoanEntry>>> Get(CancellationToken ct)
    { try { return Ok(await repository.GetLoansAsync(ct)); } catch (SqliteException ex) { return Unavailable(ex); } }
    [HttpPost]
    public async Task<ActionResult<LoanEntry>> Create(CreateLoanRequest request, CancellationToken ct)
    {
        try { return StatusCode(201, await repository.CreateLoanAsync(request, ct)); }
        catch (LoanConflictException ex) { return Conflict(new { code = ex.Code }); }
        catch (SqliteException ex) { return Unavailable(ex); }
    }
    [HttpPost("{id:long:min(1)}/return")]
    public async Task<IActionResult> Return(long id, CancellationToken ct)
    { try { return await repository.ReturnLoanAsync(id, ct) ? NoContent() : NotFound(); } catch (SqliteException ex) { return Unavailable(ex); } }
    private ObjectResult Unavailable(SqliteException ex) { logger.LogError(ex, "Loan request failed"); return Problem(statusCode: 503, title: "Loans are unavailable."); }
}
