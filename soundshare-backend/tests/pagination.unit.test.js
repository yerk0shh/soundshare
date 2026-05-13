/**
 * Unit tests for cursor-based pagination logic
 */

function paginateMockData(data, cursor, limit) {
  const cursorIndex = cursor ? data.findIndex((item) => item.id === cursor) : -1;
  const startIndex = cursorIndex === -1 ? 0 : cursorIndex + 1;
  const page = data.slice(startIndex, startIndex + limit);
  const nextCursor = page.length === limit ? page[page.length - 1].id : null;
  return { items: page, nextCursor };
}

describe("cursor-based pagination", () => {
  const data = Array.from({ length: 50 }, (_, i) => ({ id: 50 - i, value: `item-${50 - i}` }));

  test("first page returns correct items and nextCursor", () => {
    const result = paginateMockData(data, null, 10);
    expect(result.items).toHaveLength(10);
    expect(result.items[0].id).toBe(50);
    expect(result.nextCursor).toBe(41);
  });

  test("second page starts after cursor", () => {
    const result = paginateMockData(data, 41, 10);
    expect(result.items[0].id).toBe(40);
    expect(result.items).toHaveLength(10);
  });

  test("last page returns null nextCursor", () => {
    // cursor=2 means fetch items with id < 2 → only [1] → 1 item < limit → nextCursor null
    const result = paginateMockData(data, 2, 10);
    expect(result.items.length).toBeLessThan(10);
    expect(result.nextCursor).toBeNull();
  });

  test("empty dataset returns empty items and null cursor", () => {
    const result = paginateMockData([], null, 10);
    expect(result.items).toHaveLength(0);
    expect(result.nextCursor).toBeNull();
  });
});
