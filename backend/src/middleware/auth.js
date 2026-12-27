import { HttpError } from './errors.js';
import { sessionFromToken } from '../services/authService.js';

export const COOKIE = 'krikbuzz_session';
export const readCookie = (header = '') => header.split(';').map((p) => p.trim()).find((p) => p.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

// The user always comes from the verified session, never from the request body.
export async function requireAuth(req, res, next) {
  const [scheme, bearer] = (req.get('authorization') ?? '').split(' ');
  const token = scheme === 'Bearer' && bearer ? bearer : readCookie(req.get('cookie'));
  if (!token) throw new HttpError(401, 'Login required');

  // Cookies are sent automatically, so changes need proof the request came from our pages (CSRF).
  if (token !== bearer && !['GET', 'HEAD'].includes(req.method)) {
    const origin = req.get('origin');
    if (
  req.get('x-csrf') !== '1' ||
  origin !== (process.env.CORS_ORIGIN || 'http://localhost:5173')
) {
  throw new HttpError(403, 'Request blocked');
}
  }
  const session = await sessionFromToken(token);
  req.user = session.user;
  req.sessionId = session.id;
  next();
}
