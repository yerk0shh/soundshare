import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { api, apiUpload, FILES_URL } from "../api/client";
import { notify } from "../app/store";
import ConfirmModal from "../components/ConfirmModal";
import { usePlayer } from "../components/PlayerContext";

function fileSrc(url) {
  if (!url) return null;
  return url.startsWith("/files/") ? `${FILES_URL}${url}` : url;
}

export default function PlaylistsPage() {
  const [playlists, setPlaylists]     = useState([]);
  const [allTracks, setAllTracks]     = useState([]);   
  const [form, setForm]               = useState({ name: "" });
  const [coverFile, setCoverFile]     = useState(null);
  const coverRef                      = useRef(null);
  const [openId, setOpenId]           = useState(null);
  const [editing, setEditing]         = useState(null);
  const [editCover, setEditCover]     = useState(null);
  const editCoverRef                  = useRef(null);
  const [deleteId, setDeleteId]       = useState(null);
  const [selected, setSelected]       = useState({});
  const dispatch = useDispatch();
  const player   = usePlayer();

  async function load() {
    try {
      const [pls, td] = await Promise.all([
        api("/playlists"),
        api("/tracks?limit=200"),   
      ]);
      setPlaylists(pls);
      setAllTracks(td.items);
    } catch (err) { dispatch(notify({ text: err.message, type: "error" })); }
  }

  async function create(e) {
    e.preventDefault();
    try {
      if (coverFile) {
        const fd = new FormData();
        fd.append("name", form.name);
        fd.append("cover", coverFile);
        await apiUpload("/playlists/with-cover", fd);
      } else {
        await api("/playlists", { method: "POST", body: JSON.stringify({ name: form.name }) });
      }
      setForm({ name: "" }); setCoverFile(null);
      if (coverRef.current) coverRef.current.value = "";
      dispatch(notify({ text: "Playlist created ✓", type: "ok" }));
      load();
    } catch (err) { dispatch(notify({ text: err.message, type: "error" })); }
  }

  async function update(e) {
    e.preventDefault();
    try {
      if (editCover) {
        const fd = new FormData();
        fd.append("name", editing.name);
        fd.append("cover", editCover);
        await apiUpload(`/playlists/${editing.id}/cover`, fd);
      } else {
        await api(`/playlists/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify({ name: editing.name, coverUrl: editing.coverUrl }),
        });
      }
      setEditing(null); setEditCover(null);
      if (editCoverRef.current) editCoverRef.current.value = "";
      dispatch(notify({ text: "Playlist updated ✓", type: "ok" }));
      load();
    } catch (err) { dispatch(notify({ text: err.message, type: "error" })); }
  }

  async function remove() {
    try {
      await api(`/playlists/${deleteId}`, { method: "DELETE" });
      setDeleteId(null);
      if (openId === deleteId) setOpenId(null);
      dispatch(notify({ text: "Playlist deleted", type: "ok" }));
      load();
    } catch (err) { dispatch(notify({ text: err.message, type: "error" })); }
  }

  async function addTrack(playlistId) {
    const trackId = selected[playlistId];
    if (!trackId) { dispatch(notify({ text: "Select a track first", type: "error" })); return; }
    try {
      await api(`/playlists/${playlistId}/tracks`, { method: "POST", body: JSON.stringify({ trackId: Number(trackId) }) });
      dispatch(notify({ text: "Track added ✓", type: "ok" }));
      load();
    } catch (err) { dispatch(notify({ text: err.message, type: "error" })); }
  }

  async function removeTrack(playlistId, trackId) {
    try {
      await api(`/playlists/${playlistId}/tracks/${trackId}`, { method: "DELETE" });
      dispatch(notify({ text: "Track removed", type: "ok" }));
      load();
    } catch (err) { dispatch(notify({ text: err.message, type: "error" })); }
  }

  
  function getPlaylistTracks(pl) {
    return (pl.trackIds || []).map((id) => allTracks.find((t) => String(t.id) === String(id))).filter(Boolean);
  }

  function availableTracks(pl) {
    return allTracks.filter((t) => !(pl.trackIds || []).some((id) => String(id) === String(t.id)));
  }

  function playPlaylist(pl, shuffle = false) {
    const tracks = getPlaylistTracks(pl).filter((t) => t.audioUrl);
    if (!tracks.length) { dispatch(notify({ text: "No playable tracks in this playlist", type: "error" })); return; }
    if (shuffle && !player.shuffleOn) player.toggleShuffle();
    if (!shuffle && player.shuffleOn) player.toggleShuffle();
    player.playQueue(tracks, 0);
    dispatch(notify({ text: `${shuffle ? "Shuffling" : "Playing"} ${tracks.length} tracks`, type: "ok" }));
  }

  useEffect(() => { load(); }, []);

  return (
    <>
      <section className="pageHero">
        <h1>Playlists</h1>
        <p>Create collections and add any track from the full catalog.</p>
      </section>

      {/* Create form */}
      <section className="panel" style={{ marginBottom: "20px" }}>
        <h2 style={{ margin: "0 0 12px", fontSize: "16px" }}>New playlist</h2>
        <form onSubmit={create} style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end" }}>
          <input value={form.name} onChange={(e) => setForm({ name: e.target.value })} placeholder="Playlist name *" required style={{ flex: 1, minWidth: "180px" }} />
          <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "var(--text-secondary)" }}>
            Cover image (optional)
            <input type="file" accept="image/*" ref={coverRef} onChange={(e) => setCoverFile(e.target.files[0] || null)} style={{ fontSize: "12px" }} />
          </label>
          <button type="submit">Create</button>
        </form>
      </section>

      {playlists.length === 0 && (
        <p className="muted" style={{ textAlign: "center", padding: "40px 0" }}>No playlists yet. Create your first one above!</p>
      )}

      <div className="playlists">
        {playlists.map((pl) => {
          const isOpen    = openId === pl.id;
          const isEditing = editing?.id === pl.id;
          const pTracks   = getPlaylistTracks(pl);
          const available = availableTracks(pl);
          const cover     = fileSrc(pl.coverUrl) || "https://placehold.co/56x56/1a1f2e/667085?text=♫";

          return (
            <div key={pl.id} className="playlistItem">
              <div className="playlistHeader" onClick={() => !isEditing && setOpenId((p) => (p === pl.id ? null : pl.id))}>
                <img src={cover} alt="" className="playlistThumb" />

                {isEditing ? (
                  <form onSubmit={update} onClick={(e) => e.stopPropagation()} style={{ display: "flex", gap: "8px", flex: 1, flexWrap: "wrap", alignItems: "center" }}>
                    <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Name" required style={{ flex: 1, minWidth: "120px" }} />
                    <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "11px", color: "var(--text-secondary)" }}>
                      New cover
                      <input type="file" accept="image/*" ref={editCoverRef} onChange={(e) => setEditCover(e.target.files[0] || null)} style={{ fontSize: "11px" }} />
                    </label>
                    <button type="submit" style={{ padding: "8px 14px", fontSize: "13px" }}>Save</button>
                    <button type="button" className="ghost" style={{ padding: "8px 14px", fontSize: "13px" }} onClick={(e) => { e.stopPropagation(); setEditing(null); setEditCover(null); }}>Cancel</button>
                  </form>
                ) : (
                  <>
                    <div className="playlistHeaderInfo">
                      <span className="playlistName">{pl.name}</span>
                      <span className="playlistCount">{(pl.trackIds || []).length} track{(pl.trackIds || []).length !== 1 ? "s" : ""}</span>
                    </div>
                    <div className="playlistHeaderBtns" onClick={(e) => e.stopPropagation()}>
                      <button className="plBtn plBtnPlay" title="Play" onClick={() => playPlaylist(pl)}>▶</button>
                      <button className="plBtn" title="Shuffle" onClick={() => playPlaylist(pl, true)}>🔀</button>
                      <button className="plBtn" title="Edit" onClick={() => { setEditing(pl); setOpenId(pl.id); }}>✏️</button>
                      <button className="plBtn plBtnDanger" title="Delete" onClick={() => setDeleteId(pl.id)}>🗑️</button>
                    </div>
                    <span className={`plArrow${isOpen ? " open" : ""}`}>▼</span>
                  </>
                )}
              </div>

              {isOpen && !isEditing && (
                <div className="playlistBody">
                  <div className="playlistAddRow">
                    <select value={selected[pl.id] || ""} onChange={(e) => setSelected({ ...selected, [pl.id]: e.target.value })}>
                      <option value="">— Add a track from catalog —</option>
                      {available.map((t) => <option key={t.id} value={t.id}>{t.title} — {t.artist}</option>)}
                    </select>
                    <button onClick={() => addTrack(pl.id)} style={{ padding: "9px 16px", fontSize: "13px" }}>+ Add</button>
                  </div>

                  {pTracks.length === 0 ? (
                    <p className="muted" style={{ padding: "16px 0", textAlign: "center", fontSize: "13px" }}>No tracks yet. Add from the catalog above.</p>
                  ) : (
                    <div className="playlistTrackList">
                      {pTracks.map((track, idx) => {
                        const tc       = fileSrc(track.coverUrl) || "https://placehold.co/44x44/1a1f2e/667085?text=♪";
                        const isCur    = String(player?.currentTrack?.id) === String(track.id);
                        const isPlay   = isCur && player?.isPlaying;
                        return (
                          <div key={track.id} className={`playlistTrackRow${isCur ? " playing" : ""}`}>
                            <button className="trackPlayBtn" style={{ width: "32px", height: "32px", fontSize: "13px", flexShrink: 0 }}
                              onClick={() => {
                                if (isCur) { player.togglePlay(); }
                                else { const a = pTracks.filter((t) => t.audioUrl); const si = a.findIndex((t) => String(t.id) === String(track.id)); player.playQueue(a, si >= 0 ? si : 0); }
                              }}
                              disabled={!track.audioUrl}
                            >
                              {isCur ? (isPlay ? "⏸" : "▶") : "▶"}
                            </button>
                            <span className="trackNum" style={{ width: "24px" }}>{idx + 1}</span>
                            <img src={tc} alt="" style={{ width: "44px", height: "44px", borderRadius: "6px", objectFit: "cover" }} />
                            <div className="trackMeta">
                              <span className="trackTitle">{track.title}</span>
                              <span className="trackArtist">{track.artist}</span>
                            </div>
                            {!track.audioUrl && <span className="muted" style={{ fontSize: "11px" }}>No audio</span>}
                            <button className="plBtnRemove" onClick={() => removeTrack(pl.id, track.id)} title="Remove">✕</button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {deleteId && <ConfirmModal title="Delete this playlist?" onCancel={() => setDeleteId(null)} onConfirm={remove} />}
    </>
  );
}
