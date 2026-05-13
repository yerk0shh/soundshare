/**
 * Full API integration test suite
 * Run: npm run test:integration  (docker compose up должен быть запущен)
 *
 * Стратегия: регистрируемся и логинимся ОДИН РАЗ в beforeAll,
 * токены переиспользуются во всех тестах.
 */

const request = require("supertest");

const BASE = "http://localhost:28080";

// Bypass rate limit для integration тестов
const TEST_BYPASS = { "x-test-bypass": "soundshare-integration-test-2026" };

let userToken    = "";
let adminToken   = "";
let refreshToken = "";

const api = (method, path) =>
  request(BASE)[method](path)
    .set("Accept", "application/json")
    .set(TEST_BYPASS);

const auth = (method, path, token) =>
  api(method, path).set("Authorization", `Bearer ${token}`);

const ts          = Date.now();
const USER_EMAIL  = `user_${ts}@test.com`;
const ADMIN_EMAIL = `admin_${ts}@test.com`;

// ─── Setup ────────────────────────────────────────────────────────────────

beforeAll(async () => {
  // Регистрируем USER
  const regUser = await api("post", "/api/auth/register").send({
    username: `user_${ts}`,
    email:    USER_EMAIL,
    password: "Pass12345",
  });
  if (regUser.status !== 201) {
    console.error("Register USER failed:", regUser.status, regUser.body);
  }

  // Регистрируем ADMIN
  const regAdmin = await api("post", "/api/auth/register").send({
    username:       `admin_${ts}`,
    email:          ADMIN_EMAIL,
    password:       "Pass12345",
    role:           "ADMIN",
    adminInviteCode: "soundshare-admin-2026",
  });
  if (regAdmin.status !== 201) {
    console.error("Register ADMIN failed:", regAdmin.status, regAdmin.body);
  }

  // Логин USER — сохраняем токены
  const loginUser = await api("post", "/api/auth/login").send({
    email:    USER_EMAIL,
    password: "Pass12345",
  });
  if (loginUser.status !== 200) {
    console.error("Login USER failed:", loginUser.status, loginUser.body);
  }
  userToken    = loginUser.body.accessToken  || "";
  refreshToken = loginUser.body.refreshToken || "";

  // Логин ADMIN
  const loginAdmin = await api("post", "/api/auth/login").send({
    email:    ADMIN_EMAIL,
    password: "Pass12345",
  });
  if (loginAdmin.status !== 200) {
    console.error("Login ADMIN failed:", loginAdmin.status, loginAdmin.body);
  }
  adminToken = loginAdmin.body.accessToken || "";
}, 30000);

// ─── 1. Infrastructure ────────────────────────────────────────────────────

describe("Infrastructure", () => {
  test("GET /health returns ok", async () => {
    const res = await api("get", "/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  test("GET /docs returns Swagger UI HTML", async () => {
    const res = await request(BASE).get("/docs/");
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/swagger/i);
  });
});

// ─── 2. Token protection ──────────────────────────────────────────────────

describe("Auth — Token protection", () => {
  test("GET /api/users/me — no token returns 401", async () => {
    const res = await api("get", "/api/users/me");
    expect(res.status).toBe(401);
  });

  test("GET /api/users/me — invalid token returns 401", async () => {
    const res = await api("get", "/api/users/me")
      .set("Authorization", "Bearer not.a.real.token");
    expect(res.status).toBe(401);
  });

  test("GET /api/users/me — valid USER token returns 200", async () => {
    expect(userToken).not.toBe(""); // диагностика: токен должен быть получен
    const res = await auth("get", "/api/users/me", userToken);
    expect(res.status).toBe(200);
    expect(res.body.email).toBe(USER_EMAIL);
    expect(res.body.role).toBe("USER");
  });

  test("GET /api/users/me — valid ADMIN token returns 200", async () => {
    expect(adminToken).not.toBe("");
    const res = await auth("get", "/api/users/me", adminToken);
    expect(res.status).toBe(200);
    expect(res.body.role).toBe("ADMIN");
  });
});

