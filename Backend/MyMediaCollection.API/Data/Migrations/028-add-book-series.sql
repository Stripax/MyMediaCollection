PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

CREATE TABLE LocalCatalogGroups_books (
    Id INTEGER PRIMARY KEY,
    MediaType INTEGER NOT NULL CHECK (MediaType IN (1, 3, 6)),
    Name TEXT NOT NULL,
    NormalizedName TEXT NOT NULL,
    UNIQUE (MediaType, NormalizedName)
);
INSERT INTO LocalCatalogGroups_books (Id, MediaType, Name, NormalizedName)
SELECT Id, MediaType, Name, NormalizedName FROM LocalCatalogGroups;
DROP TABLE LocalCatalogGroups;
ALTER TABLE LocalCatalogGroups_books RENAME TO LocalCatalogGroups;

COMMIT;
