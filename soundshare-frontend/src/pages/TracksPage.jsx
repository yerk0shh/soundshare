import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { api, FILES_URL } from "../api/client";
import { notify } from "../app/store";
import { usePlayer } from "../components/PlayerContext";

const GENRES = ["All", "Pop", "Rock", "Hip-hop", "Jazz", "Electronic", "Classical", "R&B", "Indie", "Metal"];

export default function TracksPage() {
  const [tracks, setTracks] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("All");
  const [libraryIds, setLibraryIds] = useState(new Set());
  const dispatch = useDispatch();
  const player = usePlayer();

  async function load(next = 0, search = query) {
    try {
      const q = search ? `&q=${encodeURIComponent(search)}` : "";
      const data = await api(`/tracks?cursor=${next}&limit=30${q}`);
      setTracks((prev) => (next ? [...prev, ...data.items] : data.items));
      setCursor(data.nextCursor);
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  async function loadLibraryIds() {
    try {
      const lib = await api("/tracks/library/me");
      setLibraryIds(new Set(lib.map((t) => String(t.id))));
    } catch { }
  }

  async function addToLibrary(trackId) {
    try {
      await api(`/tracks/${trackId}/library`, { method: "POST" });
      setLibraryIds((prev) => new Set([...prev, String(trackId)]));
      dispatch(notify({ text: "Added to library ✓", type: "ok" }));
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  async function share(track) {
    try {
      await api("/posts", {
        method: "POST",
        body: JSON.stringify({
          content: `🎵 Listening to "${track.title}" by ${track.artist}`,
          trackId: track.id,
        }),
      });
      dispatch(notify({ text: "Shared to feed!", type: "ok" }));
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  function fileSrc(url) {
    if (!url) return null;
    return url.startsWith("/files/") ? `${FILES_URL}${url}` : url;
  }

  function onSearch(e) {
    e.preventDefault();
    load(0, query);
  }

  useEffect(() => {
    load();
    loadLibraryIds();
  }, []);

  const visible = genre === "All"
    ? tracks
    : tracks.filter((t) => t.genre?.toLowerCase() === genre.toLowerCase());

  const isCurrentTrack = (id) => String(player?.currentTrack?.id) === String(id);
  const isPlayingTrack = (id) => isCurrentTrack(id) && player?.isPlaying;

  function handlePlayTrack(track) {
    if (!track.audioUrl) {
      dispatch(notify({ text: "No audio file for this track", type: "error" }));
      return;
    }
    if (isCurrentTrack(track.id)) {
      player.togglePlay();
    } else {
      const withAudio = visible.filter(t => t.audioUrl);
      const startIdx = withAudio.findIndex(t => String(t.id) === String(track.id));
      if (startIdx === -1) {
        player.playSingle(track);
      } else {
        player.playQueue(withAudio, startIdx);
      }
    }
  }

  function playAll() {
    const withAudio = visible.filter(t => t.audioUrl);
    if (!withAudio.length) {
      dispatch(notify({ text: "No tracks with audio to play", type: "error" }));
      return;
    }
    player.playQueue(withAudio, 0);
    dispatch(notify({ text: `Playing ${withAudio.length} tracks`, type: "ok" }));
  }

  return (
    <>
      <section className="pageHero musicHero">
        <h1>Discover tracks</h1>
        <p>Search the catalog, listen, and save to your library.</p>
        <form className="searchBar" onSubmit={onSearch}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title or artist..."
          />
          <button type="submit">Search</button>
        </form>
      </section>

      <div className="genreBarRow">
        <div className="genreBar">
          {GENRES.map((g) => (
            <button
              key={g}
              className={`genreBtn${genre === g ? " active" : ""}`}
              onClick={() => setGenre(g)}
            >
              {g}
            </button>
          ))}
        </div>
        {visible.length > 0 && (
          <button className="playAllBtn" onClick={playAll}>
            ▶ Play All ({visible.filter(t => t.audioUrl).length})
          </button>
        )}
      </div>

      <div className="trackList">
        {visible.length === 0 && (
          <p className="muted" style={{ textAlign: "center", padding: "48px 0" }}>
            No tracks found. Try a different search or genre.
          </p>
        )}

        {visible.map((track, index) => {
          const inLibrary = libraryIds.has(String(track.id));
          const cover = fileSrc(track.coverUrl) || `https://placehold.co/52x52/1a1f2e/667085?text=${index + 1}`;
          const playing = isPlayingTrack(track.id);
          const current = isCurrentTrack(track.id);

          return (
            <div key={track.id} className={`trackRow${current ? " playing" : ""}`}>
              <button
                className={`trackPlayBtn${!track.audioUrl ? " noAudio" : ""}`}
                onClick={() => handlePlayTrack(track)}
                disabled={!track.audioUrl}
              >
                {current ? (playing ? "⏸" : "▶") : "▶"}
              </button>

              <img src={cover} alt="" className="trackThumb" />

              <div className="trackMeta">
                <span className="trackTitle">{track.title}</span>
                <span className="trackArtist">
                  {track.artist}{track.album ? ` — ${track.album}` : ""}
                </span>
              </div>

              {track.genre && <span className="pill">{track.genre}</span>}

              <div className="trackActions">
                <button
                  className={inLibrary ? "btnSaved" : "btnAdd"}
                  onClick={() => !inLibrary && addToLibrary(track.id)}
                  disabled={inLibrary}
                >
                  {inLibrary ? "✓ Saved" : "+ Library"}
                </button>
                <button className="ghost btnShare" onClick={() => share(track)}>
                  Share
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {cursor && (
        <div style={{ textAlign: "center", marginTop: "16px" }}>
          <button className="ghost" onClick={() => load(cursor)}>Load more</button>
        </div>
      )}
    </>
  );
}
