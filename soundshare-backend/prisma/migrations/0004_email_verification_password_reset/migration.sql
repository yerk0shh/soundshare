-- Add email verification fields to users
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_verified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "verification_token" VARCHAR(128);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "ghost_mode_until" TIMESTAMP;

-- Password reset tokens table
CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
  "id" BIGSERIAL PRIMARY KEY,
  "user_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" VARCHAR(128) UNIQUE NOT NULL,
  "expires_at" TIMESTAMP NOT NULL,
  "used" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP NOT NULL DEFAULT now()
);

-- Reactions table
CREATE TABLE IF NOT EXISTS "reactions" (
  "id" BIGSERIAL PRIMARY KEY,
  "user_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "track_id" BIGINT NOT NULL REFERENCES "tracks"("id") ON DELETE CASCADE,
  "emoji" VARCHAR(10) NOT NULL,
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  UNIQUE("user_id", "track_id")
);

-- Block table
CREATE TABLE IF NOT EXISTS "blocks" (
  "id" BIGSERIAL PRIMARY KEY,
  "blocker_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "blocked_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  UNIQUE("blocker_id", "blocked_id")
);

-- Weekly recap table
CREATE TABLE IF NOT EXISTS "weekly_recaps" (
  "id" BIGSERIAL PRIMARY KEY,
  "user_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "week_start" TIMESTAMP NOT NULL,
  "top_tracks" JSONB NOT NULL DEFAULT '[]',
  "top_artists" JSONB NOT NULL DEFAULT '[]',
  "total_plays" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  UNIQUE("user_id", "week_start")
);
