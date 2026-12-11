# MyMediaCollection

## Local Windows application (`main` branch)

The personal Windows build starts from **MyMediaCollection.exe**, starts a server
bound to **127.0.0.1:5158**, and opens the default browser. It includes the .NET
runtime and the built Vue client; Visual Studio, Node.js and a separate .NET
installation are not needed to use it. Keep the published folder intact, including
`wwwroot`, `bootstrap` and `local-app.json`. A desktop shortcut can point to the exe.
The executable uses the browser's `Client/public/favicon.svg` as its Windows icon.
The publish script generates a seven-size ICO (16–256 px) and a
`Minun Kokoelmani.lnk` shortcut in the published folder. Copy that shortcut to
the desktop, or create one from the exe. If you move the published folder,
recreate the shortcut because its target is an absolute path. When updating,
replace the desktop shortcut with the one from the new package.
The console window remains open: close it or press Ctrl+C to stop the server.
Closing the browser tab alone does not stop it. A second launch opens the running
application instead of starting another server against the same collection.

Build a new personal package from the repository root (requires Node/npm and the
.NET SDK only on the build machine):

```powershell
.\scripts\publish-windows.ps1
```

The script first creates an integrity-checked SQLite backup under
`artifacts/backups`, including committed changes in the WAL. It then builds the
client and publishes a self-contained Windows x64 package into a new timestamped
folder under `artifacts/windows`. It refuses to overwrite an existing output
folder. `-Runtime win-arm64` is available for ARM64 Windows. Build outputs and
backups are ignored by Git. **The personal package contains your full collection
as bootstrap data; do not publish or share that folder.** The GitHub Pages demo
on `public` is separate and is not changed by this build process.

Icon generation can also be run explicitly in `Client` with
`npm run build:windows-icon`. It rasterizes the existing SVG using the pinned
build-only `@resvg/resvg-js` dependency and writes
`Backend/MyMediaCollection.API/LocalWindows/MyMediaCollection.ico`.
Use `npm run build:windows-icon -- --check` to verify that the committed ICO
matches the current SVG. The exe user does not need Node.js or this renderer.

### Your collection and settings

On first launch the app makes a checked copy of `bootstrap/collection.db` into
`%LOCALAPPDATA%\MyMediaCollection\MyMediaCollection.db`, only if the destination
does not exist. The original project database and timestamped backup remain
untouched. Subsequent launches and new program versions always keep the existing
application-data database. No migrations or collection consolidation run
automatically. Apply any future documented schema migrations explicitly after
backing up the working database.

The exe version saves changes to the application-data database. The Visual
Studio/`dotnet run` development version continues using the original project
database. **They are separate copies and do not synchronize.** Once you use the
exe for your collection, back up its application-data database rather than
assuming the old project database contains the latest changes. The executable
can make a verified backup even while the app is running:

```powershell
.\MyMediaCollection.exe --backup-database "C:\Backups\MyMediaCollection-new.db"
```

The destination must be a new file. For updates, stop the old app and start the
new exe from its new folder. Do not copy a bootstrap database over the live one.
Browser settings remain associated with the stable local URL. If port 5158 is
occupied by another program, stop that program or configure another port; the
app does not silently bind to a different address or expose itself to the LAN.

Open the toolbar's theme menu and choose **Settings** below the theme choices
to set the default movie/TV format, video game platform, physical/digital copy
type and board/card game format. Digital remains the initial copy-type default.
Settings also offers an independent item name language: Finnish, English or
Follow application language (the default). It changes saved translated TMDB
titles immediately without changing the interface language or custom names;
search still matches both languages. The choice is saved in browser storage.
An independent description language setting offers the same three options and is
also saved in browser storage. TMDB descriptions use the selected language in
imports, editors and series previews, falling back to English if Finnish is
missing. Provider metadata available in only one language is not automatically
translated. Neither the interface language nor the item name preference changes.
Changes are saved automatically in this browser and apply to new manual
and online-search additions; existing items retain their stored values. IGDB
imports use the preferred platform only when it is available for that game.
With black mode selected, this dialog also contains the Matrix code-rain switch,
speed, brightness, text density and reset controls. Turning the rain off hides
its controls without discarding the saved values.

The desktop app reads the same Windows user's existing .NET user-secrets for
TMDB/IGDB/BGG; credentials are not embedded in the package. Alternatively, copy
`settings.example.json` from the package to
`%LOCALAPPDATA%\MyMediaCollection\settings.json` and fill in the required keys.
Do not copy empty example values over existing configured credentials. Environment
variables and command-line settings take precedence. External metadata searches
and cover images still require an internet connection.

For isolated testing, `LocalApp:DataDirectory`, `LocalApp:SeedPath`,
`LocalApp:Port` and `LocalApp:OpenBrowser=false` can be supplied as configuration
arguments or environment variables. `LocalApp:UseUserSecrets=false` prevents
loading personal credentials during tests. Never point test profiles at your
working collection.

### Validate the Windows package

```powershell
$env:MMC_WINDOWS_BUILD = "C:\path\to\published\folder"
node --test Backend/tests/windows-app.test.mjs
```

These integration tests use isolated databases under `artifacts/windows-tests`.
They cover WAL-safe first import, SPA routes/assets, real collection writes,
restart persistence, duplicate launches, cross-origin rejection, online backup
and refusal to overwrite a database. They do not use the personal bootstrap data.

## Backend

### Music / Musiikki

Music supports CD, vinyl, cassette, digital and Other. Add releases manually or
search Discogs by artist/title, select the exact pressing, and save it to the
collection or wishlist. There is no barcode search. Artist, cover, original and
pressing years, label, catalog number, country, genres/styles and the full
tracklist (including headings and subtracks) are saved with the release. A missing
master year stays unknown. Personal notes and ratings work as for other categories.
Discogs community ratings (average out of 5 and vote count) are read from the
selected release, displayed during import and saved with new imports. Missing,
unrated or malformed ratings are shown as unavailable. Existing imports retain
their saved metadata; this change requires no database migration.
Music display names use `Artist - Album`. The album name remains separate in the
edit form. Artist tags toggle an exact artist filter, also available in the filter
panel, and combine with text, genre and format filters. Artist matching ignores
letter case and extra whitespace. Existing music items use this display immediately
without changing stored names or migrating the database.

Discogs release artists and each track's artists are also stored separately in
MusicJson, with artist IDs, canonical names, credited name variations and join
text. Each distinct artist has its own tag; filtering uses the Discogs artist ID
when available, so credited name variations match the same artist. Search covers
both canonical and credited names, including track performers. Various Artists
releases use **VA** as the release artist; individual track performers remain
separate credits and tags. Track-only tags identify their scope in the tooltip.
Existing Discogs items with missing structured credits are enriched when the
collection is loaded and credentials are configured. This preserves custom item
names, saved provider titles, notes, ratings and timestamps. Failed requests can
be retried later, and legacy/manual artist text remains usable without guessing
how to split artist names. No database schema migration is required.

Different Discogs release IDs remain separate entries, even for the same album;
adding the same release twice is rejected. Imported metadata is fetched by the
backend and retained when personal details are edited. Manual music details and
tracks can be edited. Search requests are cached and rate limited.

Before starting the updated backend, apply migration 026 after migration 025.
The explicit helper creates and verifies a SQLite backup first, then checks the
updated database. It includes committed WAL data and skips an already migrated
database. Run it against each database copy you actually use (development and
the published Windows application have separate databases):

```powershell
node scripts/migrate-music.mjs "Backend/MyMediaCollection.API/Data/MyMediaCollection.db"
# Published Windows database, if used:
node scripts/migrate-music.mjs "$env:LOCALAPPDATA/MyMediaCollection/MyMediaCollection.db"
```

Restart the backend after updating. Startup never applies migrations automatically.
Configure these values in .NET user-secrets, environment variables
(`Discogs__ConsumerKey`, `Discogs__ConsumerSecret`) or the Windows app's private
`%LOCALAPPDATA%/MyMediaCollection/settings.json`:

```json
"Discogs": { "ConsumerKey": "YOUR_KEY", "ConsumerSecret": "YOUR_SECRET" }
```

For user-secrets, run these with your actual values on your own computer:

```powershell
dotnet user-secrets set "Discogs:ConsumerKey" "YOUR_KEY" --project Backend/MyMediaCollection.API
dotnet user-secrets set "Discogs:ConsumerSecret" "YOUR_SECRET" --project Backend/MyMediaCollection.API
```

Do not commit credentials. Consumer key/secret authentication reads public Discogs
metadata; OAuth callbacks and access tokens are unnecessary for this feature.
No Discogs account collection or wantlist is modified. API routes:
`GET /api/discogs/search?query=artist+album&page=1`,
`GET /api/discogs/details?discogsId=123`, `POST /api/discogs/import`.

