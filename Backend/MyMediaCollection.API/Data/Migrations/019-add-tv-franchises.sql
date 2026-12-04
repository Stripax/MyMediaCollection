PRAGMA foreign_keys = ON;
BEGIN TRANSACTION;
CREATE TABLE TvFranchises (
    Id INTEGER PRIMARY KEY,
    Name TEXT NOT NULL,
    NormalizedName TEXT NOT NULL UNIQUE
);
ALTER TABLE Collection ADD COLUMN TvFranchiseId INTEGER REFERENCES TvFranchises(Id);
CREATE INDEX IX_Collection_TvFranchise ON Collection(TvFranchiseId);
COMMIT;