// ─── 3. RBAC ──────────────────────────────────────────────────────────────

describe("RBAC", () => {
  test("GET /api/users — USER role returns 403", async () => {
    const res = await auth("get", "/api/users", userToken);
    expect(res.status).toBe(403);
  });

  test("GET /api/users — ADMIN role returns 200 with array", async () => {
    const res = await auth("get", "/api/users", adminToken);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  test("POST /api/tracks — USER role returns 403", async () => {
    const res = await auth("post", "/api/tracks", userToken).send({
      title: "Test", artist: "Artist",
    });
    expect(res.status).toBe(403);
  });

  test("POST /api/tracks — ADMIN role returns 201", async () => {
    const res = await auth("post", "/api/tracks", adminToken).send({
      title: `Track_${ts}`, artist: "TestArtist", genre: "Pop",
    });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id");
    expect(res.body.title).toBe(`Track_${ts}`);
  });
});

// ─── 4. Refresh & Logout ──────────────────────────────────────────────────

describe("Auth — Refresh and Logout", () => {
  test("POST /api/auth/refresh — valid token returns new accessToken", async () => {
    expect(refreshToken).not.toBe("");
    const res = await api("post", "/api/auth/refresh").send({ refreshToken });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("accessToken");
    // Обновляем токен для следующих тестов
    refreshToken = res.body.refreshToken || refreshToken;
  });

  test("POST /api/auth/refresh — fake token returns 401", async () => {
    const res = await api("post", "/api/auth/refresh").send({
      refreshToken: "fake-token-that-does-not-exist-abcdefghij",
    });
    expect(res.status).toBe(401);
  });

  test("POST /api/auth/logout — revokes token, returns 204", async () => {
    const res = await api("post", "/api/auth/logout").send({ refreshToken });
    expect(res.status).toBe(204);
  });

  test("POST /api/auth/refresh — revoked token returns 401", async () => {
    const res = await api("post", "/api/auth/refresh").send({ refreshToken });
    expect(res.status).toBe(401);
  });
});

// ─── 5. Tracks — Cursor pagination ────────────────────────────────────────

describe("Tracks — Cursor pagination", () => {
  test("GET /api/tracks — returns items and nextCursor", async () => {
    const res = await api("get", "/api/tracks");
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("items");
    expect(res.body).toHaveProperty("nextCursor");
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  test("GET /api/tracks?limit=1 — returns at most 1 item", async () => {
    const res = await api("get", "/api/tracks?limit=1");
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeLessThanOrEqual(1);
  });

  test("GET /api/tracks?q=TestArtist — search works", async () => {
    const res = await api("get", "/api/tracks?q=TestArtist");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });
});

// ─── 6. Business logic — Library & Playlists ──────────────────────────────

describe("Business logic", () => {
  let trackId;

  test("POST /api/tracks — ADMIN creates track", async () => {
    const res = await auth("post", "/api/tracks", adminToken).send({
      title: "LibraryTrack", artist: "Lib", genre: "Jazz",
    });
    expect(res.status).toBe(201);
    trackId = res.body.id;
  });

  test("POST /api/tracks/:id/library — USER adds track to library", async () => {
    const res = await auth("post", `/api/tracks/${trackId}/library`, userToken);
    expect([204, 409]).toContain(res.status);
  });

  test("POST /api/playlists — USER creates playlist", async () => {
    const res = await auth("post", "/api/playlists", userToken).send({
      name: "My Playlist",
    });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id");
  });

  test("GET /api/playlists — USER gets own playlists", async () => {
    const res = await auth("get", "/api/playlists", userToken);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});

// ─── 7. Error handling ────────────────────────────────────────────────────

describe("Error handling", () => {
  test("Unknown route returns 404", async () => {
    const res = await api("get", "/api/does-not-exist");
    expect(res.status).toBe(404);
  });

  test("Invalid JSON body returns 400 or 422", async () => {
    const res = await request(BASE)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("not-json");
    expect([400, 422]).toContain(res.status);
  });
});
