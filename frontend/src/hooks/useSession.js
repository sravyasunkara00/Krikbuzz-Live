// Kept so the Predict, Chat and AI panels work unchanged, now backed by the shared session.
import { useAuth } from '../auth/AuthContext.jsx';

export function useSession() {
  const { user, login, logout } = useAuth();
  return { session: user ? { user } : null, logout: () => logout().catch(() => {}), signIn: (mode, body) => login(body) };
}
