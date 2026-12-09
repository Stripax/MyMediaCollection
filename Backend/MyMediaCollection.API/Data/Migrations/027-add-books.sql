-- Run once after migration 026 and a verified database backup. No startup migration.
PRAGMA foreign_keys=ON;
BEGIN IMMEDIATE;
ALTER TABLE Collection ADD COLUMN BookJson TEXT;
CREATE TABLE Wishlist_books (
 Id INTEGER PRIMARY KEY,
 Name TEXT NOT NULL CHECK(length(trim(Name)) BETWEEN 1 AND 300),
 MediaType INTEGER NOT NULL CHECK(MediaType IN (1,2,3,4,5,6)),
 MediaFormat INTEGER,
 Platform INTEGER,
 Info TEXT,
 Source TEXT CHECK(Source IN ('tmdb','igdb','bgg','discogs','googlebooks')),
 MetadataJson TEXT,
 CreatedAt TEXT NOT NULL,
 UpdatedAt TEXT,
 UserId TEXT
);
INSERT INTO Wishlist_books SELECT * FROM Wishlist;
DROP TABLE Wishlist;
ALTER TABLE Wishlist_books RENAME TO Wishlist;
COMMIT;
