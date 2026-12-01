const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
let accessToken = null;
let refreshPromise = null;
export const setAccessToken = (token) => { accessToken = token || null; };
export const getAccessToken = () => accessToken;

export async function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const send = () => {
    const requestHeaders = new Headers(headers);
    if (accessToken) requestHeaders.set('Authorization', `Bearer ${accessToken}`);
    return fetch(`${API_URL}${path}`, { ...options, headers: requestHeaders, credentials: 'include' });
  };
  let response = await send();
  if (response.status === 401 && accessToken && !path.startsWith('/api/auth/')) {
    if (!refreshPromise) refreshPromise = fetch(`${API_URL}/api/auth/refresh`, { method: 'POST', credentials: 'include' }).then(async refresh => refresh.ok ? (await refresh.json()).data.access_token : null).finally(() => { refreshPromise = null; });
    const newToken = await refreshPromise;
    if (newToken) { setAccessToken(newToken); response = await send(); }
    else setAccessToken(null);
  }
  return response;
}

export async function login(email, password) {
  const response = await apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Đăng nhập thất bại');
  setAccessToken(result.data.access_token);
  return result.data.user;
}
export async function refreshSession() {
  const response = await apiFetch('/api/auth/refresh', { method: 'POST' });
  if (!response.ok) { setAccessToken(null); return null; }
  const result = await response.json(); setAccessToken(result.data.access_token); return result.data.user || null;
}
export async function logout() {
  try { await apiFetch('/api/auth/logout', { method: 'POST' }); }
  finally { setAccessToken(null); }
}
