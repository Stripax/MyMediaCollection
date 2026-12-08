PRAGMA foreign_keys = ON;
BEGIN TRANSACTION;
CREATE TABLE CatalogRatings (
    Source TEXT NOT NULL CHECK (Source IN ('TMDB','IGDB','BGG')),
    ExternalId INTEGER NOT NULL,
    MediaType INTEGER NOT NULL,
    RatingsJson TEXT,
    FetchedAt TEXT NOT NULL,
    PRIMARY KEY (Source,ExternalId,MediaType)
);
CREATE TABLE CollectionUserRatings (
    CollectionId INTEGER PRIMARY KEY REFERENCES Collection(Id) ON DELETE CASCADE,
    Rating REAL NOT NULL CHECK (Rating BETWEEN 1 AND 5 AND Rating * 2 = CAST(Rating * 2 AS INTEGER))
);
COMMIT;
