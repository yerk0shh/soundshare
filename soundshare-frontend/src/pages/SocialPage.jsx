import { useEffect, useState, useCallback } from "react";
import { useDispatch } from "react-redux";
import { api, FILES_URL } from "../api/client";
import { notify } from "../app/store";
import { usePlayer } from "../components/PlayerContext";

const AVATAR_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='72' height='72' viewBox='0 0 72 72'%3E%3Crect width='72' height='72' rx='36' fill='%231a1f2e'/%3E%3Ccircle cx='36' cy='28' r='12' fill='%23667085'/%3E%3Cellipse cx='36' cy='60' rx='20' ry='14' fill='%23667085'/%3E%3C/svg%3E";

const EMOJIS = ["🔥", "❤️", "😍", "🎵", "💯", "👏", "🤯", "✨"];

function getAvatarSrc(url) {
  if (!url) return AVATAR_FALLBACK;
  return url.startsWith("/files/") ? `${FILES_URL}${url}` : url;
}
function fileSrc(url) {
  if (!url) return null;
  return url.startsWith("/files/") ? `${FILES_URL}${url}` : url;
}
function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return m + "m ago";
  const h = Math.floor(m / 60);
  if (h < 24) return h + "h ago";
  return Math.floor(h / 24) + "d ago";
}
function isRecent(dateStr) {
  return Date.now() - new Date(dateStr).getTime() < 15 * 60 * 1000;
}

