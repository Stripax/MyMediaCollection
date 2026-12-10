PRAGMA foreign_keys=ON;
BEGIN IMMEDIATE;
CREATE TABLE Wishlist (
 Id INTEGER PRIMARY KEY,
 Name TEXT NOT NULL CHECK(length(trim(Name)) BETWEEN 1 AND 300),
 MediaType INTEGER NOT NULL CHECK(MediaType IN (1,2,3,4)),
 MediaFormat INTEGER,
 Platform INTEGER,
 Info TEXT,
 Source TEXT CHECK(Source IN ('tmdb','igdb','bgg')),
 MetadataJson TEXT,
 CreatedAt TEXT NOT NULL,
 UpdatedAt TEXT,
 UserId TEXT
);
COMMIT;
