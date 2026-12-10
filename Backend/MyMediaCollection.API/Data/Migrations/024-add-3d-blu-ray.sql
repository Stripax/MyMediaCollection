-- Run once after 023-add-version-history-undo.sql, after backing up the database.
-- Preserve season ownership while allowing MediaFormat.ThreeDBluRay (6).
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;
CREATE TABLE "CollectionSeasons_3d" (
    "CollectionItemId" INTEGER NOT NULL REFERENCES "Collection"("Id") ON DELETE CASCADE,
    "SeasonNumber" INTEGER NOT NULL CHECK ("SeasonNumber" BETWEEN 1 AND 1000),
    "MediaFormat" INTEGER NOT NULL CHECK ("MediaFormat" IN (1, 2, 3, 6, 99)),
    PRIMARY KEY ("CollectionItemId", "SeasonNumber")
);
INSERT INTO "CollectionSeasons_3d" ("CollectionItemId", "SeasonNumber", "MediaFormat")
SELECT "CollectionItemId", "SeasonNumber", "MediaFormat" FROM "CollectionSeasons";
DROP TABLE "CollectionSeasons";
ALTER TABLE "CollectionSeasons_3d" RENAME TO "CollectionSeasons";
COMMIT;
