import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { api, FILES_URL } from "../api/client";
import { notify } from "../app/store";
import { usePlayer } from "../components/PlayerContext";

function fileSrc(url) {
  if (!url) return null;
  return url.startsWith("/files/") ? `${FILES_URL}${url}` : url;
}

export default function ArtistsPage() {
  const [artists, setArtists] = useState([]);
  const [artist, setArtist] = useState(null);
  const [search, setSearch] = useState("");
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const player = usePlayer();

  async function load() {
    try {
      if (id) {
        setArtist(await api(`/artists/${id}`));
      } else {
        setArtists(await api("/artists"));
        setArtist(null);
      }
    } catch (err) {
      dispatch(notify({ text: err.message, type: "error" }));
    }
  }

  useEffect(() => { load(); }, [id]);

  const visible = search ? artists.filter((a) => a.name.toLowerCase().includes(search.toLowerCase())) : artists;

  if (id && artist) {
    return <ArtistDetail artist={artist} onBack={() => navigate("/artists")} player={player} dispatch={dispatch} />;
  }

  return (
    <>
      <section className="pageHero">
        <h1>Artists</h1>
        <p>Follow artists added by the admin and open their tracks, albums, avatar, and bio.</p>
      </section>

      <div style={{ marginBottom: "20px", maxWidth: "360px" }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search artists..." style={{ width: "100%" }} />
      </div>

      {visible.length === 0 && <p className="muted" style={{ textAlign: "center", padding: "40px 0" }}>No artists yet.</p>}

      <div className="artistGrid">
        {visible.map((a) => {
          const initial = encodeURIComponent((a.name[0] || "?").toUpperCase());
          const cover = fileSrc(a.avatarUrl) || `https://placehold.co/160x160/1a1f2e/667085?text=${initial}`;
          return (
            <button key={a.id} className="artistCard" onClick={() => navigate(`/artists/${a.id}`)}>
              <img src={cover} alt={a.name} className="artistAvatar" />
              <div className="artistName">{a.name}</div>
              <div className="artistTrackCount">{a.trackCount || 0} tracks / {a.albumCount || 0} albums</div>
            </button>
          );
        })}
      </div>
    </>
  );
}

function ArtistDetail({ artist, onBack, player, dispatch }) {
  const [playlists, setPlaylists] = useState([]);
  const [libraryIds, setLibraryIds] = useState(new Set());
  const [selectedPlaylist, setSelectedPlaylist] = useState({});
  const isCur = (trackId) => String(player?.currentTrack?.id) === String(trackId);
  const isPlay = (trackId) => isCur(trackId) && player?.isPlaying;
  const initial = encodeURIComponent((artist.name[0] || "?").toUpperCase());
  const avatar = fileSrc(artist.avatarUrl) || `https://placehold.co/180x180/1a1f2e/667085?text=${initial}`;

  async function loadActions() {
    try {
      const [pls, lib] = await Promise.all([api("/playlists"), api("/tracks/library/me")]);
      setPlaylists(pls);
      setLibraryIds(new Set(lib.map((track) => String(track.id))));
    } catch {
      setPlaylists([]);
    }
  }

  useEffect(() => { loadActions(); }, [artist.id]);

  async function follow() {
    try {
      await api(`/artists/${artist.id}/follow`, { method: "POST" });
      dispatch(notify({ text: "Artist followed", type: "ok" }));
    } catch (err) {
      dispatch(notify({ text: err.message, type: "error" }));
    }
  }

  function playTrack(track) {
    if (!track.audioUrl) {
      dispatch(notify({ text: "No audio for this track", type: "error" }));
      return;
    }
    if (isCur(track.id)) {
      player.togglePlay();
      return;
    }
    const withAudio = artist.tracks.filter((t) => t.audioUrl);
    const idx = withAudio.findIndex((t) => String(t.id) === String(track.id));
    player.playQueue(withAudio, idx >= 0 ? idx : 0);
  }

  async function addToLibrary(trackId) {
    try {
      await api(`/tracks/${trackId}/library`, { method: "POST" });
      setLibraryIds((prev) => new Set([...prev, String(trackId)]));
      dispatch(notify({ text: "Added to library", type: "ok" }));
    } catch (err) {
      dispatch(notify({ text: err.message, type: "error" }));
    }
  }

  async function addToPlaylist(trackId) {
    const playlistId = selectedPlaylist[trackId];
    if (!playlistId) {
      dispatch(notify({ text: "Choose a playlist first", type: "error" }));
      return;
    }
    try {
      await api(`/playlists/${playlistId}/tracks`, { method: "POST", body: JSON.stringify({ trackId: Number(trackId) }) });
      dispatch(notify({ text: "Added to playlist", type: "ok" }));
    } catch (err) {
      dispatch(notify({ text: err.message, type: "error" }));
    }
  }

  return (
    <>
      <div className="artistDetailShell">

        <button className="ghost artistBackBtn" onClick={onBack}>All Artists</button>

        <section className="artistProfileHero">
          <img src={avatar} alt={artist.name} className="artistProfileAvatar" />
          <div className="artistProfileInfo">
            <span className="artistProfileEyebrow">Artist Profile</span>
            <h1>{artist.name}</h1>
            <p>{artist.bio || "No bio yet."}</p>
            <div className="artistProfileMeta">
              <span>{artist.trackCount || artist.tracks.length} tracks</span>
              <span>{artist.albumCount || artist.albums.length} albums</span>
            </div>
            <button className="artistFollowBtn" onClick={follow}>Follow artist</button>
          </div>
        </section>
      </div>
      <section className="artistSection">
        <div className="artistSectionHeader">
          <h2>Albums</h2>
          <span>{artist.albums.length}</span>
        </div>
        {artist.albums.length === 0 ? (
          <p className="artistEmpty">No albums yet.</p>
        ) : (
          <div className="artistAlbumGrid">
            {artist.albums.map((album) => (
              <div key={album.id} className="artistAlbumCard">
                <img src={fileSrc(album.coverUrl) || "https://placehold.co/180x180/1a1f2e/667085?text=Album"} alt={album.title} />
                <div>
                  <strong>{album.title}</strong>
                  <span>{artist.name}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="artistSection">
        <div className="artistSectionHeader">
          <h2>Tracks</h2>
          <span>{artist.tracks.length}</span>
        </div>
        <div className="artistTrackList">
          {artist.tracks.map((track, idx) => (
            <div key={track.id} className={`artistTrackRow${isCur(track.id) ? " playing" : ""}`}>
              <button className="artistTrackPlay" onClick={() => playTrack(track)} disabled={!track.audioUrl}>
                {isCur(track.id) ? (isPlay(track.id) ? "Pause" : "Play") : "Play"}
              </button>
              <span className="artistTrackIndex">{idx + 1}</span>
              <img src={fileSrc(track.coverUrl) || "https://placehold.co/56x56/1a1f2e/667085?text=Song"} alt="" className="artistTrackCover" />
              <div className="artistTrackMeta">
                <strong>{track.title}</strong>
                <span>{track.album || artist.name}</span>
              </div>
              {track.genre && <span className="pill">{track.genre}</span>}
              <div className="artistTrackActions">
                <button
                  className={libraryIds.has(String(track.id)) ? "artistSavedBtn" : "artistLibraryBtn"}
                  onClick={() => !libraryIds.has(String(track.id)) && addToLibrary(track.id)}
                  disabled={libraryIds.has(String(track.id))}
                >
                  {libraryIds.has(String(track.id)) ? "Saved" : "Library"}
                </button>
                <select
                  value={selectedPlaylist[track.id] || ""}
                  onChange={(e) => setSelectedPlaylist({ ...selectedPlaylist, [track.id]: e.target.value })}
                >
                  <option value="">Playlist</option>
                  {playlists.map((playlist) => (
                    <option key={playlist.id} value={playlist.id}>{playlist.name}</option>
                  ))}
                </select>
                <button className="artistPlaylistBtn" onClick={() => addToPlaylist(track.id)}>Add</button>
              </div>
            </div>
          ))}
          {artist.tracks.length === 0 && <p className="artistEmpty">No tracks yet.</p>}
        </div>
      </section>
    </>
  );
}
