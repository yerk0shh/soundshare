const API_URL = "http://localhost:3001/api";

// Используй этот URL для показа файлов (аудио, обложки, аватары)
export const FILES_URL = "http://localhost:3001";

let isRefreshing = false;

export async function api(path, options = {}) {
  const saved = JSON.parse(localStorage.getItem("soundshareAuth") || "null");
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (saved?.accessToken) headers.Authorization = `Bearer ${saved.accessToken}`;

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });

  // Токен протух — пробуем автоматически обновить
  if (response.status === 401 && !isRefreshing && saved?.refreshToken) {
    isRefreshing = true;
    try {
      const refreshRes = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: saved.refreshToken }),
      });

      if (refreshRes.ok) {
        const newTokens = await refreshRes.json();
        localStorage.setItem(
          "soundshareAuth",
          JSON.stringify({ ...saved, accessToken: newTokens.accessToken, refreshToken: newTokens.refreshToken })
        );
        isRefreshing = false;
        const retryHeaders = { ...headers, Authorization: `Bearer ${newTokens.accessToken}` };
        const retryRes = await fetch(`${API_URL}${path}`, { ...options, headers: retryHeaders });
        if (!retryRes.ok) {
          const body = await retryRes.json().catch(() => ({ error: "Request failed" }));
          throw new Error(body.error || "Request failed");
        }
        if (retryRes.status === 204) return null;
        const text = await retryRes.text();
        return text ? JSON.parse(text) : null;
      } else {
        isRefreshing = false;
        localStorage.removeItem("soundshareAuth");
        window.location.href = "/login";
        return;
      }
    } catch {
      isRefreshing = false;
      localStorage.removeItem("soundshareAuth");
      window.location.href = "/login";
      return;
    }
  }

  isRefreshing = false;
  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: "Request failed" }));
    throw new Error(body.error || "Request failed");
  }
  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// Для загрузки файлов (FormData — без Content-Type)
export async function apiUpload(path, formData, method = "POST") {
  const saved = JSON.parse(localStorage.getItem("soundshareAuth") || "null");
  const headers = {};
  if (saved?.accessToken) headers.Authorization = `Bearer ${saved.accessToken}`;
  const response = await fetch(`${API_URL}${path}`, { method, headers, body: formData });
  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: "Upload failed" }));
    throw new Error(body.error || "Upload failed");
  }
  if (response.status === 204) return null;
  return response.json();
}
