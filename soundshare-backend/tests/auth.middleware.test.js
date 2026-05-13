process.env.NODE_ENV = "test";
process.env.PORT = "8080";
process.env.DATABASE_URL = "postgresql://soundshare:soundshare@localhost:5432/soundshare";
process.env.JWT_SECRET = "test-secret-that-is-longer-than-thirty-two-chars";
process.env.CORS_ALLOWED_ORIGINS = "http://localhost:5174";

const request = require("supertest");
const { createApp } = require("../src/app");
const { signAccessToken } = require("../src/utils/jwt");

jest.mock("@prisma/client", () => {
  const user = { id: 1n, username: "u", email: "u@mail.com", role: "USER", avatarUrl: null, bio: null };
  return {
    PrismaClient: jest.fn().mockImplementation(() => ({
      user: {
        findUnique: jest.fn(async () => user)
      },
      $disconnect: jest.fn()
    }))
  };
});

test("protected endpoint rejects missing token with 401", async () => {
  const app = createApp();
  const response = await request(app).get("/api/users/me");
  expect(response.status).toBe(401);
});

test("RBAC rejects authenticated non-admin with 403", async () => {
  const app = createApp();
  const token = signAccessToken({ id: 1n, email: "u@mail.com", role: "USER" });
  const response = await request(app).get("/api/users").set("Authorization", `Bearer ${token}`);
  expect(response.status).toBe(403);
});
