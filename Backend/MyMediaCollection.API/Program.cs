using MyMediaCollection.API.Data;
using MyMediaCollection.API.Services;
using MyMediaCollection.API.LocalWindows;
using Microsoft.Data.Sqlite;

var localMode = args.Contains("--local") || File.Exists(Path.Combine(AppContext.BaseDirectory, "local-app.json"));
var applicationArgs = args.Where(argument => argument != "--local").ToArray();
var builder = WebApplication.CreateBuilder(new WebApplicationOptions
{
    Args = applicationArgs,
    ContentRootPath = localMode ? AppContext.BaseDirectory : null
});
var backupIndex = Array.IndexOf(args, "--backup-database");
using var localApp = localMode ? new LocalWindowsApp(builder, applicationArgs, backupOnly: backupIndex >= 0) : null;
if (localApp?.IsAlreadyRunning == true)
{
    await localApp.OpenExistingAsync();
    return;
}

if (backupIndex >= 0)
{
    if (backupIndex + 1 >= args.Length) throw new ArgumentException("Anna varmuuskopion tiedostopolku --backup-database-valinnan jälkeen.");
    var settings = new SqliteConnectionStringBuilder(builder.Configuration.GetConnectionString("Collection"));
    var source = Path.IsPathRooted(settings.DataSource) ? settings.DataSource : Path.Combine(builder.Environment.ContentRootPath, settings.DataSource);
    var count = CollectionBackup.Create(source, args[backupIndex + 1]);
    Console.WriteLine($"Varmuuskopio luotu ja tarkistettu. Kokoelman rivejä: {count}.");
    return;
}

// Add services to the container.

builder.Services.AddControllers();
builder.Services.AddScoped<CollectionRepository>();
builder.Services.AddScoped<VersionHistoryRepository>();
builder.Services.AddMemoryCache();
builder.Services.AddHttpClient<GoogleBooksClient>(client => {
    client.BaseAddress = new Uri(builder.Configuration["GoogleBooks:BaseUrl"] ?? "https://www.googleapis.com/books/v1/");
    client.Timeout = TimeSpan.FromSeconds(15);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false }).RemoveAllLoggers();
builder.Services.AddSingleton<DiscogsRequestGate>();
builder.Services.AddHttpClient<DiscogsClient>(client =>
{
    client.BaseAddress = new Uri(builder.Configuration["Discogs:BaseUrl"] ?? "https://api.discogs.com/");
    client.Timeout = TimeSpan.FromSeconds(20);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false }).RemoveAllLoggers();
builder.Services.AddScoped<TmdbTitleService>();
builder.Services.AddScoped<IgdbSourceService>();
builder.Services.AddSingleton<IgdbAccess>();
builder.Services.AddSingleton<BggRequestGate>();
builder.Services.AddScoped<BggExpansionService>();
builder.Services.AddScoped<CatalogGroupService>();
builder.Services.AddScoped<CatalogRatingService>();
builder.Services.AddScoped<MusicArtistService>();
builder.Services.AddHttpClient<BggClient>(client =>
{
    client.BaseAddress = new Uri(builder.Configuration["Bgg:BaseUrl"] ?? "https://boardgamegeek.com/xmlapi2/");
    client.Timeout = TimeSpan.FromSeconds(20);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false }).RemoveAllLoggers();
builder.Services.AddHttpClient("IgdbOAuth", client => client.Timeout = TimeSpan.FromSeconds(10)).RemoveAllLoggers();
builder.Services.AddHttpClient<IgdbClient>(client =>
{
    client.BaseAddress = new Uri(builder.Configuration["Igdb:BaseUrl"] ?? "https://api.igdb.com/v4/");
    client.Timeout = TimeSpan.FromSeconds(10);
}).RemoveAllLoggers();
builder.Services.AddHttpClient<TmdbClient>(client =>
{
    client.BaseAddress = new Uri(builder.Configuration["Tmdb:BaseUrl"] ?? "https://api.themoviedb.org/3/");
    client.Timeout = TimeSpan.FromSeconds(10);
}).RemoveAllLoggers(); // API-key authentication uses a query parameter; never log request URLs.
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

var app = builder.Build();

// Explicit, one-off maintenance after migration 014; never changes data on startup.
if (args.Contains("--consolidate-collection-versions"))
{
    using var scope = app.Services.CreateScope();
    var merged = await scope.ServiceProvider.GetRequiredService<CollectionRepository>().ConsolidateVersionsAsync(CancellationToken.None);
    Console.WriteLine($"Merged {merged} collection rows into existing items.");
    return;
}

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

if (!app.Environment.IsDevelopment() && localApp is null)
{
    app.UseHttpsRedirection();
}

localApp?.MapEndpoints(app);
app.UseAuthorization();

app.MapControllers();

if (localApp is null) app.Run();
else
{
    await app.StartAsync();
    Console.WriteLine($"Kokoelman tietohakemisto: {localApp.DataDirectory}");
    Console.WriteLine("Sulje tämä ikkuna tai paina Ctrl+C lopettaaksesi sovelluksen. Pelkkä selainvälilehden sulkeminen ei lopeta palvelinta.");
    localApp.LaunchBrowser();
    await app.WaitForShutdownAsync();
}