export default function SocialPage() {
  const [suggestions, setSuggestions] = useState([]);
  const [following, setFollowing] = useState([]);
  const [activity, setActivity] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [compatMap, setCompatMap] = useState({});
  const [compatLoading, setCompatLoading] = useState({});
  const [emojiPicker, setEmojiPicker] = useState(null); // trackId
  const [blocked, setBlocked] = useState([]);
  const [activeTab, setActiveTab] = useState("activity"); // "activity" | "following" | "blocked"
  const dispatch = useDispatch();
  const player = usePlayer();

  const load = useCallback(async () => {
    try {
      const [s, f, a, b] = await Promise.all([
        api("/social/suggestions"),
        api("/social/following"),
        api("/social/activity?limit=20"),
        api("/social/blocks"),
      ]);
      setSuggestions(s);
      setFollowing(f);
      setActivity(a.items || []);
      setNextCursor(a.nextCursor || null);
      setBlocked(b || []);
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    } finally {
      setLoading(false);
    }
  }, [dispatch]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const interval = setInterval(() => load(), 30000);
    return () => clearInterval(interval);
  }, [load]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const a = await api(`/social/activity?limit=20&cursor=${nextCursor}`);
      setActivity((prev) => [...prev, ...(a.items || [])]);
      setNextCursor(a.nextCursor || null);
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    } finally {
      setLoadingMore(false);
    }
  }

  async function follow(userId) {
    try {
      await api(`/social/follow/${userId}`, { method: "POST" });
      dispatch(notify({ text: "Followed!", type: "ok" }));
      load();
    } catch (error) { dispatch(notify({ text: error.message, type: "error" })); }
  }
  async function unfollow(userId) {
    try {
      await api(`/social/follow/${userId}`, { method: "DELETE" });
      dispatch(notify({ text: "Unfollowed", type: "ok" }));
      load();
    } catch (error) { dispatch(notify({ text: error.message, type: "error" })); }
  }

  async function reactToTrack(trackId, emoji) {
    try {
      await api(`/social/activity/${trackId}/react`, {
        method: "POST",
        body: JSON.stringify({ emoji }),
      });
      setActivity((prev) =>
        prev.map((item) =>
          String(item.trackId) === String(trackId) ? { ...item, myReaction: emoji } : item
        )
      );
      setEmojiPicker(null);
      dispatch(notify({ text: `Reacted with ${emoji}`, type: "ok" }));
    } catch (error) { dispatch(notify({ text: error.message, type: "error" })); }
  }

  async function removeReaction(trackId) {
    try {
      await api(`/social/activity/${trackId}/react`, { method: "DELETE" });
      setActivity((prev) =>
        prev.map((item) =>
          String(item.trackId) === String(trackId) ? { ...item, myReaction: null } : item
        )
      );
    } catch (error) { dispatch(notify({ text: error.message, type: "error" })); }
  }

  async function loadCompat(userId) {
    if (compatMap[userId] !== undefined || compatLoading[userId]) return;
    setCompatLoading((prev) => ({ ...prev, [userId]: true }));
    try {
      const data = await api(`/social/compatibility/${userId}`);
      setCompatMap((prev) => ({ ...prev, [userId]: data.compatibility }));
    } catch { setCompatMap((prev) => ({ ...prev, [userId]: "?" })); }
    finally { setCompatLoading((prev) => ({ ...prev, [userId]: false })); }
  }

  async function blockUser(userId) {
    try {
      await api(`/social/block/${userId}`, { method: "POST" });
      dispatch(notify({ text: "User blocked", type: "ok" }));
      load();
    } catch (error) { dispatch(notify({ text: error.message, type: "error" })); }
  }
  async function unblockUser(userId) {
    try {
      await api(`/social/block/${userId}`, { method: "DELETE" });
      dispatch(notify({ text: "User unblocked", type: "ok" }));
      load();
    } catch (error) { dispatch(notify({ text: error.message, type: "error" })); }
  }

  if (loading) {
    return (
      <>
        <section className="pageHero"><h1>Friends</h1></section>
        <p className="muted" style={{ textAlign: "center", marginTop: "2rem" }}>Loading...</p>
      </>
    );
  }

  return (
    <>
      <section className="pageHero">
        <h1>Friends</h1>
        <p>Follow people and see what they're listening to right now.</p>
      </section>

      {/* Suggestions */}
      {suggestions.length > 0 && (
        <section className="panel" style={{ marginBottom: "18px" }}>
          <h2 style={{ marginBottom: "12px" }}>Suggested people</h2>
          <div style={{ display: "flex", gap: "12px", overflowX: "auto", paddingBottom: "4px" }}>
            {suggestions.map((user) => (
              <div key={user.id} className="suggestionCard">
                <img src={getAvatarSrc(user.avatarUrl)} alt="" className="suggestionAvatar" />
                <b style={{ fontSize: "13px" }}>{user.username}</b>
                <p style={{ fontSize: "12px", color: "var(--muted)", margin: "2px 0 8px", textAlign: "center" }}>
                  {user.bio || "No bio yet"}
                </p>
                <button onClick={() => follow(user.id)} style={{ fontSize: "12px", padding: "4px 12px" }}>
                  Follow
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tab switcher */}
      <div style={{ display: "flex", gap: "4px", marginBottom: "18px" }}>
        {["activity", "following", "blocked"].map((tab) => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            style={{
              padding: "6px 16px", borderRadius: "20px", border: "1px solid var(--line)",
              background: activeTab === tab ? "var(--brand)" : "var(--panel)",
              color: activeTab === tab ? "white" : "var(--ink)",
              fontSize: "13px", cursor: "pointer", fontWeight: activeTab === tab ? 600 : 400,
            }}>
            {tab === "activity" && `Activity${activity.length ? ` (${activity.length})` : ""}`}
            {tab === "following" && `Following (${following.length})`}
            {tab === "blocked" && `Blocked (${blocked.length})`}
          </button>
        ))}
        <button className="ghost" style={{ marginLeft: "auto", fontSize: "12px", padding: "4px 10px" }} onClick={load}>
          ↻ Refresh
        </button>
      </div>

      {/* Activity feed */}
      {activeTab === "activity" && (
        <section className="panel">
          {activity.length === 0 ? (
            <p className="muted" style={{ padding: "16px 0" }}>
              Nothing here yet. Follow some people and their listening history will appear here!
            </p>
          ) : (
            <>
              {activity.map((item, index) => {
                const nowPlaying = isRecent(item.playedAt);
                const cover = fileSrc(item.coverUrl);
                const trackId = String(item.trackId);
                return (
                  <div className={`activity${nowPlaying ? " activityNow" : ""}`}
                    key={trackId + "-" + index}>
                    <img src={getAvatarSrc(item.avatarUrl)} alt="" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: 0 }}>
                        {nowPlaying && <span className="nowPlayingDot" title="Listening now" />}
                        <b>{item.username}</b>
                        {nowPlaying ? " is listening to " : " listened to "}
                        <b>{item.title}</b>
                        {item.artist ? " by " + item.artist : ""}
                      </p>
                      <span className="muted" style={{ fontSize: "12px" }}>
                        {nowPlaying ? "🎵 Now playing" : timeAgo(item.playedAt)}
                      </span>
                    </div>
                    {cover && (
                      <img src={cover} alt="" style={{ width: "40px", height: "40px", borderRadius: "6px", objectFit: "cover", flexShrink: 0 }} />
                    )}
                    {/* Emoji reaction */}
                    <div style={{ position: "relative", flexShrink: 0 }}>
                      {item.myReaction ? (
                        <button
                          onClick={() => removeReaction(item.trackId)}
                          style={{ fontSize: "20px", background: "#eef4ff", border: "1px solid var(--brand)", borderRadius: "8px", padding: "2px 6px", cursor: "pointer" }}
                          title="Remove reaction"
                        >
                          {item.myReaction}
                        </button>
                      ) : (
                        <button
                          onClick={() => setEmojiPicker(emojiPicker === trackId ? null : trackId)}
                          style={{ fontSize: "18px", background: "var(--soft)", border: "1px solid var(--line)", borderRadius: "8px", padding: "2px 6px", cursor: "pointer", color: "var(--muted)" }}
                          title="React"
                        >
                          +😊
                        </button>
                      )}
                      {emojiPicker === trackId && (
                        <div style={{
                          position: "absolute", right: 0, top: "36px", zIndex: 10,
                          background: "var(--panel)", border: "1px solid var(--line)",
                          borderRadius: "12px", padding: "8px", display: "flex", gap: "4px",
                          flexWrap: "wrap", width: "160px", boxShadow: "0 4px 16px rgba(0,0,0,0.1)"
                        }}>
                          {EMOJIS.map((emoji) => (
                            <button key={emoji} onClick={() => reactToTrack(item.trackId, emoji)}
                              style={{ fontSize: "20px", background: "none", border: "none", cursor: "pointer", padding: "2px", borderRadius: "4px" }}
                              title={emoji}>
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {item.audioUrl && (
                      <button className="trackPlayBtn"
                        style={{ width: "34px", height: "34px", fontSize: "13px", flexShrink: 0 }}
                        onClick={() => player.playSingle(item)} title="Play">▶</button>
                    )}
                  </div>
                );
              })}
              {nextCursor && (
                <div style={{ textAlign: "center", marginTop: "16px" }}>
                  <button className="ghost" onClick={loadMore} disabled={loadingMore}>
                    {loadingMore ? "Loading..." : "Load more"}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Following tab */}
      {activeTab === "following" && (
        <section className="panel">
          <h2 style={{ marginBottom: "12px" }}>People you follow</h2>
          {following.length === 0 ? (
            <p className="muted">You're not following anyone yet.</p>
          ) : (
            following.map((user) => (
              <div className="person" key={user.id} onMouseEnter={() => loadCompat(user.id)}>
                <img src={getAvatarSrc(user.avatarUrl)} alt="" />
                <div style={{ flex: 1 }}>
                  <b>{user.username}</b>
                  <p style={{ color: "var(--muted)", fontSize: "13px", margin: "2px 0 0" }}>
                    {user.bio || "No bio"}
                  </p>
                  {compatMap[user.id] !== undefined && (
                    <span style={{ fontSize: "12px", color: "var(--brand)", fontWeight: 600 }}>
                      🎵 {compatMap[user.id]}% taste match
                    </span>
                  )}
                  {compatLoading[user.id] && (
                    <span style={{ fontSize: "12px", color: "var(--muted)" }}>Checking compatibility...</span>
                  )}
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  {!compatMap[user.id] && (
                    <button className="ghost" style={{ fontSize: "12px", padding: "4px 10px" }}
                      onClick={() => loadCompat(user.id)} disabled={compatLoading[user.id]}>
                      🎵 Match
                    </button>
                  )}
                  <button className="ghost" style={{ fontSize: "12px", padding: "4px 10px" }}
                    onClick={() => unfollow(user.id)}>Unfollow</button>
                  <button onClick={() => blockUser(user.id)}
                    style={{ fontSize: "12px", padding: "4px 10px", background: "#fff0f0", color: "var(--danger)", border: "1px solid #fecaca", borderRadius: "6px", cursor: "pointer" }}>
                    Block
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* Blocked tab */}
      {activeTab === "blocked" && (
        <section className="panel">
          <h2 style={{ marginBottom: "12px" }}>Blocked users</h2>
          {blocked.length === 0 ? (
            <p className="muted">You haven't blocked anyone.</p>
          ) : (
            blocked.map((user) => (
              <div className="person" key={user.id}>
                <img src={getAvatarSrc(user.avatarUrl)} alt="" />
                <div style={{ flex: 1 }}>
                  <b>{user.username}</b>
                </div>
                <button className="ghost" style={{ fontSize: "12px", padding: "4px 12px" }}
                  onClick={() => unblockUser(user.id)}>Unblock</button>
              </div>
            ))
          )}
        </section>
      )}
    </>
  );
}
