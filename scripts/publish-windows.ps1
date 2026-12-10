param(
    [ValidateSet('win-x64', 'win-arm64')]
    [string]$Runtime = 'win-x64',
    [string]$OutputDirectory
)
$ErrorActionPreference = 'Stop'
$repoRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if (-not $OutputDirectory) {
    $OutputDirectory = Join-Path $repoRoot ('artifacts\windows\MyMediaCollection-' + $Runtime + '-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
}
$OutputDirectory = [IO.Path]::GetFullPath($OutputDirectory)
if (Test-Path -LiteralPath $OutputDirectory) {
    throw "Julkaisuhakemisto on jo olemassa. Valitse uusi hakemisto, jotta aiempia tiedostoja ei korvata: $OutputDirectory"
}
$apiProject = Join-Path $repoRoot 'Backend\MyMediaCollection.API'
$backupDirectory = Join-Path $repoRoot 'artifacts\backups'
New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
$backupPath = Join-Path $backupDirectory ('MyMediaCollection-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + '.db')

Push-Location $apiProject
try {
    # SQLite backup includes committed WAL data. The original database is never changed.
    & dotnet run -c Release --no-launch-profile -- --backup-database $backupPath
    if ($LASTEXITCODE -ne 0) { throw 'Tietokannan varmuuskopiointi epäonnistui.' }
} finally { Pop-Location }

Push-Location (Join-Path $repoRoot 'Client')
try {
    if (-not (Test-Path 'node_modules')) {
        & npm ci
        if ($LASTEXITCODE -ne 0) { throw 'Käyttöliittymän riippuvuuksien asennus epäonnistui.' }
    }
    & npm run build:windows-icon
    if ($LASTEXITCODE -ne 0) { throw 'Windows-kuvakkeen luonti epäonnistui.' }
    & npm run build
    if ($LASTEXITCODE -ne 0) { throw 'Käyttöliittymän rakentaminen epäonnistui.' }
} finally { Pop-Location }

& dotnet publish (Join-Path $apiProject 'MyMediaCollection.API.csproj') -c Release -r $Runtime --self-contained true `
    -p:LocalWindows=true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true `
    -p:PublishTrimmed=false -p:DebugType=embedded -o $OutputDirectory
if ($LASTEXITCODE -ne 0) { throw 'Windows-julkaisu epäonnistui. Varmuuskopio on silti tallessa.' }

$webRoot = Join-Path $OutputDirectory 'wwwroot'
New-Item -ItemType Directory -Path $webRoot -Force | Out-Null
Get-ChildItem -LiteralPath (Join-Path $repoRoot 'Client\dist') -Force | Copy-Item -Destination $webRoot -Recurse
$bootstrapDirectory = Join-Path $OutputDirectory 'bootstrap'
New-Item -ItemType Directory -Path $bootstrapDirectory -Force | Out-Null
Copy-Item -LiteralPath $backupPath -Destination (Join-Path $bootstrapDirectory 'collection.db')
Set-Content -LiteralPath (Join-Path $OutputDirectory 'local-app.json') -Value '{"application":"MyMediaCollection.LocalWindows"}' -Encoding utf8
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'windows-README.txt') -Destination (Join-Path $OutputDirectory 'LUE-MINUT.txt')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'settings.example.json') -Destination $OutputDirectory
$executablePath = Join-Path $OutputDirectory 'MyMediaCollection.exe'
$shortcutShell = New-Object -ComObject WScript.Shell
$shortcut = $shortcutShell.CreateShortcut((Join-Path $OutputDirectory 'Minun Kokoelmani.lnk'))
$shortcut.TargetPath = $executablePath
$shortcut.WorkingDirectory = $OutputDirectory
$shortcut.IconLocation = "$executablePath,0"
$shortcut.Description = 'Minun Kokoelmani – paikallinen Windows-sovellus'
$shortcut.Save()
Write-Output "Windows-versio: $(Join-Path $OutputDirectory 'MyMediaCollection.exe')"
Write-Output "Alkuperäisen kokoelman varmuuskopio: $backupPath"
Write-Output 'Pidä julkaisuhakemiston tiedostot yhdessä. Tämä henkilökohtainen paketti sisältää kopion kokoelmastasi.'
