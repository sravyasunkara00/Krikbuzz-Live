import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { createSession } from './sessionStore.js';
import { setUnauthorizedHandler } from '../lib/api.js';

const nobody = { user: null, loading: false, isAuthenticated: false, logout: async () => {}, login: async () => {} };
const AuthContext = createContext(nobody);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [store] = useState(() => createSession());
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);

  useEffect(() => {
    setUnauthorizedHandler(store.expire);
    try { localStorage.removeItem('krikbuzz-session'); } catch { /* old token storage */ }
    store.refresh();
    // Catches a session that expired while the tab was in the background.
    const check = () => store.getState().status === 'in' && store.refresh();
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, [store]);

  const value = { ...store, ...state, loading: state.status === 'loading', isAuthenticated: state.status === 'in', refreshSession: store.refresh };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