### Books and Google Books

The **Books / Kirjat** category supports manual entry and Google Books searches by
title, author or ISBN (for example `9789510365694`). Plain ISBN-10/ISBN-13 numbers,
including separators or an ISBN label, are automatically sent using Google's
`isbn:` search operator. Title/author and combined advanced queries remain unchanged.
Select the correct edition
and choose hardcover, paperback, e-book, audiobook or Other. The book format is a
personal choice; Google Books does not reliably supply a physical binding type.
Details may include authors, subtitle, description, cover, publisher, publication
date, ISBNs, page count, language, categories and available user rating/count.
Missing provider fields remain unknown. HTML descriptions are rendered as text.
Cover links open Google Books in a new tab. Genre/category tags and filters,
personal half-star ratings, multiple formats, editing, deletion/undo and wishlist
transfers use the existing collection workflow. Default book format is set in Settings.

The backend keeps the API key out of the browser and caches search/detail responses.
Configure the key from the repository root, then restart the backend:

```powershell
dotnet user-secrets set "GoogleBooks:ApiKey" "YOUR_API_KEY" --project Backend/MyMediaCollection.API
```

The environment variable `GoogleBooks__ApiKey` is also supported. Enable the
Google Books API for the key's Google Cloud project. Do not commit the key.
API routes are `GET /api/googlebooks/search?query=...&page=1`,
`GET /api/googlebooks/details?id=...` and `POST /api/googlebooks/import`.
The import endpoint fetches authoritative metadata on the server.

Migration **027** adds `BookJson` to Collection and extends Wishlist without
changing existing category/format numbers. Apply it after migration 026 to each
database copy you use (development and the published Windows app are separate):

```powershell
node scripts/migrate-books.mjs "Backend/MyMediaCollection.API/Data/MyMediaCollection.db"
```

