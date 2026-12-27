const BASE = import.meta.env?.VITE_API_URL || '/api';

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export async function request(path, { method = 'GET', body, token, signal } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    signal,
    credentials: 'include', // the session is an HTTP-only cookie
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(method !== 'GET' && { 'X-CSRF': '1' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    // A wrong password on the login form is not an expired session.
    if (res.status === 401 && path !== '/auth/login') onUnauthorized();
    throw Object.assign(new Error(json?.error || 'Could not reach the server'), { status: res.status });
  }
  return json;
}

export const get = async (path, signal, token) => (await request(path, { signal, token })).data;
