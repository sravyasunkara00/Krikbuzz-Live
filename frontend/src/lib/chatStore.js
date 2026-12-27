// Chat state for one match, kept apart from React so it can be tested.
import { request } from './api.js';

export const MAX_LENGTH = 500; // same as the backend, which trims and counts characters like this

export const lengthOf = (text) => [...text.trim()].length;

// History, live events and our own replies overlap, so merge them by message ID.
export const merge = (a, b) => [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort((x, y) => x.id - y.id);

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

function sendError({ status, message }) {
  if (status === 401) return 'Your session has expired. Please log in again.';
  if ([400, 404, 422, 429].includes(status)) return message;
  return 'Could not send your message. Please try again.';
}

export function createChat(matchId, api = request) {
  const path = `/chat/${encodeURIComponent(matchId)}/messages`;
  const listeners = new Set();
  let state = { messages: [], nextCursor: null, loaded: false, loading: false, loadError: false, sending: false, error: null };
  let closed = false;
  let pending; // reused when the same text is retried, so it cannot be saved twice

  const set = (change) => {
    if (closed) return;
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  };

  async function load(older = false) {
    if (state.loading || (older && !state.nextCursor)) return;
    set({ loading: true, loadError: false });
    try {
      const { data, meta } = await api(`${path}?limit=50${older ? `&cursor=${state.nextCursor}` : ''}`);
      // A reload must not move the cursor back to the newest page.
      set({ messages: merge(state.messages, data), nextCursor: older || !state.loaded ? meta.nextCursor : state.nextCursor, loaded: true, loading: false });
    } catch {
      set({ loading: false, loadError: true });
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      closed = false;
      listeners.add(listener);
      return () => { listeners.delete(listener); closed = listeners.size === 0; };
    },
    load,
    receive: (incoming) => incoming.length && set({ messages: merge(state.messages, incoming) }),
    async send(text, token) {
      const message = text.trim();
      if (state.sending || !message || lengthOf(message) > MAX_LENGTH) return { ok: false };
      if (pending?.message !== message) pending = { message, clientId: newId() };
      set({ sending: true, error: null });
      try {
        const { data } = await api(path, { method: 'POST', token, body: pending });
        pending = undefined;
        set({ sending: false, messages: merge(state.messages, [data]) });
        return { ok: true };
      } catch (error) {
        set({ sending: false, error: sendError(error) });
        return { ok: false, status: error.status };
      }
    },
  };
}
