import { createContext, useContext } from "react";
import { useSelector } from "react-redux";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const auth = useSelector((state) => state.auth);
  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
