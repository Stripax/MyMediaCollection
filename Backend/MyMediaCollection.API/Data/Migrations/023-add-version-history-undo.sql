BEGIN TRANSACTION;
CREATE TABLE VersionHistoryUndo (
    Token TEXT PRIMARY KEY NOT NULL,
    EntryId INTEGER NOT NULL UNIQUE,
    VersionNumber TEXT NOT NULL,
    Description TEXT NOT NULL,
    CreatedAt TEXT NOT NULL,
    UserId TEXT,
    DeletedAt TEXT NOT NULL
);
COMMIT;
