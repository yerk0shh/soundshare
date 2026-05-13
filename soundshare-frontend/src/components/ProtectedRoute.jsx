import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";

// User-only routes that admin should not see (redirect to /admin)
const USER_ONLY_PATHS = ["/", "/posts", "/social", "/playlists", "/stats", "/profile"];

export default function ProtectedRoute({ children, role }) {
  const auth = useAuth();
  const location = useLocation();

  if (!auth?.accessToken) return <Navigate to="/login" replace />;

  // Required specific role (e.g. ADMIN) and user doesn't have it → go home
  if (role && auth.role !== role) return <Navigate to={auth.role === "ADMIN" ? "/admin" : "/"} replace />;

  // Admin visiting a user-only route → redirect to admin panel
  if (!role && auth.role === "ADMIN" && USER_ONLY_PATHS.includes(location.pathname)) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}
