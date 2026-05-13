import { createSlice } from "@reduxjs/toolkit";

const notificationsSlice = createSlice({
  name: "notifications",
  initialState: [],
  reducers: {
    notify: (state, action) => {
      state.push({ id: Date.now(), text: action.payload.text, type: action.payload.type || "info" });
    },
    removeNotification: (state, action) => state.filter((item) => item.id !== action.payload),
  },
});

export const { notify, removeNotification } = notificationsSlice.actions;
export default notificationsSlice.reducer;
