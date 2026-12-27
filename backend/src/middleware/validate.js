import { HttpError } from './errors.js';

export const validId = (pattern) => (req, res, next, id) =>
  next(pattern.test(id) ? undefined : new HttpError(400, 'Invalid ID'));

export function readPage(query) {
  const read = (value, fallback, max) => {
    if (value === undefined) return fallback;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > max) throw new HttpError(400, 'Invalid pagination value');
    return n;
  };
  return { page: read(query.page, 1, 10000), limit: read(query.limit, 20, 50) };
}
