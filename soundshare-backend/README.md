# SoundShare Backend API

A production-grade Node.js/Express backend for a music social platform — inspired by Airbuds. Built with Prisma ORM, PostgreSQL, Redis, and BullMQ.

---

## Tech Stack

- **Runtime**: Node.js 20 + Express
- **ORM**: Prisma (PostgreSQL) — no raw SQL anywhere
- **Auth**: JWT (access) + refresh token rotation (SHA-256 hashed in DB)
- **Queue**: BullMQ + Redis (email jobs, weekly recap cron)
- **Email**: Nodemailer (Mailtrap for dev, any SMTP for prod)
- **Validation**: Zod schemas on every endpoint
- **Docs**: Swagger UI at `/docs`

---

## Quick Start

### Prerequisites
- Node.js 20+
- PostgreSQL 14+
- Redis 7+

### Setup

```bash
git clone <your-repo>
cd soundshare-backend

cp .env.example .env
# Edit .env — set DATABASE_URL, JWT_SECRET, REDIS_URL, SMTP_* values

npm install
npx prisma migrate deploy
npm start
```

API runs at `http://localhost:3001`  
Swagger docs at `http://localhost:3001/docs`

### Docker (recommended)

```bash
cp .env.example .env
# Edit .env with your secrets

docker-compose up --build
```

---

## Running Tests

```bash
npm test
# or
npx jest --runInBand --forceExit
```

---

## Environment Variables

See `.env.example` for the full list. Critical vars (app won't boot without them):

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Min 32 chars, used to sign access tokens |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowed origins |

Optional but needed for email features:

| Variable | Description |
|---|---|
| `REDIS_URL` | Redis connection (BullMQ, rate limiting) |
| `SMTP_HOST` | SMTP server host (e.g. smtp.mailtrap.io) |
| `SMTP_USER` / `SMTP_PASS` | SMTP credentials |
| `APP_URL` | Public URL for email links |

---

## Architecture Decisions

### Authentication
- Access tokens: 15-minute JWT (stateless, verified via signature)
- Refresh tokens: 30-day, stored as SHA-256 hash in DB (never plaintext)
- Rotation: each `/refresh` call revokes the old token and issues a new pair
- Email verification required before login — unverified users get 403
- Password reset tokens: 1-hour expiry, single-use, stored hashed

### Email Queue (BullMQ)
All emails are sent **asynchronously** through a BullMQ queue backed by Redis. The API endpoint returns immediately (non-blocking). The email worker processes jobs with 3 retries + exponential backoff.

If Redis is not configured (dev without Redis), emails fall back to synchronous send.

Email types implemented:
1. `verify` — email verification on registration
2. `welcome` — sent after successful verification
3. `reset` — password reset link
4. `weekly_recap` — Sunday cron summary of listening history

### Ghost Mode
When enabled via `PATCH /api/users/me/ghost-mode`, sets `ghostModeUntil = now + 1h` on the user. The history `/play` endpoint checks this field — if active, the play is not recorded, so it won't appear on friends' activity feeds.

### Weekly Recap Cron
A BullMQ repeating job runs every Sunday at midnight. It:
1. Groups each user's listening history by track/artist for the past 7 days
2. Upserts a `WeeklyRecap` record
3. Sends a recap email via the email queue

Users can also request their recap on-demand via `GET /api/users/me/recap`.

### Pagination
All list endpoints use **cursor-based pagination** (keyset) on the primary key:
- Query params: `?limit=20&cursor=<lastId>`
- Response: `{ items: [...], nextCursor: <id|null> }`

---

## API Endpoints

Full Swagger docs at `/docs`. Key endpoint groups:

### Auth (`/api/auth`)
| Method | Path | Description |
|---|---|---|
| POST | /register | Register (sends verification email) |
| GET | /verify-email?token= | Verify email |
| POST | /resend-verification | Resend verification email |
| POST | /login | Login (requires verified email) |
| POST | /refresh | Rotate refresh token |
| POST | /logout | Revoke refresh token |
| POST | /forgot-password | Send password reset email |
| POST | /reset-password | Reset password with token |

### Social (`/api/social`)
| Method | Path | Description |
|---|---|---|
| GET | /suggestions | User suggestions (no role filter) |
| POST | /follow/:userId | Follow a user |
| DELETE | /follow/:userId | Unfollow |
| GET | /activity | Friends' activity feed (paginated) |
| POST | /activity/:trackId/react | React to a track (emoji) |
| DELETE | /activity/:trackId/react | Remove reaction |
| GET | /compatibility/:userId | Music taste compatibility % |
| POST | /block/:userId | Block a user |
| DELETE | /block/:userId | Unblock |

### Users (`/api/users`)
| Method | Path | Description |
|---|---|---|
| GET | /me | Current user profile |
| PATCH | /me/ghost-mode | Enable/disable ghost mode |
| GET | /me/recap | Current week's listening recap |

---

## Bugs Fixed

1. **Suggestions role filter** — removed `role: "USER"` from suggestions query; ARTISTs now appear
2. **Activity feed pagination** — replaced hardcoded `take: 20` with cursor-based pagination
3. **Posts pagination** — `prisma.post.findMany()` now uses cursor + limit (was fetching all)
4. **registerSchema ARTIST** — documented that ARTIST role is assigned by admin; registration only allows USER/ADMIN
5. **.env in repo** — `.env` added to `.gitignore`; `.env.example` provided
6. **History N+1 query** — stats route now batches track lookups via `findMany({ where: { id: { in: [...] } } })`
7. **node_modules in repo** — added to `.gitignore`

---

## Features Added (Pre-Defense Requirements)

- ✅ Email verification on signup (real email via SMTP)
- ✅ Password reset via email
- ✅ BullMQ email queue (async, non-blocking)
- ✅ Ghost mode (PATCH /me/ghost-mode)
- ✅ Reactions on tracks in activity feed
- ✅ Weekly Recap cron (BullMQ repeating job, every Sunday)
- ✅ Music compatibility endpoint
- ✅ Block/unblock users
- ✅ Docker + docker-compose
- ✅ All list endpoints paginated

