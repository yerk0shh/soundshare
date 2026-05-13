const { calculateTopTracks } = require("../src/utils/stats");

test("calculateTopTracks returns deterministic counts sorted by plays", () => {
  const rows = [
    { trackId: 1n, track: { title: "A", artist: "One" } },
    { trackId: 2n, track: { title: "B", artist: "Two" } },
    { trackId: 1n, track: { title: "A", artist: "One" } }
  ];

  expect(calculateTopTracks(rows)).toEqual([
    { trackId: 1n, title: "A", artist: "One", count: 2 },
    { trackId: 2n, title: "B", artist: "Two", count: 1 }
  ]);
});
