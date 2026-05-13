import { Link, Route, Routes, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { AuthProvider } from "./components/AuthContext";
import { PlayerProvider } from "./components/PlayerContext";
import ListeningBar from "./components/ListeningBar";
import ProtectedRoute from "./components/ProtectedRoute";
import Notifications from "./components/Notifications";
import { api } from "./api/client";
import { clearAuth, notify } from "./app/store";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import TracksPage from "./pages/TracksPage";
import PlaylistsPage from "./pages/PlaylistsPage";
import PostsPage from "./pages/PostsPage";
import StatsPage from "./pages/StatsPage";
import AdminPage from "./pages/AdminPage";
import ProfilePage from "./pages/ProfilePage";
import SocialPage from "./pages/SocialPage";
import ArtistsPage from "./pages/ArtistsPage";
import ArtistStudioPage from "./pages/ArtistStudioPage";

export default function App() {
  const auth = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  async function logout() {
    try {
      if (auth.refreshToken) {
        await api("/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refreshToken: auth.refreshToken }),
        });
      }
      dispatch(notify({ text: "Logged out", type: "ok" }));
    } finally {
      dispatch(clearAuth());
      navigate("/login");
    }
  }

  const isAdmin = auth.role === "ADMIN";
  const isArtist = auth.role === "ARTIST";
  const showPlayer = auth.accessToken && !isAdmin;

  return (
    <AuthProvider>
      <PlayerProvider>
        <nav className={isAdmin ? "topbar adminTopbar" : "topbar"}>
          <Link className="brand" to={isAdmin ? "/admin" : "/"}>
            🎵 SoundShare
          </Link>

          {auth.accessToken && !isAdmin && <Link to="/">Discover</Link>}
          {auth.accessToken && !isAdmin && <Link to="/posts">Feed</Link>}
          {auth.accessToken && !isAdmin && <Link to="/artists">Artists</Link>}
          {auth.accessToken && isArtist && <Link to="/studio">Artist Studio</Link>}
          {auth.accessToken && !isAdmin && <Link to="/social">Friends</Link>}
          {auth.accessToken && !isAdmin && <Link to="/playlists">Playlists</Link>}
          {auth.accessToken && !isAdmin && <Link to="/stats">Stats</Link>}
          {auth.accessToken && !isAdmin && <Link to="/profile">Profile</Link>}

          {isAdmin && (
            <Link className="adminLink" to="/admin">
              Admin Panel
            </Link>
          )}

          {auth.accessToken ? (
            <button onClick={logout} className="navLogout" style={{ marginLeft: "auto" }}>Logout</button>
          ) : (
            <Link to="/login">Login</Link>
          )}
        </nav>

        <main
          className={isAdmin ? "adminMain" : ""}
          style={showPlayer ? { paddingBottom: "96px" } : {}}
        >
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/" element={<ProtectedRoute><TracksPage /></ProtectedRoute>} />
            <Route path="/playlists" element={<ProtectedRoute><PlaylistsPage /></ProtectedRoute>} />
            <Route path="/posts" element={<ProtectedRoute><PostsPage /></ProtectedRoute>} />
            <Route path="/artists" element={<ProtectedRoute><ArtistsPage /></ProtectedRoute>} />
            <Route path="/artists/:id" element={<ProtectedRoute><ArtistsPage /></ProtectedRoute>} />
            <Route path="/studio" element={<ProtectedRoute role="ARTIST"><ArtistStudioPage /></ProtectedRoute>} />
            <Route path="/social" element={<ProtectedRoute><SocialPage /></ProtectedRoute>} />
            <Route path="/stats" element={<ProtectedRoute><StatsPage /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute role="ADMIN"><AdminPage /></ProtectedRoute>} />
          </Routes>
        </main>

        {showPlayer && <ListeningBar />}
        <Notifications />
      </PlayerProvider>
    </AuthProvider>
  );
}
