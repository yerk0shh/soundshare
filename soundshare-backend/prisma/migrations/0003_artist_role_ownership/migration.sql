ALTER TABLE "artists" ADD COLUMN IF NOT EXISTS "user_id" BIGINT;

CREATE UNIQUE INDEX IF NOT EXISTS "artists_user_id_key" ON "artists"("user_id");

ALTER TABLE "artists"
  ADD CONSTRAINT "artists_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "artist_follows" (
  "id" BIGSERIAL NOT NULL,
  "user_id" BIGINT NOT NULL,
  "artist_id" BIGINT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "artist_follows_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "artist_follows_user_id_artist_id_key"
  ON "artist_follows"("user_id", "artist_id");

ALTER TABLE "artist_follows"
  ADD CONSTRAINT "artist_follows_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "artist_follows"
  ADD CONSTRAINT "artist_follows_artist_id_fkey"
  FOREIGN KEY ("artist_id") REFERENCES "artists"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
