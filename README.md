# SoundShare

SoundShare is a music sharing app with a React frontend and a Node.js backend.

## Run

```bash
docker compose up --build
```

- Frontend: http://localhost:5174
- API: http://localhost:28080
- Swagger UI: http://localhost:28080/docs

## Backend Architecture

The backend was rewritten from Spring Boot to Node.js to match the assignment requirement. The Java source is left in the repository as historical reference, but Docker now runs the Express/Prisma implementation in `soundshare-backend/src`.

- Framework: Express.js
- ORM: Prisma Client
- Database: PostgreSQL 15
- Validation: Zod for request bodies and validated dotenv configuration
- Security: bcrypt password hashing, JWT access tokens, reusable/revocable refresh tokens, RBAC middleware
- Rate limiting: max 5 `/api/auth/register` or `/api/auth/login` attempts per minute per IP
- API docs: Swagger UI mounted at `/docs`

Critical secrets are validated at startup. The app refuses to boot if `DATABASE_URL`, `JWT_SECRET`, or `CORS_ALLOWED_ORIGINS` are missing or invalid.

## Auth Demo Flow

1. `POST /api/auth/register`
2. `POST /api/auth/login`
3. Call a protected endpoint with `Authorization: Bearer <accessToken>`
4. `POST /api/auth/refresh`
5. `POST /api/auth/logout`

Admin users require `role: "ADMIN"` and `adminInviteCode: "admin-code-2026"` during registration when using the default Docker Compose environment.

## Preserved Business Features

- Track catalog with cursor pagination
- Admin track create/update/delete and audio upload
- User library
- Playlists and playlist tracks
- Posts, comments, and optional track snippets
- Listening history and top-track stats
- Social follow suggestions, following list, and friend activity
- User profile and admin user management

## Tests

```bash
cd soundshare-backend
npm test
npm run lint
```

The CI pipeline runs lint, tests, and Docker build.
