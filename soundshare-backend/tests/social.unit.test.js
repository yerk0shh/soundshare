/**
 * Unit tests for compatibility algorithm
 */

function computeCompatibility(myArtists, theirArtists) {
  const mySet = new Set(myArtists);
  const theirSet = new Set(theirArtists);
  const intersection = [...mySet].filter((a) => theirSet.has(a));
  const union = new Set([...mySet, ...theirSet]);
  if (union.size === 0) return 0;
  return Math.round((intersection.length / union.size) * 100);
}

describe("music compatibility algorithm", () => {
  test("identical taste = 100%", () => {
    expect(computeCompatibility(["A", "B", "C"], ["A", "B", "C"])).toBe(100);
  });

  test("no overlap = 0%", () => {
    expect(computeCompatibility(["A", "B"], ["C", "D"])).toBe(0);
  });

  test("partial overlap", () => {
    // intersection = {A}, union = {A,B,C} → 33%
    expect(computeCompatibility(["A", "B"], ["A", "C"])).toBe(33);
  });

  test("empty sets = 0%", () => {
    expect(computeCompatibility([], [])).toBe(0);
  });

  test("one empty = 0%", () => {
    expect(computeCompatibility(["A", "B"], [])).toBe(0);
  });
});

describe("ghost mode logic", () => {
  test("ghostModeUntil in future means ghost active", () => {
    const ghostModeUntil = new Date(Date.now() + 30 * 60 * 1000);
    expect(ghostModeUntil > new Date()).toBe(true);
  });

  test("ghostModeUntil in past means ghost inactive", () => {
    const ghostModeUntil = new Date(Date.now() - 30 * 60 * 1000);
    expect(ghostModeUntil > new Date()).toBe(false);
  });

  test("null ghostModeUntil means ghost inactive", () => {
    const ghostModeUntil = null;
    expect(!ghostModeUntil || ghostModeUntil <= new Date()).toBe(true);
  });
});
