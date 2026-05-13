function calculateTopTracks(historyRows, limit = 10) {
  const counts = new Map();
  for (const row of historyRows) {
    const key = row.trackId.toString();
    const existing = counts.get(key) || { trackId: row.trackId, title: row.track.title, artist: row.track.artist, count: 0 };
    existing.count += 1;
    counts.set(key, existing);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

module.exports = { calculateTopTracks };
