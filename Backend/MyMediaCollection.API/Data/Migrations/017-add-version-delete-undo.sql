PRAGMA foreign_keys = ON;
BEGIN TRANSACTION;
CREATE TABLE CollectionVersionUndo (
    Token TEXT PRIMARY KEY NOT NULL,
    CollectionItemId INTEGER NOT NULL REFERENCES Collection(Id) ON DELETE CASCADE,
    VersionJson TEXT NOT NULL,
    DeletedAt TEXT NOT NULL
);
CREATE INDEX IX_CollectionVersionUndo_Item ON CollectionVersionUndo(CollectionItemId);
COMMIT;
