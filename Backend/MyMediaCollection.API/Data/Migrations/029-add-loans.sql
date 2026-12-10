PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;
CREATE TABLE Loans (
    Id INTEGER PRIMARY KEY,
    CollectionItemId INTEGER NOT NULL REFERENCES Collection(Id) ON DELETE CASCADE,
    VersionId INTEGER NOT NULL CHECK (VersionId >= 0),
    Borrower TEXT NOT NULL CHECK (length(trim(Borrower)) BETWEEN 1 AND 200),
    CreatedAt TEXT NOT NULL,
    ReturnedAt TEXT,
    UserId TEXT
);
CREATE UNIQUE INDEX IX_Loans_ActiveVersion ON Loans(CollectionItemId, VersionId) WHERE ReturnedAt IS NULL;
COMMIT;
