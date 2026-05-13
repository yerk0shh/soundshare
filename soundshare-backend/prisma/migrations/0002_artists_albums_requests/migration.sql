-- Artist table
CREATE TABLE "artists" (
  "id"         BIGSERIAL PRIMARY KEY,
  "name"       VARCHAR(120) NOT NULL UNIQUE,
  "avatar_url" VARCHAR(500),
  "bio"        VARCHAR(500),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Album table
CREATE TABLE "albums" (
  "id"         BIGSERIAL PRIMARY KEY,
  "title"      VARCHAR(120) NOT NULL,
  "artist_id"  BIGINT NOT NULL REFERENCES "artists"("id") ON DELETE CASCADE,
  "cover_url"  VARCHAR(500),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Artist request table
CREATE TABLE "artist_requests" (
  "id"          BIGSERIAL PRIMARY KEY,
  "user_id"     BIGINT NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
  "artist_name" VARCHAR(120) NOT NULL,
  "bio"         VARCHAR(500),
  "status"      VARCHAR(20) NOT NULL DEFAULT 'pending',
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Add artist_id and album_id to tracks
ALTER TABLE "tracks"
  ADD COLUMN "artist_id" BIGINT REFERENCES "artists"("id") ON DELETE SET NULL,
  ADD COLUMN "album_id"  BIGINT REFERENCES "albums"("id")  ON DELETE SET NULL;
