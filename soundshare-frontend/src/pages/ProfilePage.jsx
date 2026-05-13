import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { api, apiUpload, FILES_URL } from "../api/client";
import { notify, setAuth } from "../app/store";
import { usePlayer } from "../components/PlayerContext";

const AVATAR_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Crect width='160' height='160' rx='80' fill='%231a1f2e'/%3E%3Ccircle cx='80' cy='62' r='26' fill='%23667085'/%3E%3Cellipse cx='80' cy='130' rx='42' ry='30' fill='%23667085'/%3E%3C/svg%3E";

export default function ProfilePage() {
  const [profile, setProfile] = useState({ username: "", email: "", role: "", avatarUrl: "", bio: "", ghostModeUntil: null });
  const [library, setLibrary] = useState([]);
  const [avatarFile, setAvatarFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [playlists, setPlaylists] = useState([]);
  const [addToPlaylist, setAddToPlaylist] = useState(null);
  const [stats, setStats] = useState({ totalPlays: 0, topTracks: [] });
  const [recap, setRecap] = useState(null);
  const [recapLoading, setRecapLoading] = useState(false);
  const [ghostLoading, setGhostLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("library"); // "library" | "stats" | "recap" | "edit"
  const avatarRef = useRef(null);
  const dispatch = useDispatch();
  const auth = useSelector((s) => s.auth);
  const player = usePlayer();

  async function load() {
    try {
      const [me, lib, pls, st] = await Promise.all([
        api("/users/me"),
        api("/tracks/library/me"),
        api("/playlists"),
        api("/history/stats"),
      ]);
      setProfile(me);
      setLibrary(lib);
      setPlaylists(pls);
      setStats(st);
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  async function loadRecap() {
    if (recap || recapLoading) return;
    setRecapLoading(true);
    try {
      const data = await api("/users/me/recap");
      setRecap(data);
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    } finally {
      setRecapLoading(false);
    }
  }

  async function toggleGhostMode() {
    const isActive = profile.ghostModeUntil && new Date(profile.ghostModeUntil) > new Date();
    setGhostLoading(true);
    try {
      const data = await api("/users/me/ghost-mode", {
        method: "PATCH",
        body: JSON.stringify({ enable: !isActive }),
      });
      setProfile((prev) => ({ ...prev, ghostModeUntil: data.ghostModeUntil }));
      dispatch(notify({ text: isActive ? "Ghost mode disabled" : "Ghost mode on for 1 hour 👻", type: "ok" }));
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    } finally {
      setGhostLoading(false);
    }
  }

  async function updateProfile(e) {
    e.preventDefault();
    try {
      const updated = await api("/users/me", {
        method: "PUT",
        body: JSON.stringify({ username: profile.username, email: profile.email, bio: profile.bio }),
      });
      setProfile(updated);
      dispatch(setAuth({ ...auth, username: updated.username }));
      dispatch(notify({ text: "Profile updated ✓", type: "ok" }));
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  async function uploadAvatar() {
    if (!avatarFile) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("avatar", avatarFile);
      const updated = await apiUpload("/users/me/avatar", fd);
      setProfile(updated);
      setAvatarFile(null);
      if (avatarRef.current) avatarRef.current.value = "";
      dispatch(notify({ text: "Avatar updated ✓", type: "ok" }));
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    } finally {
      setUploading(false);
    }
  }

  async function removeFromLibrary(trackId) {
    try {
      await api(`/tracks/${trackId}/library`, { method: "DELETE" });
      setLibrary((prev) => prev.filter((t) => String(t.id) !== String(trackId)));
      dispatch(notify({ text: "Removed from library", type: "ok" }));
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  async function addToPlaylistFn(playlistId, trackId) {
    try {
      await api(`/playlists/${playlistId}/tracks`, {
        method: "POST",
        body: JSON.stringify({ trackId: Number(trackId) }),
      });
      setAddToPlaylist(null);
      dispatch(notify({ text: "Added to playlist ✓", type: "ok" }));
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  function fileSrc(url) {
    if (!url) return null;
    return url.startsWith("/files/") ? `${FILES_URL}${url}` : url;
  }

  useEffect(() => { load(); }, []);

  const avatarSrc = fileSrc(profile.avatarUrl) || AVATAR_FALLBACK;

  function isPlayingTrack(id) {
    return String(player?.currentTrack?.id) === String(id) && player?.isPlaying;
  }
  function isCurrentTrack(id) {
    return String(player?.currentTrack?.id) === String(id);
  }

  function handlePlay(track) {
    if (!track.audioUrl) return;
    if (isCurrentTrack(track.id)) {
      player.togglePlay();
    } else {
      const withAudio = library.filter(t => t.audioUrl);
      const idx = withAudio.findIndex(t => String(t.id) === String(track.id));
      player.playQueue(withAudio, idx >= 0 ? idx : 0);
    }
  }

  return (
    <div className="profilePageNew">
      {/* ── HERO BANNER ── */}
      <div className="profileBanner">
        <div className="profileBannerContent">
          <div className="profileAvatarWrap">
            <img src={avatarSrc} alt="avatar" className="profileAvatarBig" />
            <label className="profileAvatarOverlay" title="Change avatar">
              📷
              <input
                ref={avatarRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={(e) => {
                  setAvatarFile(e.target.files[0] || null);
                  if (e.target.files[0]) {
                    // auto-upload on file select
                    const fd = new FormData();
                    fd.append("avatar", e.target.files[0]);
                    setUploading(true);
                    apiUpload("/users/me/avatar", fd)
                      .then(updated => {
                        setProfile(updated);
                        dispatch(notify({ text: "Avatar updated ✓", type: "ok" }));
                      })
                      .catch(err => dispatch(notify({ text: err.message, type: "error" })))
                      .finally(() => setUploading(false));
                  }
                }}
              />
            </label>
            {uploading && <div className="profileAvatarSpinner">⏳</div>}
          </div>
          <div className="profileBannerInfo">
            <h1 className="profileUsername">{profile.username || "Loading..."}</h1>
            <p className="profileBio">{profile.bio || "No bio yet — add one below"}</p>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
              <span className="pill">{profile.role}</span>
              <span className="muted" style={{ fontSize: "13px" }}>
                🎵 {library.length} tracks · 🎧 {stats.totalPlays} plays
              </span>
              {profile.ghostModeUntil && new Date(profile.ghostModeUntil) > new Date() && (
                <span style={{ fontSize: "12px", background: "#1a1f2e", color: "#a0aec0", borderRadius: "12px", padding: "2px 10px" }}>
                  👻 Ghost mode active
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── TABS ── */}
      <div className="profileTabs">
        <button className={`profileTab${activeTab === "library" ? " active" : ""}`} onClick={() => setActiveTab("library")}>
          Library ({library.length})
        </button>
        <button className={`profileTab${activeTab === "stats" ? " active" : ""}`} onClick={() => setActiveTab("stats")}>
          Top Tracks
        </button>
        <button className={`profileTab${activeTab === "recap" ? " active" : ""}`} onClick={() => { setActiveTab("recap"); loadRecap(); }}>
          Weekly Recap
        </button>
        <button className={`profileTab${activeTab === "edit" ? " active" : ""}`} onClick={() => setActiveTab("edit")}>
          Edit Profile
        </button>
      </div>

      {/* ── LIBRARY TAB ── */}
      {activeTab === "library" && (
        <div className="profileTabContent">
          {library.length > 0 && (
            <div style={{ marginBottom: "12px" }}>
              <button className="playAllBtn" onClick={() => {
                const withAudio = library.filter(t => t.audioUrl);
                if (withAudio.length) player.playQueue(withAudio, 0);
              }}>
                ▶ Play Library ({library.filter(t => t.audioUrl).length})
              </button>
            </div>
          )}
          {library.length === 0 ? (
            <div className="emptyState">
              <span style={{ fontSize: "48px" }}>🎵</span>
              <p>No tracks yet. Go to Discover and add some!</p>
            </div>
          ) : (
            <div className="trackList">
              {library.map((track, index) => {
                const cover = fileSrc(track.coverUrl) || "https://placehold.co/52x52/1a1f2e/667085?text=♪";
                const current = isCurrentTrack(track.id);
                const playing = isPlayingTrack(track.id);
                const isMenuOpen = addToPlaylist === track.id;

                return (
                  <div key={track.id} className={`trackRow${current ? " playing" : ""}`}>
                    <button
                      className={`trackPlayBtn${!track.audioUrl ? " noAudio" : ""}`}
                      onClick={() => handlePlay(track)}
                      disabled={!track.audioUrl}
                    >
                      {current ? (playing ? "⏸" : "▶") : "▶"}
                    </button>
                    <img src={cover} alt="" className="trackThumb" />
                    <div className="trackMeta">
                      <span className="trackTitle">{track.title}</span>
                      <span className="trackArtist">{track.artist}</span>
                    </div>
                    {track.genre && <span className="pill">{track.genre}</span>}
                    <div className="trackActions" style={{ position: "relative" }}>
                      <button
                        className="ghost btnAdd"
                        onClick={() => setAddToPlaylist(isMenuOpen ? null : track.id)}
                      >
                        + Playlist
                      </button>
                      {isMenuOpen && (
                        <div className="playlistDropdown">
                          <p style={{ margin: "0 0 8px", fontSize: "12px", fontWeight: 600, color: "var(--muted)" }}>
                            Add to playlist:
                          </p>
                          {playlists.length === 0 ? (
                            <p style={{ margin: 0, fontSize: "13px", color: "var(--muted)" }}>No playlists yet</p>
                          ) : (
                            playlists.map((pl) => (
                              <button
                                key={pl.id}
                                onClick={() => addToPlaylistFn(pl.id, track.id)}
                                style={{
                                  display: "block", width: "100%", textAlign: "left",
                                  background: "transparent", color: "var(--ink)", border: 0,
                                  padding: "6px 4px", cursor: "pointer", fontSize: "13px",
                                  borderBottom: "1px solid var(--line)",
                                }}
                              >
                                {pl.name}
                              </button>
                            ))
                          )}
                          <button
                            className="ghost"
                            style={{ marginTop: "8px", width: "100%", fontSize: "12px", padding: "5px" }}
                            onClick={() => setAddToPlaylist(null)}
                          >
                            Close
                          </button>
                        </div>
                      )}
                      <button
                        className="btnRemove"
                        onClick={() => removeFromLibrary(track.id)}
                        title="Remove from library"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── STATS TAB ── */}
      {activeTab === "stats" && (
        <div className="profileTabContent">
          <div className="profileStatsGrid">
            <div className="profileStatCard">
              <span className="profileStatNum">{stats.totalPlays}</span>
              <span className="profileStatLabel">Total plays</span>
            </div>
            <div className="profileStatCard">
              <span className="profileStatNum">{stats.topTracks.length}</span>
              <span className="profileStatLabel">Unique tracks</span>
            </div>
            <div className="profileStatCard">
              <span className="profileStatNum">{library.length}</span>
              <span className="profileStatLabel">In library</span>
            </div>
          </div>

          {stats.topTracks.length === 0 ? (
            <div className="emptyState">
              <span style={{ fontSize: "48px" }}>📊</span>
              <p>No listening history yet. Start playing some tracks!</p>
            </div>
          ) : (
            <div className="panel" style={{ marginTop: "16px" }}>
              <h2 style={{ fontSize: "16px", marginBottom: "16px" }}>Most played</h2>
              <div style={{ display: "grid", gap: "12px" }}>
                {stats.topTracks.map((track, index) => (
                  <div key={track.trackId} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <span style={{
                      width: "28px", height: "28px", borderRadius: "50%",
                      background: index < 3 ? "var(--brand)" : "#1a2540",
                      color: index < 3 ? "white" : "var(--muted)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontWeight: 700, fontSize: "12px", flexShrink: 0,
                    }}>
                      {index + 1}
                    </span>
                    <img
                      src={fileSrc(track.coverUrl) || "https://placehold.co/44x44?text=♪"}
                      alt=""
                      style={{ width: "44px", height: "44px", borderRadius: "6px", objectFit: "cover" }}
                    />
                    <div style={{ flex: 1 }}>
                      <p style={{ margin: 0, fontWeight: 600, fontSize: "14px" }}>{track.title}</p>
                      <p className="muted" style={{ margin: 0, fontSize: "13px" }}>{track.artist}</p>
                    </div>
                    <span style={{
                      background: "rgba(31,111,235,.15)", color: "var(--brand)",
                      padding: "3px 8px", borderRadius: "999px", fontSize: "12px", fontWeight: 600,
                    }}>
                      {track.count} play{track.count !== 1 ? "s" : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── RECAP TAB ── */}
      {activeTab === "recap" && (
        <div className="profileTabContent">
          {recapLoading ? (
            <p className="muted" style={{ textAlign: "center", padding: "40px 0" }}>Loading your weekly recap...</p>
          ) : recap ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "18px" }}>
              <div className="panel">
                <h2 style={{ marginBottom: "16px", fontSize: "16px" }}>🎵 This week's top tracks</h2>
                <div style={{ marginBottom: "16px", fontSize: "28px", fontWeight: 800, color: "var(--brand)" }}>
                  {recap.totalPlays} plays
                </div>
                {recap.topTracks?.length === 0 && <p className="muted">No plays recorded this week yet.</p>}
                {recap.topTracks?.map((track, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                    <span style={{ fontWeight: 800, color: "var(--muted)", minWidth: "20px", fontSize: "13px" }}>#{i + 1}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: "14px" }}>{track.title}</div>
                      <div style={{ color: "var(--muted)", fontSize: "12px" }}>{track.artist}</div>
                    </div>
                    <span style={{ fontSize: "12px", color: "var(--muted)" }}>{track.count}×</span>
                  </div>
                ))}
              </div>
              <div className="panel">
                <h2 style={{ marginBottom: "16px", fontSize: "16px" }}>🎤 Top artists</h2>
                {recap.topArtists?.length === 0 && <p className="muted">No data yet.</p>}
                {recap.topArtists?.map((artist, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                    <span style={{ fontWeight: 800, color: "var(--muted)", minWidth: "20px", fontSize: "13px" }}>#{i + 1}</span>
                    <div style={{ flex: 1, fontWeight: 600, fontSize: "14px" }}>{artist.artist}</div>
                    <span style={{ fontSize: "12px", color: "var(--muted)" }}>{artist.count} plays</span>
                  </div>
                ))}
                <p style={{ marginTop: "16px", fontSize: "12px", color: "var(--muted)" }}>
                  Week of {recap.weekStart ? new Date(recap.weekStart).toLocaleDateString() : "—"}
                </p>
              </div>
            </div>
          ) : (
            <div className="panel" style={{ textAlign: "center", padding: "40px" }}>
              <p style={{ fontSize: "40px", marginBottom: "12px" }}>📊</p>
              <p style={{ fontWeight: 600, marginBottom: "6px" }}>No recap available yet</p>
              <p className="muted">Play some tracks and check back! Recaps are generated every Sunday.</p>
              <button className="ghost" style={{ marginTop: "16px" }} onClick={loadRecap}>Try loading</button>
            </div>
          )}
        </div>
      )}

      {/* ── EDIT TAB ── */}
      {activeTab === "edit" && (
        <div className="profileTabContent">
          {/* Ghost mode toggle */}
          <div className="panel" style={{ maxWidth: "480px", marginBottom: "18px" }}>
            <h2 style={{ margin: "0 0 8px", fontSize: "16px" }}>👻 Ghost mode</h2>
            <p style={{ color: "var(--muted)", fontSize: "13px", marginBottom: "14px" }}>
              When active, your listening history won't appear on friends' feeds for 1 hour.
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              <button
                onClick={toggleGhostMode}
                disabled={ghostLoading}
                style={{
                  padding: "8px 18px", borderRadius: "8px", border: "none",
                  cursor: ghostLoading ? "not-allowed" : "pointer",
                  background: profile.ghostModeUntil && new Date(profile.ghostModeUntil) > new Date()
                    ? "#1a1f2e" : "var(--brand)",
                  color: "white", fontWeight: 600, fontSize: "14px", opacity: ghostLoading ? 0.7 : 1,
                }}>
                {ghostLoading ? "..." : profile.ghostModeUntil && new Date(profile.ghostModeUntil) > new Date()
                  ? "👻 Disable ghost mode"
                  : "Enable ghost mode 👻"}
              </button>
              {profile.ghostModeUntil && new Date(profile.ghostModeUntil) > new Date() && (
                <span style={{ fontSize: "13px", color: "var(--muted)" }}>
                  Active until {new Date(profile.ghostModeUntil).toLocaleTimeString()}
                </span>
              )}
            </div>
          </div>
          <div className="panel" style={{ maxWidth: "480px" }}>
            <h2 style={{ margin: "0 0 20px", fontSize: "16px" }}>Edit profile</h2>
            <form className="stackForm" onSubmit={updateProfile}>
              <label style={{ fontSize: "13px", fontWeight: 600, marginBottom: "4px", display: "block" }}>Username</label>
              <input
                value={profile.username}
                onChange={(e) => setProfile({ ...profile, username: e.target.value })}
                placeholder="Username"
                required
              />
              <label style={{ fontSize: "13px", fontWeight: 600, marginBottom: "4px", display: "block" }}>Email</label>
              <input
                type="email"
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                placeholder="Email"
                required
              />
              <label style={{ fontSize: "13px", fontWeight: 600, marginBottom: "4px", display: "block" }}>Bio</label>
              <textarea
                value={profile.bio || ""}
                onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                placeholder="Tell people about your music taste..."
                rows={4}
              />
              <button>Save changes</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
