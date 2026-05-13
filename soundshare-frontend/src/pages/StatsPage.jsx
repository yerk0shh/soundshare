import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { api, FILES_URL } from "../api/client";
import { notify } from "../app/store";

export default function StatsPage() {
  const [stats, setStats] = useState({ recent: [], topTracks: [], totalPlays: 0 });
  const [loading, setLoading] = useState(true);
  const dispatch = useDispatch();

  useEffect(() => {
    api("/history/stats")
      .then((data) => setStats(data))
      .catch((error) => dispatch(notify({ text: error.message, type: "error" })))
      .finally(() => setLoading(false));
  }, []);

  // Строим правильный URL для обложки
  function coverSrc(url) {
    if (!url) return "https://placehold.co/48x48?text=🎵";
    return url.startsWith("/files/") ? `${FILES_URL}${url}` : url;
  }

  // Красиво форматируем дату прослушивания
  function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }

  if (loading) {
    return (
      <>
        <section className="pageHero">
          <h1>Listening stats</h1>
        </section>
        <p className="muted" style={{ textAlign: "center", marginTop: "2rem" }}>Loading...</p>
      </>
    );
  }

  return (
    <>
      <section className="pageHero">
        <h1>Listening stats</h1>
        <p>Your personal music statistics based on real listening history.</p>
      </section>

      {/* Общее число прослушиваний */}
      <div style={{ display: "flex", gap: "16px", marginBottom: "20px" }}>
        <section className="panel" style={{ flex: 1, textAlign: "center" }}>
          <p style={{ fontSize: "36px", fontWeight: 800, margin: "0 0 4px", color: "var(--brand)" }}>
            {stats.totalPlays}
          </p>
          <p className="muted" style={{ margin: 0 }}>Total plays</p>
        </section>
        <section className="panel" style={{ flex: 1, textAlign: "center" }}>
          <p style={{ fontSize: "36px", fontWeight: 800, margin: "0 0 4px", color: "var(--brand)" }}>
            {stats.topTracks.length}
          </p>
          <p className="muted" style={{ margin: 0 }}>Unique tracks</p>
        </section>
      </div>

      <div className="split">
        {/* Топ треков */}
        <section className="panel">
          <h2>Top Tracks</h2>
          {stats.topTracks.length === 0 ? (
            <p className="muted">No tracks yet. Start listening to see your top tracks!</p>
          ) : (
            <div style={{ display: "grid", gap: "10px" }}>
              {stats.topTracks.map((track, index) => (
                <div
                  key={track.trackId}
                  style={{ display: "flex", alignItems: "center", gap: "12px" }}
                >
                  {/* Номер позиции */}
                  <span
                    style={{
                      width: "28px",
                      height: "28px",
                      borderRadius: "50%",
                      background: index < 3 ? "var(--brand)" : "#e8f0ff",
                      color: index < 3 ? "white" : "var(--brand)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 700,
                      fontSize: "12px",
                      flexShrink: 0,
                    }}
                  >
                    {index + 1}
                  </span>
                  <img
                    src={coverSrc(track.coverUrl)}
                    alt=""
                    style={{ width: "44px", height: "44px", borderRadius: "6px", objectFit: "cover" }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontWeight: 600, fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {track.title}
                    </p>
                    <p className="muted" style={{ margin: 0 }}>{track.artist}</p>
                  </div>
                  <span
                    style={{
                      background: "#f0f4ff",
                      color: "var(--brand)",
                      padding: "3px 8px",
                      borderRadius: "999px",
                      fontSize: "12px",
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    {track.count} play{track.count !== 1 ? "s" : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Последние прослушивания */}
        <section className="panel">
          <h2>Last Played</h2>
          {stats.recent.length === 0 ? (
            <p className="muted">Nothing here yet. Go discover some tracks!</p>
          ) : (
            <div style={{ display: "grid", gap: "10px" }}>
              {stats.recent.map((item) => (
                <div key={item.id} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <img
                    src={coverSrc(item.coverUrl)}
                    alt=""
                    style={{ width: "44px", height: "44px", borderRadius: "6px", objectFit: "cover" }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontWeight: 600, fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {item.title}
                    </p>
                    <p className="muted" style={{ margin: 0 }}>{item.artist}</p>
                  </div>
                  <span className="muted" style={{ flexShrink: 0, fontSize: "12px" }}>
                    {formatDate(item.playedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
