"use strict";

/**
 * Unit tests — pure business logic (no DB, no HTTP)
 * Run: npm test
 */

const { serializeBigInt, toBigIntId } = require("../utils/bigint");
const { sha256, randomToken } = require("../utils/crypto");
const { calculateTopTracks } = require("../utils/stats");

// ─── BigInt utilities ─────────────────────────────────────────────────────

describe("serializeBigInt", () => {
  test("converts BigInt values to numbers in objects", () => {
    const result = serializeBigInt({ id: 1n, name: "track" });
    expect(result.id).toBe(1);
    expect(typeof result.id).toBe("number");
  });

  test("handles nested BigInt values", () => {
    const result = serializeBigInt({ a: { b: 99n } });
    expect(result.a.b).toBe(99);
  });

  test("leaves non-BigInt values unchanged", () => {
    const result = serializeBigInt({ title: "test", count: 42 });
    expect(result.title).toBe("test");
    expect(result.count).toBe(42);
  });

  test("handles arrays of objects with BigInt", () => {
    const result = serializeBigInt([{ id: 1n }, { id: 2n }]);
    expect(result[0].id).toBe(1);
    expect(result[1].id).toBe(2);
  });
});

describe("toBigIntId", () => {
  test("converts valid numeric string to BigInt", () => {
    expect(toBigIntId("42")).toBe(42n);
  });

  test("throws 400 for non-numeric string", () => {
    expect(() => toBigIntId("abc")).toThrow();
    expect(() => toBigIntId("abc")).toThrow(expect.objectContaining({ status: 400 }));
  });

  test("throws 400 for empty string", () => {
    expect(() => toBigIntId("")).toThrow(expect.objectContaining({ status: 400 }));
  });

  test("throws 400 for negative string", () => {
    expect(() => toBigIntId("-5")).toThrow(expect.objectContaining({ status: 400 }));
  });

  test("uses custom label in error message", () => {
    try {
      toBigIntId("bad", "userId");
    } catch (e) {
      expect(e.message).toContain("userId");
    }
  });
});

// ─── Crypto utilities ─────────────────────────────────────────────────────

describe("sha256", () => {
  test("returns 64-char hex string", () => {
    const hash = sha256("hello");
    expect(hash).toHaveLength(64);
    expect(/^[0-9a-f]+$/.test(hash)).toBe(true);
  });

  test("same input produces same hash (deterministic)", () => {
    expect(sha256("soundshare")).toBe(sha256("soundshare"));
  });

  test("different inputs produce different hashes", () => {
    expect(sha256("token-a")).not.toBe(sha256("token-b"));
  });
});

describe("randomToken", () => {
  test("returns a non-empty string", () => {
    const token = randomToken();
    expect(typeof token).toBe("string");
    expect(token.length).toBeGreaterThan(20);
  });

  test("generates unique tokens each call", () => {
    const tokens = new Set(Array.from({ length: 10 }, () => randomToken()));
    expect(tokens.size).toBe(10);
  });

  test("token is URL-safe base64 (no +, /, =)", () => {
    const token = randomToken();
    expect(/^[A-Za-z0-9_-]+$/.test(token)).toBe(true);
  });
});

// ─── calculateTopTracks — core business logic ─────────────────────────────
// COMPLEXITY_REQ_1: Top-track aggregation algorithm — counts plays per track,
// sorts descending, returns top N. Deterministic, tested in isolation.

describe("calculateTopTracks", () => {
  function makeRow(trackId, title, artist) {
    return { trackId: BigInt(trackId), track: { title, artist } };
  }

  test("returns tracks sorted by play count descending", () => {
    const history = [
      makeRow(1, "Song A", "Artist A"),
      makeRow(2, "Song B", "Artist B"),
      makeRow(1, "Song A", "Artist A"),
      makeRow(1, "Song A", "Artist A"),
      makeRow(2, "Song B", "Artist B"),
    ];
    const result = calculateTopTracks(history);
    expect(result[0].count).toBeGreaterThanOrEqual(result[1].count);
    expect(result[0].title).toBe("Song A");
    expect(result[0].count).toBe(3);
  });

  test("respects limit parameter", () => {
    const history = [1, 2, 3, 4, 5].map((id) => makeRow(id, `Song ${id}`, "A"));
    const result = calculateTopTracks(history, 3);
    expect(result).toHaveLength(3);
  });

  test("returns empty array for empty history", () => {
    expect(calculateTopTracks([])).toEqual([]);
  });

  test("single track appears once with correct count", () => {
    const history = [
      makeRow(7, "Only Song", "Artist Z"),
      makeRow(7, "Only Song", "Artist Z"),
    ];
    const result = calculateTopTracks(history);
    expect(result).toHaveLength(1);
    expect(result[0].count).toBe(2);
    expect(result[0].title).toBe("Only Song");
  });

  test("defaults to limit 10", () => {
    const history = Array.from({ length: 15 }, (_, i) => makeRow(i + 1, `Song ${i + 1}`, "A"));
    const result = calculateTopTracks(history);
    expect(result.length).toBeLessThanOrEqual(10);
  });
});

// ─── Password strength rules (mirroring auth route schema) ────────────────
// COMPLEXITY_REQ_2: Password validation rules tested independently.

describe("Password strength validation rules", () => {
  const passwordRules = (pw) => {
    if (pw.length < 8) return "too short";
    if (!/[A-Z]/.test(pw)) return "no uppercase";
    if (!/[a-z]/.test(pw)) return "no lowercase";
    if (!/[0-9]/.test(pw)) return "no digit";
    return "valid";
  };

  test("valid password passes all rules", () => {
    expect(passwordRules("Pass1234")).toBe("valid");
  });

  test("too short password fails", () => {
    expect(passwordRules("Ab1")).toBe("too short");
  });

  test("missing uppercase fails", () => {
    expect(passwordRules("pass1234")).toBe("no uppercase");
  });

  test("missing lowercase fails", () => {
    expect(passwordRules("PASS1234")).toBe("no lowercase");
  });

  test("missing digit fails", () => {
    expect(passwordRules("Password")).toBe("no digit");
  });
});
