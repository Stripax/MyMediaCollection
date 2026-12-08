using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace MyMediaCollection.API.LocalWindows;

public sealed class LocalWindowsApp : IDisposable
{
    private const string ProductId = "MyMediaCollection.LocalWindows";
    private readonly Semaphore? instance;
    private readonly bool ownsInstance;
    public string Address { get; }
    public string DataDirectory { get; }
    public bool OpenBrowser { get; }
    public bool IsAlreadyRunning => instance is not null && !ownsInstance;

    public LocalWindowsApp(WebApplicationBuilder builder, string[] arguments, bool backupOnly = false)
    {
        var defaultDirectory = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MyMediaCollection");
        DataDirectory = Path.GetFullPath(builder.Configuration["LocalApp:DataDirectory"] ?? defaultDirectory);
        // Production desktop builds can read the same user's existing development credentials.
        // Secrets are never copied into the published folder or served as static files.
        if (builder.Configuration.GetValue("LocalApp:UseUserSecrets", true))
            builder.Configuration.AddUserSecrets(typeof(LocalWindowsApp).Assembly, optional: true);
        builder.Configuration.AddJsonFile(Path.Combine(DataDirectory, "settings.json"), optional: true, reloadOnChange: false);
        builder.Configuration.AddEnvironmentVariables();
        builder.Configuration.AddCommandLine(arguments);
        OpenBrowser = builder.Configuration.GetValue("LocalApp:OpenBrowser", true);
        var port = builder.Configuration.GetValue("LocalApp:Port", 5158);
        if (port is < 1024 or > 65535) throw new InvalidOperationException("LocalApp:Port tulee olla välillä 1024–65535.");
        Address = $"http://127.0.0.1:{port}";
        var databasePath = Path.Combine(DataDirectory, "MyMediaCollection.db");
        builder.Configuration["ConnectionStrings:Collection"] = new SqliteConnectionStringBuilder
        {
            DataSource = databasePath, Mode = SqliteOpenMode.ReadWrite
        }.ToString();
        // Online backup can run beside the active app. It must not import or open a browser.
        if (backupOnly) return;
        // Explicit Kestrel binding wins over inherited ASPNETCORE_URLS or endpoint settings.
        builder.WebHost.ConfigureKestrel(options =>
        {
            options.Configure(new ConfigurationBuilder().Build());
            options.Listen(IPAddress.Loopback, port);
        });
        var instanceKey = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(DataDirectory.ToUpperInvariant())));
        instance = new Semaphore(1, 1, $"Local\\MyMediaCollection-{instanceKey}");
        ownsInstance = instance.WaitOne(0);
        if (!ownsInstance) return;

        Directory.CreateDirectory(DataDirectory);
        if (!File.Exists(databasePath))
        {
            var seedPath = builder.Configuration["LocalApp:SeedPath"] ?? Path.Combine(AppContext.BaseDirectory, "bootstrap", "collection.db");
            var temporary = Path.Combine(DataDirectory, $"import-{Guid.NewGuid():N}.db");
            try
            {
                CollectionBackup.Create(seedPath, temporary);
                // Atomic first import; a failed import never leaves an empty working database.
                File.Move(temporary, databasePath, overwrite: false);
            }
            finally
            {
                if (File.Exists(temporary)) File.Delete(temporary);
            }
        }
    }

    public void MapEndpoints(WebApplication app)
    {
        // Disallow requests forwarded from other origins, including browser-based cross-site writes.
        app.Use(async (context, next) =>
        {
            var expected = new Uri(Address);
            var origin = context.Request.Headers.Origin.ToString();
            if (context.Request.Host.Host != expected.Host || context.Request.Host.Port != expected.Port ||
                (!string.IsNullOrEmpty(origin) && origin != Address) ||
                context.Request.Headers["Sec-Fetch-Site"] == "cross-site")
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }
            await next();
        });
        app.UseDefaultFiles();
        app.UseStaticFiles();
        app.MapGet("/api/local-app/status", () => Results.Ok(new { application = ProductId }));
        app.MapFallback("/api/{**path}", () => Results.NotFound());
        app.MapFallbackToFile("index.html");
    }

    public async Task OpenExistingAsync()
    {
        using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(1) };
        // Another launch may arrive while the first process is still importing its database.
        for (var attempt = 0; attempt < 30; attempt++)
        {
            try
            {
                using var response = await client.GetAsync($"{Address}/api/local-app/status");
                var json = await response.Content.ReadAsStringAsync();
                using var value = JsonDocument.Parse(json);
                if (response.IsSuccessStatusCode && value.RootElement.GetProperty("application").GetString() == ProductId)
                {
                    LaunchBrowser();
                    return;
                }
            }
            catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException or JsonException or KeyNotFoundException) { }
            await Task.Delay(200);
        }
        throw new InvalidOperationException("Sovellus on jo käynnissä, mutta siihen ei saatu yhteyttä. Tarkista käynnissä olevan ikkunan osoite.");
    }

    public void LaunchBrowser()
    {
        Console.WriteLine($"Minun Kokoelmani: {Address}");
        if (!OpenBrowser) return;
        try { Process.Start(new ProcessStartInfo(Address) { UseShellExecute = true }); }
        catch (Exception exception) when (exception is System.ComponentModel.Win32Exception or InvalidOperationException)
        {
            Console.WriteLine("Selainta ei voitu avata automaattisesti. Avaa yllä oleva osoite selaimessa.");
        }
    }

    public void Dispose()
    {
        if (ownsInstance) instance!.Release();
        instance?.Dispose();
    }
}
