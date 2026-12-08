BEGIN TRANSACTION;
CREATE TABLE CatalogClassifications (
    Source TEXT NOT NULL CHECK (Source IN ('TMDB','IGDB','BGG')),
    ExternalId INTEGER NOT NULL,
    MediaType INTEGER NOT NULL,
    Language TEXT NOT NULL,
    ClassificationsJson TEXT NOT NULL,
    FetchedAt TEXT NOT NULL,
    PRIMARY KEY (Source,ExternalId,MediaType,Language)
);
COMMIT;
