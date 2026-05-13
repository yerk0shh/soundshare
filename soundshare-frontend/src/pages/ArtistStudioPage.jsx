import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { api, apiUpload, FILES_URL } from "../api/client";
import { notify } from "../app/store";
import ConfirmModal from "../components/ConfirmModal";

const emptyTrack = { title: "", albumId: "", genre: "" };
const GENRES = ["Pop", "Rock", "Hip-hop", "Jazz", "Electronic", "Classical", "R&B", "Indie", "Metal"];

function fileSrc(url) {
  if (!url) return null;
  return url.startsWith("/files/") ? `${FILES_URL}${url}` : url;
}

export default function ArtistStudioPage() {
  const [profile, setProfile] = useState(null);
  const [trackForm, setTrackForm] = useState(emptyTrack);
  const [albumTitle, setAlbumTitle] = useState("");
  const [audioFile, setAudioFile] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [albumCover, setAlbumCover] = useState(null);
  const [editingTrack, setEditingTrack] = useState(null);
  const [editingAlbum, setEditingAlbum] = useState(null);
  const [deleteTrackId, setDeleteTrackId] = useState(null);
  const [deleteAlbumId, setDeleteAlbumId] = useState(null);
  const audioRef = useRef(null);
  const coverRef = useRef(null);
  const albumCoverRef = useRef(null);
  const dispatch = useDispatch();

  async function load() {
    try {
      setProfile(await api("/artists/me/profile"));
    } catch (err) {
      dispatch(notify({ text: err.message, type: "error" }));
    }
  }

  useEffect(() => { load(); }, []);

  async function createAlbum(e) {
    e.preventDefault();
    try {
      if (albumCover) {
        const fd = new FormData();
        fd.append("title", albumTitle);
        fd.append("artistId", profile.id);
        fd.append("cover", albumCover);
        await apiUpload("/albums/upload", fd);
      } else {
        await api("/albums", { method: "POST", body: JSON.stringify({ title: albumTitle, artistId: profile.id }) });
      }
      setAlbumTitle("");
      setAlbumCover(null);
      if (albumCoverRef.current) albumCoverRef.current.value = "";
      dispatch(notify({ text: "Album created", type: "ok" }));
      load();
    } catch (err) {
      dispatch(notify({ text: err.message, type: "error" }));
    }
  }

  async function createTrack(e) {
    e.preventDefault();
    if (!audioFile) {
      dispatch(notify({ text: "Select an audio file", type: "error" }));
      return;
    }
    try {
      const fd = new FormData();
      fd.append("audio", audioFile);
      if (coverFile) fd.append("cover", coverFile);
      fd.append("title", trackForm.title);
      fd.append("artistId", profile.id);
      if (trackForm.albumId) fd.append("albumId", trackForm.albumId);
      if (trackForm.genre) fd.append("genre", trackForm.genre);
      await apiUpload("/tracks/upload", fd);
      setTrackForm(emptyTrack);
      setAudioFile(null);
      setCoverFile(null);
      if (audioRef.current) audioRef.current.value = "";
      if (coverRef.current) coverRef.current.value = "";
      dispatch(notify({ text: "Track uploaded", type: "ok" }));
      load();
    } catch (err) {
      dispatch(notify({ text: err.message, type: "error" }));
    }
  }

  async function saveTrack(e) {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append("title", editingTrack.title);
      if (editingTrack.genre) fd.append("genre", editingTrack.genre);
      if (editingTrack.audioFile) fd.append("audio", editingTrack.audioFile);
      if (editingTrack.coverFile) fd.append("cover", editingTrack.coverFile);
      await apiUpload(`/tracks/${editingTrack.id}/files`, fd, "PUT");
      setEditingTrack(null);
      dispatch(notify({ text: "Track updated", type: "ok" }));
      load();
    } catch (err) {
      dispatch(notify({ text: err.message, type: "error" }));
    }
  }

  async function saveAlbum(e) {
    e.preventDefault();
    try {
      await api(`/albums/${editingAlbum.id}`, { method: "PUT", body: JSON.stringify({ title: editingAlbum.title, artistId: profile.id, coverUrl: editingAlbum.coverUrl || null }) });
      if (editingAlbum.coverFile) {
        const fd = new FormData();
        fd.append("cover", editingAlbum.coverFile);
        await apiUpload(`/albums/${editingAlbum.id}/cover`, fd, "PUT");
      }
      setEditingAlbum(null);
      dispatch(notify({ text: "Album updated", type: "ok" }));
      load();
    } catch (err) {
      dispatch(notify({ text: err.message, type: "error" }));
    }
  }

  async function deleteTrack() {
    await api(`/tracks/${deleteTrackId}`, { method: "DELETE" });
    setDeleteTrackId(null);
    dispatch(notify({ text: "Track deleted", type: "ok" }));
    load();
  }

  async function deleteAlbum() {
    await api(`/albums/${deleteAlbumId}`, { method: "DELETE" });
    setDeleteAlbumId(null);
    dispatch(notify({ text: "Album deleted", type: "ok" }));
    load();
  }

  if (!profile) return <p className="muted">Loading artist studio...</p>;

  return (
    <>
      <section className="pageHero">
        <h1>Artist Studio</h1>
        <p>{profile.name} · manage your albums, singles, covers, and audio files.</p>
      </section>

      <div className="adminSection">
        <h2 className="adminSubtitle">Create album</h2>
        <form className="adminForm" onSubmit={createAlbum}>
          <input value={albumTitle} onChange={(e) => setAlbumTitle(e.target.value)} placeholder="Album title" required />
          <label className="adminFileLabel">Cover image <input ref={albumCoverRef} type="file" accept="image/*" onChange={(e) => setAlbumCover(e.target.files[0] || null)} /></label>
          <button className="adminSubmitBtn">Create album</button>
        </form>
      </div>

      <div className="adminSection">
        <h2 className="adminSubtitle">Upload single or album track</h2>
        <form className="adminForm" onSubmit={createTrack}>
          <div className="adminFormGrid">
            <input value={trackForm.title} onChange={(e) => setTrackForm({ ...trackForm, title: e.target.value })} placeholder="Track title" required />
            <select value={trackForm.albumId} onChange={(e) => setTrackForm({ ...trackForm, albumId: e.target.value })}>
              <option value="">Single / no album</option>
              {profile.albums.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
            </select>
            <select value={trackForm.genre} onChange={(e) => setTrackForm({ ...trackForm, genre: e.target.value })}>
              <option value="">Genre</option>
              {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="adminFileInputs">
            <label className="adminFileLabel">Audio file <input ref={audioRef} type="file" accept="audio/*" onChange={(e) => setAudioFile(e.target.files[0] || null)} required /></label>
            <label className="adminFileLabel">Track cover <input ref={coverRef} type="file" accept="image/*" onChange={(e) => setCoverFile(e.target.files[0] || null)} /></label>
          </div>
          <button className="adminSubmitBtn">Upload track</button>
        </form>
      </div>

      <div className="adminSection">
        <h2 className="adminSubtitle">Albums</h2>
        <table className="adminTable"><tbody>
          {profile.albums.map((album) => (
            <tr key={album.id}>
              {editingAlbum?.id === album.id ? (
                <td colSpan={4}>
                  <form className="adminInlineForm" onSubmit={saveAlbum}>
                    <input value={editingAlbum.title} onChange={(e) => setEditingAlbum({ ...editingAlbum, title: e.target.value })} />
                    <input type="file" accept="image/*" onChange={(e) => setEditingAlbum({ ...editingAlbum, coverFile: e.target.files[0] || null })} />
                    <button className="adminSaveBtn">Save</button>
                    <button type="button" className="adminCancelBtn" onClick={() => setEditingAlbum(null)}>Cancel</button>
                  </form>
                </td>
              ) : (
                <>
                  <td><img className="adminTrackCover" src={fileSrc(album.coverUrl) || "https://placehold.co/42x42/dbe4f0/667085?text=A"} alt="" /></td>
                  <td><b>{album.title}</b></td>
                  <td><button className="adminEditBtn" onClick={() => setEditingAlbum(album)}>Edit</button></td>
                  <td><button className="adminDeleteBtn" onClick={() => setDeleteAlbumId(album.id)}>Delete</button></td>
                </>
              )}
            </tr>
          ))}
        </tbody></table>
      </div>

      <div className="adminSection">
        <h2 className="adminSubtitle">Tracks</h2>
        <table className="adminTable"><tbody>
          {profile.tracks.map((track) => (
            <tr key={track.id}>
              {editingTrack?.id === track.id ? (
                <td colSpan={5}>
                  <form className="adminInlineForm" onSubmit={saveTrack}>
                    <input value={editingTrack.title} onChange={(e) => setEditingTrack({ ...editingTrack, title: e.target.value })} />
                    <input type="file" accept="audio/*" onChange={(e) => setEditingTrack({ ...editingTrack, audioFile: e.target.files[0] || null })} />
                    <input type="file" accept="image/*" onChange={(e) => setEditingTrack({ ...editingTrack, coverFile: e.target.files[0] || null })} />
                    <button className="adminSaveBtn">Save</button>
                    <button type="button" className="adminCancelBtn" onClick={() => setEditingTrack(null)}>Cancel</button>
                  </form>
                </td>
              ) : (
                <>
                  <td><img className="adminTrackCover" src={fileSrc(track.coverUrl) || "https://placehold.co/42x42/dbe4f0/667085?text=T"} alt="" /></td>
                  <td><b>{track.title}</b></td>
                  <td className="adminMuted">{track.album || "Single"}</td>
                  <td><button className="adminEditBtn" onClick={() => setEditingTrack(track)}>Edit</button></td>
                  <td><button className="adminDeleteBtn" onClick={() => setDeleteTrackId(track.id)}>Delete</button></td>
                </>
              )}
            </tr>
          ))}
        </tbody></table>
      </div>

      {deleteTrackId && <ConfirmModal title="Delete track?" onCancel={() => setDeleteTrackId(null)} onConfirm={deleteTrack} />}
      {deleteAlbumId && <ConfirmModal title="Delete album?" onCancel={() => setDeleteAlbumId(null)} onConfirm={deleteAlbum} />}
    </>
  );
}
