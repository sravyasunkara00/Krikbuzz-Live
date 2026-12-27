import { HttpError } from './errors.js';

// Per IP address, held in memory: enough for one server.
export function rateLimit({ max, windowMs }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 10_000) hits.clear();
    let entry = hits.get(req.ip);
    if (!entry || now > entry.reset) hits.set(req.ip, (entry = { count: 0, reset: now + windowMs }));
    if (++entry.count > max) return next(new HttpError(429, 'Too many attempts. Try again later'));
    next();
  };
}
