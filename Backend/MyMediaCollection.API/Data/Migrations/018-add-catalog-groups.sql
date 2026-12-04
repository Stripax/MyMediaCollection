BEGIN TRANSACTION;
CREATE TABLE CatalogGroups (
    Source TEXT NOT NULL,
    ExternalId INTEGER NOT NULL,
    GroupsJson TEXT NOT NULL,
    Language TEXT NOT NULL,
    PRIMARY KEY (Source, ExternalId)
);
COMMIT;
