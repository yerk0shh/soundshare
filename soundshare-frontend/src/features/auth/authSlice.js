import { createSlice } from "@reduxjs/toolkit";

// Flatten the login response { accessToken, refreshToken, user: { id, username, role, ... } }
// into a flat shape so state.auth.role / state.auth.userId are always available
function flattenAuthPayload(payload) {
  if (!payload) return payload;
  const { user, ...rest } = payload;
  if (user) {
    return {
      ...rest,
      userId: String(user.id ?? rest.userId ?? ""),
      username: user.username ?? rest.username,
      role: user.role ?? rest.role,
      avatarUrl: user.avatarUrl ?? rest.avatarUrl ?? null,
      bio: user.bio ?? rest.bio ?? null,
    };
  }
  return payload;
}

// Migrate old localStorage format: if saved has nested `user` object or missing `userId`,
// flatten it and re-save so the API client always picks up the right accessToken
let saved = JSON.parse(localStorage.getItem("soundshareAuth") || "null");
if (saved) {
  // Old format had nested `user` object OR missing `userId` field
  if (saved.user || !saved.userId) {
    saved = flattenAuthPayload(saved);
    if (saved?.accessToken) {
      localStorage.setItem("soundshareAuth", JSON.stringify(saved));
    } else {
      // Can't recover — force re-login
      localStorage.removeItem("soundshareAuth");
      saved = null;
    }
  }
}

const initialState = flattenAuthPayload(saved) || {
  accessToken: null,
  refreshToken: null,
  role: null,
  username: null,
  userId: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setAuth: (state, action) => {
      const flat = flattenAuthPayload(action.payload);
      Object.assign(state, flat);
      localStorage.setItem("soundshareAuth", JSON.stringify(flat));
    },
    clearAuth: (state) => {
      state.accessToken = null;
      state.refreshToken = null;
      state.role = null;
      state.username = null;
      state.userId = null;
      state.avatarUrl = null;
      state.bio = null;
      localStorage.removeItem("soundshareAuth");
    },
  },
});

export const { setAuth, clearAuth } = authSlice.actions;
export default authSlice.reducer;
