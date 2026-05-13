/**
 * Unit tests for auth business logic
 */
const { sha256, randomToken } = require("../src/utils/crypto");
const bcrypt = require("bcryptjs");

describe("crypto utils", () => {
  test("sha256 produces consistent 64-char hex", () => {
    const h1 = sha256("hello");
    const h2 = sha256("hello");
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });

  test("sha256 is collision-resistant for different inputs", () => {
    expect(sha256("abc")).not.toBe(sha256("xyz"));
  });

  test("randomToken produces base64url string >= 64 chars", () => {
    const token = randomToken();
    expect(token.length).toBeGreaterThanOrEqual(64);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test("two randomTokens are never equal", () => {
    expect(randomToken()).not.toBe(randomToken());
  });
});

describe("password hashing", () => {
  test("bcrypt hash verifies correctly", async () => {
    const hash = await bcrypt.hash("MyPassword1", 10);
    expect(await bcrypt.compare("MyPassword1", hash)).toBe(true);
    expect(await bcrypt.compare("WrongPassword1", hash)).toBe(false);
  });

  test("bcrypt hash is never plaintext", async () => {
    const hash = await bcrypt.hash("MyPassword1", 10);
    expect(hash).not.toBe("MyPassword1");
    expect(hash).toMatch(/^\$2[ab]\$/);
  });
});