The helper verifies a SQLite backup first, checks the migrated database and skips
already migrated databases. There are no automatic startup migrations. Google
Books data follows the provider's terms, separately from the source code license.
Reference: [Google Books API](https://developers.google.com/books/docs/v1/using).

### Loans / Lainalista

The toolbar loan list records a borrower and a server-generated loan timestamp
for a physical copy already in the collection. Select its format or platform if
the title has several versions. Digital games, digital music, e-books and
audiobooks are excluded; only hardcover and paperback book formats can be lent.
Each copy has at most one active loan. Marking it returned clears its hand icon
in the collection table. Returned records remain in the database with ReturnedAt;
UserId is reserved for future accounts. Active loans prevent changing the lent
copy's format/platform or removing that version. Deleting a title hides its loans;
undoing that deletion restores them, and permanent deletion removes them.

Apply migration **029** with a verified backup (the helper performs both steps):

```powershell
node scripts/migrate-loans.mjs "Backend/MyMediaCollection.API/Data/MyMediaCollection.db"
```

Books can be linked to a **Book series / Kirjasarja** during manual entry,
Google Books import or editing. Search existing series or create a new one;
series are stored locally, separately from movie and game franchises. The series
volume number is optional and editable for both manual and imported books. The
series dialog sorts numbered books numerically, with unnumbered books last. The
tag filters the table, and the series information button opens the books in your
collection. Migration **028** extends the existing local series table while
preserving series IDs and memberships. Apply it after migration 027 (the helper
creates and verifies a database backup first):

```powershell
node scripts/migrate-book-series.mjs "Backend/MyMediaCollection.API/Data/MyMediaCollection.db"
```

### Wishlist

The toolbar's **Wishlist / Toivelista** link opens a persistent wishlist. Add
individual movies, TV series, video games and board/card games manually or via
the existing TMDB, IGDB and BGG searches. Wishlist forms show only the cover,
name, desired format/platform and additional information. Provider metadata is
kept in the background; movie boxes cannot be added to the wishlist.

Wishlist saves and edits reject a title already wished for or owned in the same
format/platform with HTTP 409 (`duplicate` or `alreadyOwned`). Provider IDs identify
imported titles; manual titles use normalized names within their category.
Another format/platform remains allowed and reports when the title is already
owned in another version. Validation and saving share one SQLite transaction.

Movies inside owned box sets also produce an ownership warning and owned-version
tags, while allowing a wish for a separate copy. Owned tags open the actual item
or box editor. Multiple wishes for the same title share one table row, with
**Multiple / Monta** in the format/platform column. Select a wished-version tag
before editing, transferring or deleting that particular wish; other wishes remain.

Each row supports additional information, editing, adding to the collection
and confirmed deletion. **Add to collection** opens the normal collection form
above the wishlist with the saved name, source details, format/platform and
notes prefilled. The wishlist remains open after saving or cancelling. Successful
creation or format/platform merging removes the wish in the same SQLite
transaction. Validation failures, duplicates or database failures leave it intact.

Apply `Backend/MyMediaCollection.API/Data/Migrations/025-add-wishlist.sql` once
after migration 024 and a database backup, then restart the backend. The migration
has been applied to the workspace database after a verified SQLite backup.
It adds a separate `Wishlist` table, including reserved `UserId`, timestamps and
the provider result JSON. Existing collection rows are not changed. Other database
copies, including published Windows installations, need the migration separately;
startup does not apply schema changes automatically.

`GET/POST /api/wishlist`, `PUT/DELETE /api/wishlist/{id}` manage wishes.
Collection creation/import accepts an optional nested `wishlistId`. The backend
verifies its category and provider ID before removing the wish atomically.
Wishlist metadata is for prefilling; provider imports still fetch authoritative
details through their normal server-side API clients.

Run the API from the repository root:

```powershell
dotnet run --project Backend/MyMediaCollection.API --launch-profile http
```

The development API listens at `http://localhost:5157`. Start the client with
`npm run dev` in `Client`; Vite forwards `/api` requests to this address. Restart
Vite after changing its proxy configuration.

`GET /api/collection` returns all saved collection items as a JSON array, newest
ID first. An empty collection returns `[]`; a database error returns 503.
The client filters these items by the selected sidebar category and reloads the
list after a successful save.

`POST /api/collection` accepts JSON such as:

```json
{
  "name": "Example movie",
  "mediaType": 1,
  "mediaFormat": 2,
  "info": "Optional notes"
}
```

`MediaType`: Movie = 1, TvSeries = 2, VideoGame = 3, BoardGame = 4.
`MediaFormat`: Dvd = 1, BluRay = 2, UltraHdBluRay = 3, ThreeDBluRay = 6, BoardGame = 4,
CardGame = 5, Other = 99. Values 4 and 5 are only valid in the board and card
games category (`mediaType: 4`). Movies and TV series accept 1–3 or 99.

`Other = 99` is available in `MediaFormat`, `GamePlatform` and `GameStore`.
The client labels it Muu in Finnish and Other in English, including the table
and edit form. More specific details can be recorded in `Info`. Existing enum
numbers are unchanged and no database schema change is needed for Other.

Video games (`mediaType: 3`) use a separate numeric `platform` instead of a disc
format. Set `mediaFormat` to null or omit it for a video game:

```json
{
  "name": "Console game",
  "mediaType": 3,
  "mediaFormat": null,
  "platform": 9,
  "info": "PlayStation 5 edition"
}
```

`GamePlatform` values and console names are defined in
`Backend/MyMediaCollection.API/Models/GamePlatform.cs`; the corresponding client options
are in `Client/src/models/collection.ts`. Platforms 1–25 cover Xbox, PlayStation,
Nintendo and Sega consoles; PC is platform 26. Digital PC games require `store`, a
numeric `GameStore` enum value: Steam = 1, GOG = 2, Epic Games Store = 3,
Microsoft Store = 4, EA app = 5, Ubisoft Store = 6, Battle.net = 7, itch.io = 8,
Xbox Store = 9, PlayStation Store = 10 and Nintendo eShop = 11. Other remains 99.

```json
{
  "name": "PC game",
  "mediaType": 3,
  "platform": 26,
  "store": 1
}
```

The Digital store field is shown for every video game. It is optional for
console games; digital PC games require it. Selecting a physical copy clears
and disables the field. Other categories omit `store` or set it to null.
The forms offer Xbox Store for Xbox platforms, PlayStation Store for PlayStation
platforms, Nintendo eShop for Switch, Switch 2, Wii U and 3DS, and PC stores
(Steam through itch.io) for PC. Other remains available
for each platform; unlisted platforms use Other, while the Other platform allows
the full store list. Changing platform clears an incompatible selected store;
changing to another category omits it when saving. The table
displays a selected store alongside any platform, for example `PC · Steam` or
`PlayStation 5 · PlayStation Store`.
The API requires a defined platform for video games and rejects a disc format
on those items. Movies and TV series require a disc format and cannot set a
platform. Board and card games (`mediaType: 4`) require `mediaFormat` 4 (board
game), 5 (card game) or 99 (other game). They cannot set a platform or store.
This uses the existing MediaFormat column; no schema migration is required.
Existing items without a game type remain unchanged and display a dash until
a type is selected during editing. The category URL and MediaType value remain
unchanged; its visible name is Lauta- ja korttipelit / Board and card games.

The name is required (up to 300 characters); information is optional (up to
10,000 characters). Success returns HTTP 201 and the saved item with its ID.
Invalid input returns 400; a database error returns 503.

Movie and TV disc formats include DVD (1), Blu-ray (2), 3D Blu-ray (6),
4K UHD Blu-ray (3) and Other (99). The new value does not renumber existing
formats. 3D Blu-ray uses the same blue tag as Blu-ray and is available in
manual and online additions, editing, season ownership, filters and defaults.
Apply `Backend/MyMediaCollection.API/Data/Migrations/024-add-3d-blu-ray.sql`
after migration 023 and a database backup before using the updated backend.
It preserves season ownership and extends the `CollectionSeasons` format
constraint to accept 6. Startup does not apply migrations automatically.

`PUT /api/collection/{id}` updates an existing item with the same JSON fields and
validation as POST. It returns HTTP 200 with the updated item, or 404 if it no
longer exists. `DELETE /api/collection/{id}` deletes that item and returns 204,
or 404 if it does not exist. Database errors return 503 for both operations.
The client asks for confirmation before sending DELETE and reloads the table
after either operation, preserving the selected category filter.

The connection string `ConnectionStrings:Collection` points to
`Data/MyMediaCollection.db`, relative to the API project's content root. The
database must already contain the manually managed `Collection` table with
`Id INTEGER PRIMARY KEY`, `Name TEXT NOT NULL`, `MediaType INTEGER NOT NULL`,
`MediaFormat INTEGER`, `Platform INTEGER`, `Store INTEGER`, and `Info TEXT`.
The API creates no databases or tables.
Run `Backend/MyMediaCollection.API/Data/Migrations/003-add-item-metadata.sql` once after
the first two migrations to add nullable `CreatedAt TEXT`, `UpdatedAt TEXT`, and
`UserId TEXT` columns. Existing items keep NULL for unknown historical metadata.
The local workspace database has this migration applied as well.

The API assigns `CreatedAt` on insertion and `UpdatedAt` on each successful edit.
Timestamps are stored in UTC ISO 8601 format. A newly added item has no
`UpdatedAt` until it is edited; edits preserve `CreatedAt`. GET, POST and PUT
responses include `createdAt`, `updatedAt` and `userId` (nullable).
These fields are server managed and cannot be assigned through POST or PUT.
`UserId` is a nullable text identifier reserved for future authentication, not a
username supplied by the client. It remains NULL for newly added items until
authentication is implemented; updates preserve any existing ownership value.
There is no users table, foreign key or user-based access filtering yet. The
user identifier type and foreign key should be finalized with authentication.

For an existing database without the Platform column, run
`Backend/MyMediaCollection.API/Data/Migrations/001-add-platform.sql` once. It adds a
nullable column and preserves existing data. Games without a platform remain
unassigned until a console is selected when editing; old disc values are never
interpreted as platform values. For a database without Store, run
`Backend/MyMediaCollection.API/Data/Migrations/002-add-store.sql` once after the first
migration. Both columns are nullable and existing data is preserved. The local
workspace database has already been updated. Restart and rebuild the backend
after updating the source code.
Database files are excluded from version control. For a deployed client, configure
the web server to forward `/api` to this API over HTTPS.

Run integration tests from the repository root (requires Node.js with `node:sqlite`
and the Client's npm dependencies for the Vite proxy test):

```powershell
dotnet build Backend/MyMediaCollection.API
node --test Backend/tests/collection-api.test.mjs
```

Tests start the API against a temporary SQLite database. They do not write to the
application's database.

## Duplicate items and owned versions

### Undo item deletion

Apply `Backend/MyMediaCollection.API/Data/Migrations/016-add-undo-delete.sql`
after migration 015 before running the updated API. It adds `DeletedAt` and
`UndoDeleteToken` to `Collection`; it does not change existing items.

The UI requests `DELETE /api/collection/{id}?undo=true`. The API immediately
hides the item from reads, editing and duplicate matching, while retaining its
ID, metadata, versions, seasons and box contents. The response is HTTP 200 with
an `undoToken`. The deletion snackbar offers **Undo** / **Kumoa** for its normal
visible lifetime, including the existing queue and hover pause behavior.
`POST /api/collection/{id}/undo-delete` with `{ "token": "..." }` restores it
atomically and returns the item. The client refreshes the table and shows a green
notification whose name opens the editor. A conflicting newly added copy returns
409 without discarding the deleted item's recovery data.

When the snackbar expires or is dismissed, the client posts the same token to
`/api/collection/{id}/finalize-delete`, permanently deleting the hidden item and
its dependent ownership rows. Finalization is idempotent and cannot delete an
already restored item or a later deletion. Abandoned recovery tokens expire
after 24 hours; their rows are purged on the next undoable deletion. Ordinary
`DELETE /api/collection/{id}` retains its immediate permanent-delete behavior.

### Formats and platforms

Movies, TV series and video games have one collection item with multiple owned
versions. Adding another format or platform returns the existing item ID and
`versionAdded: true`; it does not persist another Collection row. The table
shows all format/platform badges. Filters match a single owned version, so an
Xbox physical copy cannot satisfy a PlayStation digital-copy filter. The editor
has a **Version to edit** selector; its format/platform, store, copy type, TV
season ownership and notes are saved independently. Names, source metadata,
box contents and the cover belong to the shared collection item. Deleting the
item deletes all of its versions. Notes from all versions are available through
the table's information button.

The editor also offers **Add new format** / **Add new platform**. Select the new
copy's details and choose **Add**, or select an existing version to return to
editing. `POST /api/collection/{id}/versions` adds ownership directly to that item
and returns HTTP 201 with the updated item and `versionAdded: true`. It accepts
the usual category and ownership fields (format/platform, store, physical copy,
TV seasons and notes); the required `Name` field does not rename the item.
Shared metadata, names, box contents and existing copies are preserved. Missing
items return 404, unsupported/mismatched categories return 400, and an already
owned format/platform returns the same 409 duplicate response as normal creation.
The existing manual and provider-import workflows remain available.

Manual creation and TMDB/IGDB imports return HTTP 409 when the same game platform
or movie/TV format is already owned. Copy type, store, notes and dates do not
permit adding that platform/format again. TV formats use the actual season
formats when individually owned seasons are specified. The response contains
`code: "collection_duplicate"`, `existingItemId` and `name`. The client displays
a translated error and retains the form values. Editing a version into a
platform/format already used by another version is also rejected. BGG/tabletop
items retain their previous duplicate check and are not combined into versions.

Imported items match by provider ID, independently of title language or custom
names. If either item is manual, normalized names, provider titles and translated
titles are compared. Different known provider IDs remain distinct, including
remakes with equal titles. Boxes are separate from individual titles; their
member sets must match irrespective of order and cover selection.

Checks, metadata writes and version merging use the same immediate SQLite
transaction. Concurrent additions cannot create separate entries for the same
item. Failed saves roll back the entire operation.

Apply `Backend/MyMediaCollection.API/Data/Migrations/014-add-collection-versions.sql`
once after migration 013 before starting the updated API. It adds
`CollectionVersions` for additional versions; the original version remains on
`Collection` for compatibility (version ID 0 in API responses). Additional version
IDs are scoped to their collection item and are supplied as `VersionId` on PUT.

The editor can remove a selected format/platform after a confirmation.
`DELETE /api/collection/{id}/versions/{versionId}` returns the updated item.
Send its version's `deletionToken` as a quoted `If-Match` header; stale snapshots
return HTTP 412 (`collection_version_changed`), missing versions return 404,
and deleting the final version returns 409 (`collection_last_version`). Removing
version 0 promotes one remaining version into the original slot, preserving its
store, copy type, season ownership and notes. Shared names, metadata, cover, box
contents, item ID and creation date remain. Promotion and deletion are atomic.
The editor closes and the table refreshes on success. The last version can only
be removed using the whole-item delete action.

For undoable version removal, apply migration
`Backend/MyMediaCollection.API/Data/Migrations/017-add-version-delete-undo.sql`
after migration 016. It adds `CollectionVersionUndo`, which stores the removed
ownership data until the snackbar expires or the action is undone. The UI sends
`DELETE /api/collection/{id}/versions/{versionId}?undo=true` with the same
`If-Match` header and receives `{ "item": ..., "undoToken": "..." }`.
The red snackbar offers Undo; successful restoration shows a green notification
with the version label and a linked item name, and refreshes the table.

`POST /api/collection/{id}/versions/undo-delete` with `{ "token": "..." }`
restores the ownership as an additional version. Notes, copy type, store,
timestamps and TV season ownership are retained. The currently promoted primary
version and any later edits remain unchanged. Conflicting platforms/formats
return 409 and leave the recovery data available for retry. Tokens are scoped
to the parent item, single-use, and expire after 24 hours. Dismissing or timing
out the notification calls `/api/collection/{id}/versions/finalize-delete` with
the same token; this removes only that recovery record. Permanent parent-item
deletion cascades to its recovery records. Abandoned expired records are purged
on the next undoable version removal. The original permanent version-delete API
without `undo=true` remains available.

After backing up an existing database, previously separate versions can be
consolidated with this explicit one-off command from the API project directory:

```powershell
dotnet run -- --consolidate-collection-versions
```

This does not start the server or contact external services. It keeps the oldest
collection item, moves other formats/platforms and their notes, ownership and
timestamps into versions, and preserves provider metadata. It is safe to rerun.
Historical exact duplicates are retained to avoid silently discarding owned
copies. No consolidation or schema migration runs automatically on startup.
Migration 014 and consolidation have been applied to the local workspace database
after creating a backup.

## TMDB search and import

### Provider and personal ratings

Apply `Backend/MyMediaCollection.API/Data/Migrations/021-add-ratings.sql` after
migration 020 before restarting the updated backend. It adds `CatalogRatings`
and `CollectionUserRatings`. The migration has been applied to the workspace
database after a SQLite backup. Startup does not apply schema migrations.

TMDB imports read `vote_average`/`vote_count` on the original 10-point scale.
IGDB reads `rating`/`rating_count` and
`aggregated_rating`/`aggregated_rating_count` separately on its 100-point scale.
BGG details use `stats=1` and read the user average and users-rated count on the
10-point scale. Malformed, out-of-range and zero-vote scores display as
unavailable. The details panels show source, average and vote count, with
IGDB user and critic scores separated. The table's Ratings column follows Name
and displays provider user scores above personal ratings; provider stars are
converted to the five-star display. Hovering over the provider stars opens the
animated tooltip with source, original numeric score/scale and vote count; this
keeps table rows compact. The full numeric details remain in item details.
Missing ratings are not displayed as zero stars.

The Ratings header has separate globe (provider users) and person (personal)
sorting buttons. Each cycles highest first, lowest first and default order.
Provider scores are compared relative to their original scale, so 8.5/10 and
85/100 are equivalent. Unrated titles stay last in both directions. Rating sort
works with category/name filtering and sorts before pagination. Choosing name
or category sorting replaces the rating sort, and vice versa.

Personal ratings are optional, range from 1 to 5 in half-star increments and can
be set during manual addition or provider import, changed or cleared in the
ordinary item editor. Click half-star targets or use arrow/Home/End keys on the
star control. Requests accept `userRating`; `clearUserRating: true` removes the
personal rating. Omitting both preserves it. It belongs to the logical title,
shared across owned formats/platforms; adding another version preserves an
existing personal rating. Version consolidation and whole-item deletion undo
also retain it. Permanent item deletion removes the personal rating.

Provider scores are cached separately from personal ratings. Existing imported
titles (including TMDB box contents) are filled during collection loading when
credentials are configured, and the cache is refreshed after 24 hours. Successful
unrated responses are cached too. Failed requests retain previous scores and
use a two-minute retry delay. Source request gates still apply, so a first
backfill of a large existing collection may take longer, particularly for BGG.

### Genres, board game topics and mechanics

Apply `Backend/MyMediaCollection.API/Data/Migrations/022-add-catalog-classifications.sql`
after migration 021. Back up the database first. This migration adds a separate
`CatalogClassifications` cache keyed by provider, external ID, media type and
language. No collection ownership records are changed. Migrations do not run
automatically on backend startup.

TMDB movie and TV details supply genre IDs and localized names; Finnish and
English names are saved independently. IGDB expands `genres.id` and `genres.name`.
BGG reads `boardgamecategory` and `boardgamemechanic` links as topics and game
mechanics. Provider IDs remain separate even when names or numeric IDs match.
Provider-supplied IGDB/BGG names are shown without automatic translation.

These fields appear in provider import previews and item details. Each movie,
TV or video game genre has its own outlined tag in the scrollable table tag row.
Box sets show the distinct genres of their contents. Filters offer the available
genres/topics/mechanics for the current category, plus All and Unknown; they
combine with search, existing filters, sorting and pagination. Changing the UI
language updates TMDB names without changing the selected filter IDs.

Import saves the data immediately. Existing imports and TMDB box contents are
filled while loading the collection, using the existing rating refresh service
and provider request limits. Empty results are cached, refresh runs after 24
hours, and failures retain cached data with a two-minute retry delay. A first
backfill may take longer, particularly for BGG. Restart the backend after updating.

### Movie series and game franchises

Apply `Backend/MyMediaCollection.API/Data/Migrations/018-add-catalog-groups.sql`
after migration 017 before starting the updated backend. `CatalogGroups` caches
provider group memberships by provider and external item ID. TMDB movie details
provide `belongs_to_collection`; IGDB queries expand both `franchise` and
`franchises`. Provider group IDs are namespaced, so TMDB collection 99 and IGDB
franchise 99 remain separate. TMDB TV series have no equivalent provider grouping;
their franchises can be assigned manually as described below.
English TMDB group names take precedence when both translations are imported.

Imported metadata exposes optional `groups` entries with `source`, `id` and
`name`. Existing owned imports are backfilled during collection loading, without
changing custom names, ownership, descriptions or covers. Successful empty
results are cached; unavailable services use a retry delay and do not block
normal collection access with a provider error. Credentials remain on the server.

Video game copy types appear as distinct Physical, Digital or Unknown tags next
to platform tags, in both the games and all-items views. Mixed ownership shows
each copy type once; the separate copy-type column is removed. Copy-type tags
toggle the existing copy-type filter, matching platform/store criteria against
the same owned version, and preserve search and other filters.

All table tags toggle their corresponding filters: format, platform/store, copy type,
collection type, genre, franchise, tabletop type/classification and related base
game. Clicking a selected tag clears only its filter fields; other filters and
name search remain unchanged. Selected tags use their solid theme color with
contrasting text. Animated tooltips describe applying/removing the filter.
Platform/store tags filter both values against the same owned version. Related
base games also have a dropdown under Filters and are included in Clear filters.

The info button after the item name opens its series/franchise browser. It has
a 40 px click target and a 24 px icon. Owned
items are included independently of the current search, filters or page. The
right-hand list switches the selected title, cover and source details. The
browser contains no editing fields or Save button. Edit opens the selected
owned title in its normal, separate item editor, even if the title is hidden by
table filters or pagination. Cancel returns to the browser; saving refreshes the
collection and the browser's displayed data. Both cover and metadata
switch with the existing fade transitions. The series/franchise filter combines
with name search, format/platform filters and pagination. Movie boxes contribute
the distinct groups of their TMDB-linked contents, independently of their
manually chosen box name. Provider membership does not turn a title into an
owned box or combine separate titles into one collection row.

For TMDB movie series, the editor also loads all movies in the series through
`GET /api/tmdb/collections/{collectionId}/movies?language=fi-FI` (or `en-US`).
The backend uses TMDB's collection details endpoint, orders movies by release
date (undated movies last), and keeps API credentials on the server. Browsing
does not save anything. Owned movies, including movies inside owned boxes, are
marked and can open their existing editor. Missing movies have an Add button
that opens the normal TMDB import form with the movie selected. Choose the
format and notes, then save; the table and ownership markers refresh through the
existing collection refresh flow. Existing format merging and duplicate
validation still apply. No additional database migration is needed for this
movie list.

IGDB franchise windows likewise show all games reported for the franchise, with
ownership markers and Add buttons for missing games. The list is paginated in
20-game pages through
`GET /api/igdb/franchises/{franchiseId}/games?page=1`. The backend includes games
whose primary `franchise` or additional `franchises` membership matches, ordered
by IGDB ID for stable pagination. The server handles IGDB credentials and rate
limiting through the existing IGDB client. Browsing does not import anything.
The selected game's cover, summary and reported platforms open in the normal
IGDB import form. Platform/store restrictions, physical-copy behavior, duplicate
checks and version merging remain in effect. Saving refreshes collection data
and ownership markers. The list supports retrying a failed page. TV franchise windows continue
to list owned titles only. No additional database migration is needed.

In both TMDB series and IGDB franchise windows, clicking the name of a missing
title previews its cover and source details on the left without saving anything.
The cover links to that title's provider page, and the existing fade transitions
apply when switching previews. A missing Finnish TMDB overview falls back to
English. The Add button remains a separate action opening the normal import
form. Edit is available only for owned titles and opens a separate editing
dialog. While previewing an unowned title, return to an owned title to access
Edit. Successful import returns to the browser and refreshes the collection.

### Franchise list order

Franchise browsers support reordering both owned titles and the provider lists
using the same drag handles and TransitionGroup movement as movie-box contents.
Up/down arrow keys on a handle also move its title. The selected preview remains
selected, and reordering does not change item data, cover choices or table order.
Orders are remembered in browser localStorage separately by provider, franchise
and list. IGDB ordering applies within the currently displayed page, with a
separate order for each page. Unknown/new titles append after the saved order;
missing titles are ignored. If storage is unavailable, dragging still works for
the current window. No database migration or backend restart is needed.

### Manual movie/game franchise memberships

Finnish UI terminology uses **Elokuvasarja** for movies,
**TV-sarjakokonaisuus** for TV series and **Videopelisarja** for video games,
including forms, filters and linking/error messages. The All view uses
**Sarja tai kokonaisuus** for the shared filter. English wording is unchanged;
provider-supplied group names and stored names are not renamed.

Apply `Backend/MyMediaCollection.API/Data/Migrations/020-add-manual-catalog-groups.sql`
after migration 019 before starting the updated backend. It adds
`LocalCatalogGroups` and `CollectionManualCatalogGroups`. The migration has been
applied to the local workspace database after making a backup. Startup does not
apply migrations automatically.

Movie and video-game addition, provider import and editing support selecting an
existing franchise or creating a custom one. New franchises are created only on
save, with normalized names reused within the category. A matching existing
provider group name is reused when available. Up to 20 manual memberships can be
stored per title. These links supplement provider metadata and survive source
refresh, format/platform merging, version changes and whole-item deletion undo.
Removing a manual membership in the editor does not remove provider memberships.
For movies, the **Movie series** field prefills TMDB's series name when no manual
selection has been added. The text remains editable and filters existing series
as you type. If the name has no exact match, **Add new movie series** is offered.
The **Add movie series** button appears only for nonblank input that differs
from the series name supplied by TMDB. Restoring that name hides it again. Pending input
is also committed when the title is saved; cancelling does not create a series.
Late source details do not overwrite text the user has already entered.
Video games use the same searchable field with IGDB franchise names prefilled.
**Add franchise** appears only after entering a different, nonblank name; restoring
the supplied name hides it again. Existing franchises can be selected by typing,
and unknown names offer **Add new franchise**. The behavior applies to manual
addition, IGDB import and editing, with movie and game choices kept separate.
Custom groups use source `LOCAL`; their IDs are separate from TMDB/IGDB group IDs.
Custom group windows list owned titles, as no external provider ID is available.

The franchise browser also offers a selector to link an already owned title to
the open movie/game franchise. Manually linked titles use the same tags, filters
and owned-member browser as provider-linked titles. A provider's full franchise
list still reflects the provider's data; manually linked titles appear in the
owned-member list even when the provider omits that relationship.

`GET /api/catalog-groups?mediaType=1` (movies) or `3` (games) lists known provider
and custom groups. Collection POST/PUT and provider imports accept an optional
`manualGroups` array of `{ "source": "IGDB", "id": 99 }` or
`{ "name": "Deus Ex" }` selections. Omission preserves memberships on update;
an empty array removes the manual links. A new platform/format merges requested
memberships with the existing title's memberships. Responses expose canonical
group objects through `manualGroups`. `POST /api/collection/{id}/catalog-groups`
accepts one selection and adds it to the title without changing its other data.

### TV-series franchises

Apply `Backend/MyMediaCollection.API/Data/Migrations/019-add-tv-franchises.sql`
after migration 018 before starting the updated backend. It creates
`TvFranchises` and adds the nullable `Collection.TvFranchiseId` foreign key.
The migration has been applied to the local workspace database after making a
backup. Migrations do not run automatically at startup.

Manual addition, TMDB TV-series import and editing offer an optional franchise
selector. Choose an existing franchise or enter a new name. A new franchise is
created only when the item is saved; equivalent names reuse the existing entry
after Unicode, whitespace and case normalization. Franchise membership is shared
by all owned formats of a TV series. Adding another format preserves its existing
franchise. Tags, filtering and the shared franchise browser work as for movie
series, and the browser includes only titles in your own collection. Local TV
franchises use source `TV`, separate from TMDB and IGDB group identifiers.

TV franchise selection is a searchable field in manual addition, TMDB import
and editing. Typing filters existing names; unknown names offer **Add new
franchise**. Exact normalized matches reuse the existing franchise. The current
selection is prefilled when editing, and clearing the field removes membership.
New franchises are saved together with the title, so cancelling creates nothing.
The **Add franchise** button appears only for a nonblank name that differs from
the current/confirmed franchise name. Restoring that name or clearing the field
hides the button. Clicking it confirms the selection and closes the suggestion
list; it does not save a new franchise separately from the title.

`GET /api/tv-franchises` lists existing franchises as `source`, `id` and `name`.
Collection create/update requests and TMDB import's nested `item` accept an
optional `tvFranchise` selection: `{ "id": 7 }` selects an existing franchise,
and `{ "name": "Stargate" }` creates or reuses one. On update, `{}` removes
membership; omitting the selection preserves it. Responses expose the selected
franchise through `tvFranchise`. Only TV series accept this selection.

Manual addition remains available for every category. The separate **Add with
TMDB search** dialog is available on All, Movies and TV series. Search results
use the selected UI language (`fi-FI` or `en-US`), support pagination, and let
the user choose a title before entering their copy's format and personal notes.
The item name is prefilled but can be changed. Search alone saves nothing.

Run `Backend/MyMediaCollection.API/Data/Migrations/004-add-tmdb-metadata.sql` once after
migration 003. It adds `TmdbMetadata` and the nullable `Collection.TmdbMetadataId`
foreign key. This migration has been applied to the local workspace database;
its existing items are preserved and remain unlinked. Restart/rebuild the API
after a source update. Migrations are explicit and are not run at startup.

`TmdbMetadata` stores the TMDB ID, media type, language, localized and original
titles, overview, release/first-air date, poster path and UTC fetch timestamp.
The combination of TMDB ID, media type and language is unique: multiple copies
can share metadata, while a movie and a TV series with the same numeric ID
remain distinct. Metadata and the new collection item are saved in one
transaction. Regular editing preserves the link and personal fields remain
separate from TMDB metadata. Changing category through the API clears the link.
Deleting a copy does not remove metadata used by other copies.

Set credentials on the **backend only**, using .NET user secrets from the
repository root (replace the placeholder locally):

```powershell
dotnet user-secrets set "Tmdb:ApiKey" "YOUR_TMDB_API_KEY" --project Backend/MyMediaCollection.API
```

Alternatively set `Tmdb:ReadAccessToken` to TMDB's API Read Access Token. When
both are present, the read access token takes precedence. Environment variables
`Tmdb__ApiKey` and `Tmdb__ReadAccessToken` are also supported. Do not place
credentials in Client files, `VITE_` variables or tracked settings. User secrets
are loaded in Development. Use the hosting environment's secret configuration
for deployment. No real credential is included in this repository.

`GET /api/tmdb/search?query=Matrix&mediaType=1&language=fi-FI&page=1`
returns normalized results. `mediaType` is 1 (movie) or 2 (TV series).
`POST /api/tmdb/import` accepts:

```json
{
  "tmdbId": 603,
  "language": "fi-FI",
  "item": {
    "name": "The Matrix",
    "mediaType": 1,
    "mediaFormat": 2,
    "info": "My copy's notes"
  }
}
```

The backend fetches canonical details from TMDB before saving; it does not trust
poster paths or metadata supplied by the browser. API responses contain
`tmdbMetadataId`, `tmdbId` and `posterPath` (null for manual items). Posters use
TMDB's HTTPS image CDN and are shown beside the item name. Image bytes are not
stored in SQLite. The UI includes TMDB's logo and attribution notice.

Missing credentials return 503 with code `tmdb_not_configured`; invalid
credentials, network errors and timeouts return a controlled error. Search or
import failure leaves manual addition available and does not save a partial
item. HttpClient URL logging is disabled for this client because API-key
authentication uses a query parameter.

Integration tests use a local mock TMDB server and test credentials. The
server-side `Tmdb:BaseUrl` setting exists for this isolated setup; leave it unset
in normal use so requests go to `https://api.themoviedb.org/3/`.

References: [TMDB authentication](https://developer.themoviedb.org/docs/authentication-application),
[images](https://developer.themoviedb.org/docs/image-basics), and
[attribution](https://developer.themoviedb.org/docs/faq).

## IGDB video game search and import

The **Add with IGDB search** button is available on All and Video games. It uses
the same search-dialog component as TMDB while keeping the workflows separate:
IGDB imports require the user's platform; digital PC copies also require a game store.
Manual addition remains available. IGDB's platform names are shown as reference;
they are not confused with the application's own platform enum values.
Searches retrieve the game title, overview, first release date, platforms and
cover. IGDB text is shown as returned (usually English), without claiming a
Finnish translation. The interface itself is localized.

IGDB authentication requires a Twitch application's **Client ID and Client
Secret**, not a TMDB-style API key. Set them locally on the backend:

```powershell
dotnet user-secrets set "Igdb:ClientId" "YOUR_TWITCH_CLIENT_ID" --project Backend/MyMediaCollection.API
dotnet user-secrets set "Igdb:ClientSecret" "YOUR_TWITCH_CLIENT_SECRET" --project Backend/MyMediaCollection.API
```

Start/restart the API with the Development launch profile after setting secrets.
For deployed environments use `Igdb__ClientId` and `Igdb__ClientSecret` in the
host's secret configuration. Neither value belongs in frontend files or Git.
The backend obtains an app token from Twitch, caches it until shortly before
expiry, and retries a rejected token once with a fresh token. IGDB requests are
serialized with at least 300 ms between starts to stay below the documented
four-requests-per-second limit. Credentials and tokens are never returned to
the browser; logging is disabled for the IGDB and OAuth HTTP clients.

Migration `Backend/MyMediaCollection.API/Data/Migrations/005-add-igdb-metadata.sql`
creates `IgdbMetadata` and the nullable `Collection.IgdbMetadataId` foreign key.
It has been applied to the local workspace database after a backup. Other
databases must run it once after migration 004 before starting the new API.
Existing collection items and TMDB links are preserved.

IGDB metadata is unique by IGDB game ID and stores the title, overview, release
date, cover image ID, platform names and UTC fetch time. It is stored in the
same transaction as the new collection item. Multiple console/PC copies can
share game metadata while retaining their own name, platform, store and notes.
Ordinary edits preserve the link; changing category through the API clears it.
Deleting a copy does not delete shared metadata. Covers are loaded over HTTPS
from IGDB's image CDN and are shown in the table and editor.

`GET /api/igdb/search?query=Halo&page=1` returns `page`, `hasNextPage`, and up to
20 normalized results. `POST /api/igdb/import` accepts:

```json
{
  "igdbId": 1942,
  "item": {
    "name": "My game",
    "mediaType": 3,
    "mediaFormat": null,
    "platform": 9,
    "info": "My copy's notes"
  }
}
```

For digital PC use `platform: 26` and supply `store`. The server re-fetches canonical
IGDB details before saving and does not trust metadata sent by the browser.
Collection responses include nullable `igdbMetadataId`, `igdbId` and
`coverImageId`. Controlled error codes distinguish missing configuration (503),
credentials/network errors (502), rate limiting (429), and missing games (404).
Search input is length-limited and escaped as an APICalypse string literal.

Tests use local IGDB/OAuth mocks. The server-only `Igdb:BaseUrl` and
`Igdb:TokenUrl` settings support that isolation; leave them unset in normal use.
Live IGDB requests require real credentials and are not part of automated tests.
See [IGDB documentation](https://api-docs.igdb.com/) and
[Twitch client credentials](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/#client-credentials-grant-flow).

## Stored source details in the editor

Collection GET, POST/import and PUT responses include nullable `sourceMetadata`.
For linked items it contains the source (`TMDB` or `IGDB`), source title,
original title when available, overview, release/first-air date, data language,
source platform names and UTC retrieval timestamp. Manual items return null.
These values are read from the existing metadata tables; no additional schema
migration or external API call is needed to open the editor. Metadata is loaded
in batches for the linked IDs, rather than making a request for every row.

The editor shows this information read-only, separately from the user's name,
format/platform/store and personal notes. Source text is displayed as stored,
while labels and date formatting follow the UI language. Unknown dates and
missing overviews have localized placeholders. Saving personal changes does not
overwrite the cached source metadata.

## Physical video game copies

Migration `Backend/MyMediaCollection.API/Data/Migrations/006-add-physical-copy.sql` adds
nullable `IsPhysical INTEGER`, constrained to 0/1 or NULL. It has been applied to
the local database after a backup, preserving existing rows and leaving their
historical copy type unknown (NULL). Run it once after migration 005 in other
databases before starting this version of the API.

Video game addition, IGDB import and editing have a **Physical copy** checkbox.
`isPhysical: true` denotes a physical copy and false a digital copy. New game
requests without the field default to false; historical NULL values appear
unchecked in the editor and are recorded as the selected checkbox value when
saved. Non-game items keep NULL and cannot set this field through the API.
The flag is stored with the user's collection copy, not the shared IGDB record.

All video games can select any defined store or Other. The store may be cleared
for a console or physical PC game. Digital PC games require one. The new console
store enum values are 9 (Xbox Store), 10 (PlayStation Store) and 11 (Nintendo eShop); existing enum
values are unchanged. Regular POST/PUT and IGDB import all use the same rules.

## Localized TMDB item names

Migration `Backend/MyMediaCollection.API/Data/Migrations/007-add-custom-name.sql` adds
`Collection.IsNameCustom`. The local database has been migrated after a backup;
other databases must run it once after migration 006. Existing manual and
renamed items default to custom names. A linked movie/TV item whose stored name
exactly matches its cached TMDB title is classified as automatic. Existing names
and other collection data are not rewritten by the migration.

TMDB imports fetch both `fi-FI` and `en-US` details and reuse the existing
`TmdbMetadata` table's unique TMDB ID/media type/language key. No separate
translation table is needed. `useLocalizedName` on the TMDB import request states
whether the user kept the suggested name. When omitted, the backend compares
the supplied name with the primary source title. A custom name is kept in
`Collection.Name`; language selection never overwrites this stored field.

Collection responses include `isNameCustom` and nullable `localizedTitles`,
for example `{ "fi": "Tappajahai", "en": "Jaws" }`. Automatic TMDB movie/TV
names follow the UI language, falling back to the original title, then another
available translation, then the stored name. Manual items, renamed copies and
IGDB items always display their stored name. Search matches the stored name,
both cached TMDB titles and the original title, combined with category filtering.

The edit form opens with the displayed name and sends `nameWasEdited` for linked
TMDB items. False preserves both the stored name and its custom/automatic state
when saving unrelated changes. True marks the new name as custom. API callers
that omit this flag mark a changed name as custom through the normal comparison.

On collection load, the backend fills missing Finnish/English details for
existing TMDB links using the configured credentials, with up to three parallel
requests. Successful translations are persisted. Missing credentials skip this
work; TMDB errors preserve collection access and use cached/original names.
Failed translation attempts have a two-minute retry delay (five minutes for
empty translations). Changing the UI language uses cached titles and makes no
new API request. Secondary-language failures do not block a primary-language
import. Both languages' overviews are also persisted in the existing metadata
rows and returned as `sourceMetadata.localizedOverviews`. The editor displays the
overview in the UI language, falling back to the other language when unavailable,
or the no-overview message when neither exists. Legacy responses without this
dictionary use the original overview. The source-language row is hidden.

## TV seasons, episodes and ownership

Migration `Backend/MyMediaCollection.API/Data/Migrations/008-add-tv-season-ownership.sql`
adds nullable TMDB season/episode totals and cached season details, the
`Collection.IsCompleteBox` flag, and `CollectionSeasons`. The migration has been
applied locally after a backup, preserving existing collection and source data.
Run it once after migration 007 for other databases before starting the API.
Existing items start without an inferred complete box or owned seasons.

TMDB TV details include `numberOfSeasons`, `numberOfEpisodes`, and `seasons`
(season number, localized name and episode count). Search selection retrieves
these through `GET /api/tmdb/details?tmdbId=603&mediaType=2&language=fi-FI` before
showing ownership choices. Season 0 (specials) is excluded from regular-season
choices. Cached source details show the totals in the editor. Collection loading
fills missing totals for older linked series using the existing TMDB retry and
credential handling; source totals are never inferred from user ownership.

Manual addition, TMDB import and editing can set TV-only fields:

```json
{
  "name": "My series",
  "mediaType": 2,
  "mediaFormat": 2,
  "isCompleteBox": false,
  "ownedSeasons": [
    { "seasonNumber": 1, "mediaFormat": 1 },
    { "seasonNumber": 3, "mediaFormat": 3 }
  ]
}
```

The default format is retained on the collection item; each owned season has its
own DVD/Blu-ray/3D Blu-ray/4K UHD Blu-ray/Other format. The table displays distinct owned
formats and a Complete box marker where selected. With a complete box, all known
regular seasons are included on save, preserving explicit per-season formats and
using the default for missing ones. Manual series can enter a season count to
build selection choices without requiring TMDB. That count is a form aid, not
TMDB metadata; the owned season rows and complete-box flag are persisted.

Unchecked seasons are not stored. Unchecking one season clears the complete-box
checkbox; clearing the checkbox alone retains individual selections. Existing
selections are restored when editing. Old API callers that omit both ownership
fields preserve existing ownership on unrelated edits. Supplying an empty
`ownedSeasons` list explicitly clears the selections. Clearing only the box flag
preserves existing seasons. Ownership fields are rejected for non-TV categories.
Season numbers must be unique and between 1 and 1000; only disc-format enums are
allowed. Item updates and season replacements share a transaction, and deleting
an item cascades to its owned season rows. Shared TMDB metadata remains intact.

## Cover links to source pages

Table and editor covers open the item's TMDB movie/TV page or IGDB game page in
a new tab. TMDB URLs use the stored ID and category. IGDB URLs use the validated
slug provided by IGDB, never a name guessed from the editable collection title.
Migration `009-add-igdb-source-url.sql` adds `IgdbMetadata.SourceUrl`; apply it
once after migration 008 before running the updated API. Existing game links
are filled on collection loading when IGDB credentials are configured, without
changing stored titles or other metadata. Successful links are persisted;
failed attempts retry after two minutes and missing slugs after five minutes.
The collection remains accessible if IGDB is unavailable. Manual items without
a source link keep a plain image. Links support keyboard focus and announce
the source and new tab in both UI languages.

## BoardGameGeek search and import

BGG search is available in All and Board/card games alongside manual addition.
The integration uses the authenticated XML API2 (`search` and `thing`) and keeps
the application token on the backend. Configure the approved application's token
from the repository root, then restart the backend:

```powershell
dotnet user-secrets set "Bgg:ApiKey" "YOUR_BGG_APPLICATION_TOKEN" --project Backend/MyMediaCollection.API
```

For deployment, use the environment variable `Bgg__ApiKey`. Never put this token
in a frontend `.env` file or committed application settings. See the official
[BGG authentication guide](https://boardgamegeek.com/using_the_xml_api) and
[XML API2 reference](https://boardgamegeek.com/wiki/page/BGG_XML_API2).

Apply `Backend/MyMediaCollection.API/Data/Migrations/010-add-bgg-metadata.sql` once after
migration 009 before running the updated API. It creates `BggMetadata` and a
nullable `Collection.BggMetadataId` reference. Existing items remain unchanged.
The local database is backed up before applying this migration. No automatic
schema changes happen on application startup.

Endpoints:

- `GET /api/bgg/search?query=Catan&page=1`: board games and expansions, including
  card games catalogued by BGG, paginated locally at 20 results per page.
- `GET /api/bgg/details?bggId=13`: primary title, description, publication year,
  cover, player range, play time and suggested age.
- `POST /api/bgg/import`: `{ "bggId": 13, "item": { "name": "CATAN",
"mediaType": 4, "mediaFormat": 4, "info": "Own notes" } }`.

The client selects board game (4), card game (5) or other (99) explicitly; BGG's
board-game category does not reliably distinguish physical card games. Source
details are read-only and separate from the collection name and personal notes.
BGG descriptions are displayed as plain text, usually English. Covers link to
the BGG item in the table and editor, with the existing tooltip and hover styles.
BGG attribution is shown in the import dialog and tables containing BGG items.

Imports obtain canonical details from BGG or its server cache rather than trusting
browser-supplied metadata. Metadata is shared between copies, saved atomically
with collection items, and preserved on edits. Changing category detaches the
link; deleting a copy leaves shared metadata intact. Only BGG image hosts are
accepted. XML external entities and DTDs are disabled and document size is limited.

Outgoing BGG calls are serialized with a five-second minimum spacing; search
results are cached for ten minutes and details for 24 hours in backend memory.
BGG's queued response (202), authentication errors, throttling and malformed XML
produce controlled form/snackbar errors without partial saves. Cancellation is
forwarded. For isolated tests, `Bgg:BaseUrl` and
`Bgg:RequestIntervalMilliseconds` can point to the local mock with a zero delay;
production defaults to `https://boardgamegeek.com/xmlapi2/` and 5000 ms.

### BGG expansions and required games

Migration `011-add-bgg-expansion-details.sql` adds nullable `IsExpansion` and
`RequiredGamesJson` to `BggMetadata`. Apply it after migration 010; existing
entries start with unknown classification rather than being assumed base games.
On collection loading, missing classifications are fetched using the existing
BGG credentials, cache and request spacing. Only the expansion fields are
updated, preserving source titles, descriptions and personal copy details.
Failures keep the collection accessible and retry after two minutes.

Search and details expose `isExpansion` from the XML item type
`boardgameexpansion`. Required games come from `link type="boardgameexpansion"`
with `inbound="true"`; outgoing links describe expansions for the item and are
excluded. IDs and names are validated and deduplicated, self-links are ignored,
and BGG URLs are generated from IDs. More than one required game can be listed,
including another expansion. An empty list means BGG lists no requirements;
the UI does not infer that the expansion is independently playable.

The import preview shows the source classification and required-game links.
The editor uses the source values as defaults for the editable collection
classification and base games described below. BGG source metadata itself is
preserved. The classification is separate from board/card/other format.

Table required-game badges have no underline and toggle the related-base-game
filter. Their adjacent info buttons preserve the detail/link actions: a BGG ID match anywhere in the
loaded collection opens that copy's editor, including when its row is hidden by
search. Renamed copies are matched by BGG ID rather than title. If several
copies share an ID, the first in collection order is selected. When no copy
exists, the info link opens the BGG page in a new tab. Saving through this editor
refreshes the collection and focus returns to the info button after closing.

### Editable tabletop classification and base games

Migration `012-add-board-game-classification.sql` adds nullable
`Collection.BoardGameKind` and `Collection.BaseGamesJson`; apply it after
migration 011. Existing manual tabletop items default to Base game, while BGG
items retain source defaults until the user saves their own selection.

Manual creation and editing expose a classification dropdown between Name and
Game type: Base game (1), Expansion (2), Other (99). For expansions and Other items, users can
select one or more required games from the collection or enter names manually.
The editor no longer duplicates the classification in the read-only BGG panel.
Table badges follow these editable values, including manually added games.

API requests may supply `boardGameKind` and `baseGames`, for example:

```json
{
  "name": "My expansion",
  "mediaType": 4,
  "mediaFormat": 5,
  "boardGameKind": 2,
  "baseGames": [
    { "collectionItemId": 20 },
    { "name": "A game outside my collection" }
  ]
}
```

Each reference can contain `collectionItemId`, `bggId`, and `name`. Selected
collection references are validated server-side and their names and BGG IDs
come from the stored item. Self-reference, missing items and non-tabletop
references are rejected atomically. Parent renames are reflected on reads;
deleting a parent leaves its saved name and BGG reference available. Parent
deletion never deletes an expansion. Typed names without a BGG ID are plain
filter tags; adjacent info buttons open collection references in the item editor
and BGG references on the source page when no owned copy exists.

Omitting the new fields preserves existing choices for older clients. An empty
`baseGames` array clears relationships. Switching to Base game clears
the relationships; switching between Expansion and Other preserves them.
Other items can represent accessories such as figure packs without being marked
as expansions. Switching categories clears tabletop-specific choices.
BGG imports default to provider values, and future provider backfills do not
overwrite user selections. Personal classification and reference saves share
the collection transaction.

### Movie and TV collections

Apply `013-add-media-collections.sql` after migration 012. It adds
`Collection.IsCollection` and the ordered `CollectionContents` table, preserving
existing items as ordinary titles. Back up the database before applying it.

The **Collection** checkbox before Name enables a movie box. New TV series use
**Entire series / Complete box** under season ownership instead; both manual
and TMDB TV addition omit collection mode. The TV item-type filter uses
**Complete box** (`isCompleteBox`) instead of Collection, and combines this
with format filtering within the same owned version. Previously stored TV
collections remain readable and editable. A box is one
collection row with its own name and one shared disc format. Manual creation
accepts `isCollection: true` and `collectionContents: [{ "name": "First movie" }]`.
The editor supports changing member names and adding or removing members.
In TMDB import and the editor, drag a member's handle to reorder the contents,
or focus the handle and use the up/down arrow keys. The first member supplies
the cover and TMDB link; the ordered contents are saved with the box.
Click a member's name in TMDB import, or its **Details** button in the editor,
to inspect that member's TMDB information without changing the order.
In the editor, the inspected member also supplies the preview cover, which fades
when the selection changes. Saving sends `coverTmdbId` with the contents and
uses that member's cover and source link in the table. Reopening the editor
retains this choice. The cover must belong to a saved member; omitting
`coverTmdbId` retains the first-member behavior for older API callers.
Each member's saved metadata, including Finnish and English overviews and TV
season/episode counts, is returned in `collectionContents[].sourceMetadata`.
Reordering the contents keeps this information attached to the correct member.
TV boxes do not use individual season ownership or per-season formats.

TMDB imports accept `tmdbIds: [701, 702]` alongside `tmdbId: 701` and
`item.isCollection: true`. Search and select titles repeatedly, then enter a
name for the box. The first selected title supplies its cover and source link.
All titles must belong to the selected category, and the ordered selection is
saved with their TMDB references. The box name remains user-defined when the
interface language changes. Search also matches its member names.

Imports fetch primary metadata for all members before saving; a failed lookup
leaves no partial box. Changes to the item and contents share one transaction.
In the editor, **Add an item to the collection** opens the same TMDB search
dialog in member selection mode. It adds the selected title to the draft box,
using the box's shared format, without creating a separate collection row.
Existing TMDB members cannot be selected again. Canceling the editor discards
the draft member. On save, the API fetches canonical metadata for new TMDB IDs
in `collectionContents`, using `tmdbLanguage` (`fi-FI` or `en-US`, default `en-US`)
and the other supported language. Metadata and box changes are saved together;
a failed primary lookup leaves the box unchanged. Client-supplied posters and
metadata are ignored when saving. No new database migration is needed.
Omitting collection fields preserves an
existing box for older API callers. Turning collection mode off clears the
member list, and deleting a box cascades to its contents while keeping shared
TMDB metadata.

## Application version history

The top bar shows a divider after the collection title and a link displaying the
most recently saved version number. Until the first entry is added, it reads
**Version history**. The dialog contains a version-number field, a changes text
area, and existing history below the fields. Entries are listed newest first
with horizontal separators. Descriptions are rendered as plain text with line
breaks preserved. Save is enabled only when both fields have non-whitespace
content and the new version is valid and newer; Cancel does not write anything.
New version numbers contain dot-separated nonnegative integers. Parts are compared
numerically without integer precision limits, so 0.6.11 is newer than 0.6.2 and
0.6.2.1 is an allowed revision. Missing parts count as zero: 0.6.2, 0.6.2.0 and
0.06.02 represent the same version and cannot be added twice. The new number
must exceed every existing numeric version. Older nonnumeric legacy labels are
preserved but excluded from this comparison. Inline errors are localized.

In new-entry mode the version field suggests the highest numeric version with
its last component incremented (0.6.2 → 0.6.3, 0.6.9 → 0.6.10,
0.6.2.1 → 0.6.2.2). The field remains editable; a history refresh never replaces
the user's input, including a deliberately cleared field. Cancelling an edit
returns to a fresh suggestion. With no numeric history, the field stays empty.

Each entry has an edit button that
prefills these fields, plus a separate delete button with confirmation. Cancel
editing returns the form to new-entry mode. Successful edits update the header
when the newest entry is corrected; editing an older entry retains its original
place. Deleting the newest entry reveals the previous version, and deleting all
entries restores the Version history link. Successful saves update the top-bar
number immediately, and history is loaded again on the next visit.

Version deletion notifications are red and offer **Undo**. A successful undo
shows a green notification, reloads the history and updates the top-bar version
even when the dialog is closed. Existing editor drafts are preserved. Restoration
retains the original ID, version number, description, timestamp, user ID and
insertion order. Later additions are preserved and reserve IDs belonging to
pending deletions. Equivalent version numbers or occupied IDs produce a conflict
instead of overwriting history. Dismissing/expiring the notification finalizes
the deletion; abandoned undo records expire after one day and are cleaned on
the next undo-enabled deletion.

Apply `Backend/MyMediaCollection.API/Data/Migrations/023-add-version-history-undo.sql`
after migration 022 and restart the backend. `VersionHistoryUndo` stores temporary
server-side deletion snapshots keyed by a random, single-use token. Existing
history records are not modified by the migration. Back up the database first.

Apply `Backend/MyMediaCollection.API/Data/Migrations/015-add-version-history.sql`
once after migration 014 before running the updated backend. The local database
has been backed up and this migration applied; no application version has been
invented or seeded. The new `VersionHistory` table contains `Id`, `VersionNumber`,
`Description`, server-generated UTC `CreatedAt`, and nullable `UserId`. UserId is
reserved for future authentication and remains NULL; client-supplied author IDs
or timestamps are ignored. Existing collection data is not changed.

- `GET /api/version-history`: all entries ordered by ID descending (insertion
  order, not semantic version sorting).
- `POST /api/version-history`: `{ "versionNumber": "1.0.0", "description": "Changes" }`.
  Returns the saved entry with HTTP 201. Both fields are trimmed and required,
  with limits of 64 and 20,000 characters. Reusing a version number returns HTTP
  409 with `code: "version_exists"` (also for equivalent numeric versions).
  A lower number returns 409 with `code: "version_not_newer"` and `currentVersion`;
  a nonnumeric format returns 400 with `code: "version_invalid"`. The check and
  insert share an immediate SQLite transaction to protect concurrent saves.
  Other validation failures return 400 and database failures return a generic 503.
- `PUT /api/version-history/{id}`: corrects the version number and description
  with required-field, length and duplicate-text checks. The newer-version rule
  applies only to new entries, so historical corrections remain possible. The entry ID, creation
  date and author remain unchanged, and the original insertion order is retained.
- `DELETE /api/version-history/{id}`: removes that entry and returns HTTP 204.
  The application uses `?undo=true`, returning HTTP 200 with an `undoToken`.
  `POST /api/version-history/{id}/undo-delete` accepts `{ "token": "..." }` and
  returns the restored entry (200), missing/expired token (404), or conflicting
  version/ID (409). `POST /api/version-history/{id}/finalize-delete` accepts the
  same token and discards only its pending snapshot (204).
  Missing entries return 404 for both update and delete. The client asks for
  confirmation before sending a delete request. Failed edits or deletes leave
  the form or confirmation open with a translated error.

Editing and deletion use the existing table from migration 015; no additional
schema migration is required.

## Collection table pagination

The table displays 10 items per page by default. An **Items per page** selector
with 10, 20, 30, 50 and All sits beside the page controls below the table. Pagination
the table shows the visible range, total matching count, page numbers, and
Previous/Next buttons. Up to three pages are shown in full. With more pages,
only the current, next and last page numbers are shown; hidden ranges use
three dots. Previous/Next still allow moving through every page. All hides the page buttons and shows every
matching item. Page size is a presentation setting; clearing filters or changing
category retains it. The selected size is saved in browser localStorage as
`mmc-page-size` and restored on the next visit. Missing, invalid or unavailable
storage falls back to 10; blocked storage does not prevent pagination.

Search, category filters and sorting apply to the entire loaded collection
before it is sliced into pages. Changing those criteria or page size returns to
page 1. Data refreshes keep the selected page unless it no longer exists, such
as after deleting the only item on the last page. Page changes use the same
Vue TransitionGroup exit-right and enter-left animations as item deletion and
addition, waiting for old rows to leave before entering the new page. Rapid page
changes end on the latest requested page, and reduced-motion preferences use
the existing row-transition styles. Search-result counts and provider credits
refer to the whole filtered result. No API or database migration is required.

## License and footer

Copyright (c) 2026 Juha Karjalainen. The application source code is licensed
under the MIT License; see [LICENSE](LICENSE). Third-party service content,
images and logos are subject to their own terms.

The shared footer is displayed on the home page and every collection category.
It contains the author, current year, MIT license link, and TMDB, IGDB and BGG
logos, source links and attribution text. The existing provider attributions
below collection tables are retained. The footer follows the selected language
and theme and remains in document flow below the content.
