// The one place that knows who is logged in. No token is ever held in JavaScript.
import { request } from '../lib/api.js';

export function createSession(api = request) {
  const listeners = new Set();
  let state = { status: 'loading', user: null }; // loading | in | out | offline
  let signingIn = false;
  const set = (next) => { state = next; listeners.forEach((l) => l()); };
  const locked = () => set({ status: 'out', user: null });

  async function refresh() {
    try {
      set({ status: 'in', user: (await api('/auth/me')).data });
    } catch (error) {
      if (error.status === 401) locked();
      // Server down is not the same as logged out: keep an existing session on screen.
      else if (state.status !== 'in') set({ status: 'offline', user: null });
    }
  }

  async function enter(path, body) {
    if (signingIn) return;
    signingIn = true;
    try {
      await api(path, { method: 'POST', body });
      await refresh();
      if (state.status !== 'in') throw new Error('Signed in, but the session could not be loaded. Check that cookies are allowed.');
    } finally {
      signingIn = false;
    }
  }

  return {
    getState: () => state,
    subscribe: (l) => { listeners.add(l); return () => listeners.delete(l); },
    refresh,
    expire: () => { if (state.status === 'in') locked(); },
    login: (body) => enter('/auth/login', body),
    register: (body) => enter('/auth/register', body),
    async logout() {
      try {
        await api('/auth/logout', { method: 'POST' });
      } catch (error) {
        if (error.status !== 401) throw error; // the cookie may still be valid, so do not pretend
      }
      locked();
    },
    updateUser: (user) => set({ status: 'in', user }),
  };
}
