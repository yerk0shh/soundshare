import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { api, apiUpload, FILES_URL } from "../api/client";
import { notify } from "../app/store";
import ConfirmModal from "../components/ConfirmModal";

const GENRES = ["Pop", "Rock", "Hip-hop", "Jazz", "Electronic", "Classical", "R&B", "Indie", "Metal"];
const emptyTrack = { title: "", artist: "", album: "", genre: "", audioUrl: "", coverUrl: "" };

export default function AdminPage() {
  const [tab, setTab] = useState("overview");
  const [tracks, setTracks] = useState([]);
  const [users, setUsers] = useState([]);
  const [posts, setPosts] = useState([]);
  const [trackForm, setTrackForm] = useState(emptyTrack);
  const [audioFile, setAudioFile] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const audioRef = useRef(null);
  const coverRef = useRef(null);
  const [editingTrack, setEditingTrack] = useState(null);
  const [trackSearch, setTrackSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [postSearch, setPostSearch] = useState("");
  const [deleteTrackId, setDeleteTrackId] = useState(null);
  const [deleteUserId, setDeleteUserId] = useState(null);
  const [deletePostId, setDeletePostId] = useState(null);

  // Multi-select for bulk delete
  const [selectedTracks, setSelectedTracks] = useState(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const dispatch = useDispatch();
  const currentUserId = useSelector((state) => state.auth.userId);

  async function loadAll() {
    try {
      const [trackData, usersData, postsData] = await Promise.all([
        api("/tracks?limit=200"),
        api("/users"),
        api("/posts?limit=200"),
      ]);
      setTracks(trackData.items || trackData);
      setUsers(usersData);
      // FIX: posts now returns {items, nextCursor}
      setPosts(postsData.items || postsData);
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  useEffect(() => { loadAll(); }, []);

  async function uploadTrack(e) {
    e.preventDefault();
    if (!audioFile) { dispatch(notify({ text: "Select an audio file", type: "error" })); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("audio", audioFile);
      if (coverFile) fd.append("cover", coverFile);
      fd.append("title", trackForm.title);
      fd.append("artist", trackForm.artist);
      if (trackForm.album) fd.append("album", trackForm.album);
      if (trackForm.genre) fd.append("genre", trackForm.genre);
      await apiUpload("/tracks/upload", fd);
      setTrackForm(emptyTrack);
      setAudioFile(null);
      setCoverFile(null);
      if (audioRef.current) audioRef.current.value = "";
      if (coverRef.current) coverRef.current.value = "";
      dispatch(notify({ text: "Track uploaded ✓", type: "ok" }));
      loadAll();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    } finally {
      setUploading(false);
    }
  }

  async function addByUrl(e) {
    e.preventDefault();
    try {
      await api("/tracks", { method: "POST", body: JSON.stringify(trackForm) });
      setTrackForm(emptyTrack);
      dispatch(notify({ text: "Track added ✓", type: "ok" }));
      loadAll();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  async function saveTrack(e) {
    e.preventDefault();
    try {
      await api(`/tracks/${editingTrack.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title: editingTrack.title, artist: editingTrack.artist,
          album: editingTrack.album || null, genre: editingTrack.genre || null,
          audioUrl: editingTrack.audioUrl || null, coverUrl: editingTrack.coverUrl || null,
          artistId: editingTrack.artistId || null, albumId: editingTrack.albumId || null,
        }),
      });
      if (editingTrack.audioFile || editingTrack.coverFile) {
        const fd = new FormData();
        fd.append("title", editingTrack.title);
        if (editingTrack.genre) fd.append("genre", editingTrack.genre);
        if (editingTrack.audioFile) fd.append("audio", editingTrack.audioFile);
        if (editingTrack.coverFile) fd.append("cover", editingTrack.coverFile);
        await apiUpload(`/tracks/${editingTrack.id}/files`, fd, "PUT");
      }
      setEditingTrack(null);
      dispatch(notify({ text: "Track updated ✓", type: "ok" }));
      loadAll();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  async function deleteTrack() {
    try {
      await api(`/tracks/${deleteTrackId}`, { method: "DELETE" });
      setDeleteTrackId(null);
      dispatch(notify({ text: "Track deleted", type: "ok" }));
      loadAll();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  // Bulk delete selected tracks
  async function bulkDeleteTracks() {
    setBulkDeleting(true);
    setConfirmBulkDelete(false);
    let failed = 0;
    for (const id of selectedTracks) {
      try {
        await api(`/tracks/${id}`, { method: "DELETE" });
      } catch {
        failed++;
      }
    }
    setSelectedTracks(new Set());
    setBulkDeleting(false);
    dispatch(notify({
      text: failed > 0 ? `Deleted with ${failed} errors` : `${selectedTracks.size} tracks deleted ✓`,
      type: failed > 0 ? "error" : "ok",
    }));
    loadAll();
  }

  function toggleSelectTrack(id) {
    setSelectedTracks((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleSelectAll(filtered) {
    if (filtered.every((t) => selectedTracks.has(t.id))) {
      setSelectedTracks(new Set());
    } else {
      setSelectedTracks(new Set(filtered.map((t) => t.id)));
    }
  }

  async function changeRole(userId, role) {
    try {
      await api(`/users/${userId}/role`, { method: "PATCH", body: JSON.stringify({ role }) });
      dispatch(notify({ text: `Role changed to ${role}`, type: "ok" }));
      loadAll();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  async function deleteUser() {
    try {
      await api(`/users/${deleteUserId}`, { method: "DELETE" });
      setDeleteUserId(null);
      dispatch(notify({ text: "User deleted", type: "ok" }));
      loadAll();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  async function deletePost() {
    try {
      await api(`/posts/${deletePostId}`, { method: "DELETE" });
      setDeletePostId(null);
      dispatch(notify({ text: "Post deleted", type: "ok" }));
      loadAll();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  function fileSrc(url) {
    if (!url) return null;
    return url.startsWith("/files/") ? `${FILES_URL}${url}` : url;
  }

  const visibleTracks = tracks.filter((t) =>
    `${t.title} ${t.artist}`.toLowerCase().includes(trackSearch.toLowerCase())
  );
  const visibleUsers = users.filter((u) =>
    `${u.username} ${u.email}`.toLowerCase().includes(userSearch.toLowerCase())
  );
  const visiblePosts = posts.filter((p) =>
    `${p.username} ${p.content}`.toLowerCase().includes(postSearch.toLowerCase())
  );

  return (
    <div className="adminLayout">
      {/* Sidebar */}
      <aside className="adminSidebar">
        <div className="adminBrand">
          <span style={{ fontSize: "20px" }}>🎵</span>
          <span>Admin Panel</span>
        </div>
        <nav className="adminNav">
          <button className={`adminNavBtn${tab === "overview" ? " active" : ""}`} onClick={() => setTab("overview")}>
            📊 Overview
          </button>
          <button className={`adminNavBtn${tab === "tracks" ? " active" : ""}`} onClick={() => setTab("tracks")}>
            🎵 Tracks ({tracks.length})
          </button>
          <button className={`adminNavBtn${tab === "users" ? " active" : ""}`} onClick={() => setTab("users")}>
            👥 Users ({users.length})
          </button>
          <button className={`adminNavBtn${tab === "posts" ? " active" : ""}`} onClick={() => setTab("posts")}>
            📝 Posts ({posts.length})
          </button>
        </nav>
      </aside>

      <div className="adminContent">

        {/* OVERVIEW */}
        {tab === "overview" && (
          <div>
            <h1 className="adminTitle">Overview</h1>
            <div className="adminCards">
              <div className="adminCard">
                <p className="adminCardNum">{tracks.length}</p>
                <p className="adminCardLabel">Total tracks</p>
              </div>
              <div className="adminCard">
                <p className="adminCardNum">{users.length}</p>
                <p className="adminCardLabel">Total users</p>
              </div>
              <div className="adminCard">
                <p className="adminCardNum">{posts.length}</p>
                <p className="adminCardLabel">Total posts</p>
              </div>
              <div className="adminCard">
                <p className="adminCardNum">{users.filter((u) => u.role === "ADMIN").length}</p>
                <p className="adminCardLabel">Admins</p>
              </div>
            </div>
            <div className="adminSection">
              <h2 className="adminSubtitle">Recent users</h2>
              <table className="adminTable">
                <thead><tr><th>Avatar</th><th>Username</th><th>Email</th><th>Role</th><th>Verified</th></tr></thead>
                <tbody>
                  {users.slice(0, 5).map((u) => (
                    <tr key={u.id}>
                      <td><img src={fileSrc(u.avatarUrl) || "https://placehold.co/36x36/dbe4f0/667085?text=U"} alt="" className="adminAvatar" /></td>
                      <td><b>{u.username}</b></td>
                      <td className="adminMuted">{u.email}</td>
                      <td>
                        <span style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px", fontWeight: 600,
                          background: u.role === "ADMIN" ? "#fef3c7" : "#e8f0ff",
                          color: u.role === "ADMIN" ? "#92400e" : "#164995" }}>
                          {u.role}
                        </span>
                      </td>
                      <td>{u.emailVerified ? "✅" : "❌"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TRACKS */}
        {tab === "tracks" && (
          <div>
            <h1 className="adminTitle">Tracks</h1>
            <div className="adminSection">
              <h2 className="adminSubtitle">Add new track</h2>
              <form className="adminForm" onSubmit={uploadTrack}>
                <div className="adminFormGrid">
                  <input value={trackForm.title} onChange={(e) => setTrackForm({ ...trackForm, title: e.target.value })} placeholder="Title *" required />
                  <input value={trackForm.artist} onChange={(e) => setTrackForm({ ...trackForm, artist: e.target.value })} placeholder="Artist *" required />
                  <input value={trackForm.album} onChange={(e) => setTrackForm({ ...trackForm, album: e.target.value })} placeholder="Album" />
                  <select value={trackForm.genre} onChange={(e) => setTrackForm({ ...trackForm, genre: e.target.value })}>
                    <option value="">— Genre —</option>
                    {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <div className="adminFileInputs">
                  <label className="adminFileLabel">🎵 Audio file *<input ref={audioRef} type="file" accept="audio/*" onChange={(e) => setAudioFile(e.target.files[0] || null)} required /></label>
                  <label className="adminFileLabel">🖼 Cover image<input ref={coverRef} type="file" accept="image/*" onChange={(e) => setCoverFile(e.target.files[0] || null)} /></label>
                </div>
                <button className="adminSubmitBtn" disabled={uploading}>{uploading ? "Uploading..." : "Upload track"}</button>
              </form>
            </div>

            <div className="adminSection">
              <div className="adminTableHeader">
                <h2 className="adminSubtitle" style={{ margin: 0 }}>All tracks</h2>
                <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                  <input className="adminSearch" value={trackSearch} onChange={(e) => setTrackSearch(e.target.value)} placeholder="Search..." />
                  {selectedTracks.size > 0 && (
                    <button
                      onClick={() => setConfirmBulkDelete(true)}
                      disabled={bulkDeleting}
                      style={{ padding: "6px 14px", background: "var(--danger)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: 600, fontSize: "13px" }}>
                      {bulkDeleting ? "Deleting..." : `Delete selected (${selectedTracks.size})`}
                    </button>
                  )}
                </div>
              </div>
              <table className="adminTable">
                <thead>
                  <tr>
                    <th>
                      <input type="checkbox"
                        checked={visibleTracks.length > 0 && visibleTracks.every((t) => selectedTracks.has(t.id))}
                        onChange={() => toggleSelectAll(visibleTracks)}
                        title="Select all" />
                    </th>
                    <th>Cover</th><th>Title</th><th>Artist</th><th>Genre</th><th>Audio</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTracks.map((track) => (
                    <tr key={track.id} style={{ background: selectedTracks.has(track.id) ? "rgba(99,102,241,0.08)" : "" }}>
                      {editingTrack?.id === track.id ? (
                        <td colSpan={7}>
                          <form className="adminInlineForm" onSubmit={saveTrack}>
                            {["title", "artist", "album"].map((f) => (
                              <input key={f} value={editingTrack[f] || ""} onChange={(e) => setEditingTrack({ ...editingTrack, [f]: e.target.value })} placeholder={f} />
                            ))}
                            <select value={editingTrack.genre || ""} onChange={(e) => setEditingTrack({ ...editingTrack, genre: e.target.value })}>
                              <option value="">— Genre —</option>
                              {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
                            </select>
                            <label className="adminFileLabel">Replace audio<input type="file" accept="audio/*" onChange={(e) => setEditingTrack({ ...editingTrack, audioFile: e.target.files[0] || null })} /></label>
                            <label className="adminFileLabel">Replace cover<input type="file" accept="image/*" onChange={(e) => setEditingTrack({ ...editingTrack, coverFile: e.target.files[0] || null })} /></label>
                            <button className="adminSaveBtn">Save</button>
                            <button type="button" className="adminCancelBtn" onClick={() => setEditingTrack(null)}>Cancel</button>
                          </form>
                        </td>
                      ) : (
                        <>
                          <td>
                            <input type="checkbox" checked={selectedTracks.has(track.id)} onChange={() => toggleSelectTrack(track.id)} />
                          </td>
                          <td><img src={fileSrc(track.coverUrl) || "https://placehold.co/42x42/dbe4f0/667085?text=♪"} alt="" className="adminTrackCover" /></td>
                          <td><b>{track.title}</b></td>
                          <td>{track.artist}</td>
                          <td className="adminMuted">{track.genre || "—"}</td>
                          <td>{track.audioUrl ? <audio controls src={fileSrc(track.audioUrl) || track.audioUrl} className="adminAudio" /> : <span className="adminMuted">No audio</span>}</td>
                          <td>
                            <div className="adminActions">
                              <button className="adminEditBtn" onClick={() => setEditingTrack(track)}>Edit</button>
                              <button className="adminDeleteBtn" onClick={() => setDeleteTrackId(track.id)}>Delete</button>
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* USERS */}
        {tab === "users" && (
          <div>
            <h1 className="adminTitle">Users</h1>
            <div className="adminSection">
              <div className="adminTableHeader">
                <h2 className="adminSubtitle" style={{ margin: 0 }}>All users</h2>
                <input className="adminSearch" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search..." />
              </div>
              <table className="adminTable">
                <thead><tr><th>Avatar</th><th>Username</th><th>Email</th><th>Verified</th><th>Role</th><th>Actions</th></tr></thead>
                <tbody>
                  {visibleUsers.map((user) => (
                    <tr key={user.id}>
                      <td><img src={fileSrc(user.avatarUrl) || "https://placehold.co/36x36/dbe4f0/667085?text=U"} alt="" className="adminAvatar" /></td>
                      <td><b>{user.username}</b></td>
                      <td className="adminMuted">{user.email}</td>
                      <td style={{ textAlign: "center" }}>{user.emailVerified ? "✅" : "❌"}</td>
                      <td>
                        <select
                          value={user.role}
                          onChange={(e) => changeRole(user.id, e.target.value)}
                          className="adminRoleSelect"
                          disabled={String(user.id) === String(currentUserId)}
                          title={String(user.id) === String(currentUserId) ? "Cannot change your own role" : ""}
                        >
                          <option value="USER">USER</option>
                          <option value="ADMIN">ADMIN</option>
                          <option value="ARTIST">ARTIST</option>
                        </select>
                      </td>
                      <td>
                        {String(user.id) === String(currentUserId) ? (
                          <span style={{ fontSize: "12px", color: "var(--muted)", padding: "4px 8px" }}>
                            👤 You
                          </span>
                        ) : (
                          <button className="adminDeleteBtn" onClick={() => setDeleteUserId(user.id)}>Delete</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* POSTS */}
        {tab === "posts" && (
          <div>
            <h1 className="adminTitle">Posts</h1>
            <div className="adminSection">
              <div className="adminTableHeader">
                <h2 className="adminSubtitle" style={{ margin: 0 }}>All posts ({posts.length})</h2>
                <input className="adminSearch" value={postSearch} onChange={(e) => setPostSearch(e.target.value)} placeholder="Search by user or content..." />
              </div>
              <table className="adminTable">
                <thead><tr><th>User</th><th>Content</th><th>Track</th><th>Date</th><th>Actions</th></tr></thead>
                <tbody>
                  {visiblePosts.length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: "center", padding: "24px", color: "var(--muted)" }}>No posts yet</td></tr>
                  ) : visiblePosts.map((post) => (
                    <tr key={post.id}>
                      <td><b>{post.username}</b></td>
                      <td style={{ maxWidth: "300px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{post.content}</td>
                      <td className="adminMuted">{post.track?.title || "—"}</td>
                      <td className="adminMuted" style={{ fontSize: "12px" }}>{post.createdAt ? new Date(post.createdAt).toLocaleDateString() : "—"}</td>
                      <td><button className="adminDeleteBtn" onClick={() => setDeletePostId(post.id)}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {deleteTrackId && <ConfirmModal title="Delete track?" onCancel={() => setDeleteTrackId(null)} onConfirm={deleteTrack} />}
      {deleteUserId && <ConfirmModal title="Delete user?" onCancel={() => setDeleteUserId(null)} onConfirm={deleteUser} />}
      {deletePostId && <ConfirmModal title="Delete post?" onCancel={() => setDeletePostId(null)} onConfirm={deletePost} />}
      {confirmBulkDelete && (
        <ConfirmModal
          title={`Delete ${selectedTracks.size} tracks?`}
          onCancel={() => setConfirmBulkDelete(false)}
          onConfirm={bulkDeleteTracks}
        />
      )}
    </div>
  );
}
