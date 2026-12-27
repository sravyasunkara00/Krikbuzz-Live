// AI state for one match, kept apart from React so it can be tested.
import { request } from './api.js';

const base = (matchId) => `/ai/matches/${encodeURIComponent(matchId)}`;

function explain({ status, message }) {
  if (status === 401) return 'Your session has expired. Please log in again.';
  if (status === 429) return 'Too many AI requests. Wait a minute and try again.';
  if (status === 400 || status === 404) return message;
  return 'AI is unavailable right now. Please try again.';
}

function observable(initial) {
  const listeners = new Set();
  let state = initial;
  return {
    listeners,
    getState: () => state,
    set(change) { state = { ...state, ...change }; listeners.forEach((l) => l()); },
    subscribe: (l) => { listeners.add(l); return () => listeners.delete(l); },
  };
}

// Public, cheap data (insights, saved commentary). Refreshes are grouped and late replies ignored.
export function createFeed(matchId, name, api = request) {
  const store = observable({ data: null, error: false, loading: false });
  let timer, latest = 0;
  async function load() {
    const mine = ++latest;
    store.set({ loading: true });
    try {
      const { data } = await api(`${base(matchId)}/${name}`);
      if (mine === latest) store.set({ data, error: false, loading: false });
    } catch {
      if (mine === latest) store.set({ error: true, loading: false });
    }
  }
  return {
    getState: store.getState,
    subscribe(listener) {
      const stop = store.subscribe(listener);
      return () => { stop(); if (!store.listeners.size) clearTimeout(timer); };
    },
    refresh(delay = 800) { clearTimeout(timer); timer = setTimeout(load, delay); },
  };
}

// The conversation and analysis. Lives as long as the match page, so changing tabs keeps them.
export function createAssistant(matchId, api = request) {
  const store = observable({ messages: [], asking: false, error: null, analysis: null, analysing: false, analysisError: null });
  let session = 0; // a reset makes replies already on their way irrelevant
  let count = 0;
  const add = (role, text, source) => store.set({ messages: [...store.getState().messages, { id: ++count, role, text, source }] });

  return {
    getState: store.getState,
    subscribe: store.subscribe,
    reset() {
      session++;
      store.set({ messages: [], asking: false, error: null, analysis: null, analysing: false, analysisError: null });
    },
    async ask(input, token) {
      const question = input.trim();
      if (store.getState().asking) return { ok: false };
      if (question.length < 3 || question.length > 300) {
        store.set({ error: 'Type a question of 3 to 300 characters.' });
        return { ok: false };
      }
      const mine = session;
      store.set({ asking: true, error: null });
      try {
        const { data } = await api(`${base(matchId)}/ask`, { method: 'POST', token, body: { question } });
        if (mine !== session) return { ok: false };
        add('you', question);
        add('ai', data.answer, data.source);
        store.set({ asking: false });
        return { ok: true };
      } catch (error) {
        if (mine === session) store.set({ asking: false, error: explain(error) });
        return { ok: false, status: error.status };
      }
    },
    async analyse(token) {
      if (store.getState().analysing) return { ok: false };
      const mine = session;
      store.set({ analysing: true, analysisError: null });
      try {
        const { data } = await api(`${base(matchId)}/analysis`, { token });
        if (mine === session) store.set({ analysis: data, analysing: false });
        return { ok: true };
      } catch (error) {
        if (mine === session) store.set({ analysing: false, analysisError: explain(error) });
        return { ok: false, status: error.status };
      }
    },
  };
}
