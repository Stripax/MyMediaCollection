PRAGMA foreign_keys = ON;
BEGIN TRANSACTION;
CREATE TABLE LocalCatalogGroups (
    Id INTEGER PRIMARY KEY,
    MediaType INTEGER NOT NULL CHECK (MediaType IN (1, 3)),
    Name TEXT NOT NULL,
    NormalizedName TEXT NOT NULL,
    UNIQUE (MediaType, NormalizedName)
);
CREATE TABLE CollectionManualCatalogGroups (
    CollectionId INTEGER NOT NULL REFERENCES Collection(Id) ON DELETE CASCADE,
    Source TEXT NOT NULL CHECK (Source IN ('TMDB', 'IGDB', 'LOCAL')),
    GroupId INTEGER NOT NULL CHECK (GroupId > 0),
    Name TEXT NOT NULL,
    PRIMARY KEY (CollectionId, Source, GroupId)
);
COMMIT;
