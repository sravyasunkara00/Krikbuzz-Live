import { HttpError } from './errors.js';

const origin = process.env.CORS_ORIGIN || 'http://localhost:5173';

export function cors(req, res, next) {
  const requestOrigin = req.get('Origin');

  res.set('Vary', 'Origin');

  if (requestOrigin && requestOrigin !== origin) {
    return next(new HttpError(403, 'Request blocked'));
  }

  if (requestOrigin === origin) {
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-CSRF',
    });
  }

  if (req.method === 'OPTIONS') return res.sendStatus(204);

  next();
}
