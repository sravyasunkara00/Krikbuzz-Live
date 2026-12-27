import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errors.js';

export const SESSION_MS = 7 * 24 * 60 * 60_000;
// Compared when an account does not exist, so both failures take similar time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32 || value.startsWith('replace-with')) {
    throw new Error('Set JWT_SECRET in backend/.env to a random string of 32 or more characters');
  }
  return value;
}

export function readUsername(value) {
  if (typeof value !== 'string' || !/^[a-z0-9_]{3,20}$/i.test(value)) throw new HttpError(400, 'Username must be 3 to 20 letters, numbers or underscores');
  return value.toLowerCase();
}
export function readEmail(value) {
  if (typeof value !== 'string' || value.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value.trim())) throw new HttpError(400, 'Enter a valid email address');
  return value.trim().toLowerCase();
}
export function readName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (name.length < 2 || name.length > 60 || /[<>\u0000-\u001f]/.test(name)) throw new HttpError(400, 'Name must be 2 to 60 characters');
  return name;
}
export function readPassword(value) {
  // bcrypt ignores everything after 72 bytes.
  if (typeof value !== 'string' || value.length < 8 || Buffer.byteLength(value) > 72) throw new HttpError(400, 'Password must be 8 to 72 characters');
  return value;
}
export const hashPassword = (password) => bcrypt.hash(password, 12);
export const checkPassword = (password, hash) => bcrypt.compare(password, hash ?? DUMMY_HASH);

export const profile = ({ id, username, name, email, avatar, createdAt }) => ({ id, username, name, email, avatar, createdAt });

async function startSession({ id, username }) {
  const sid = randomUUID();
  const key = secret();
  await prisma.session.deleteMany({ where: { userId: id, expiresAt: { lt: new Date() } } });
  await prisma.session.create({ data: { id: sid, userId: id, expiresAt: new Date(Date.now() + SESSION_MS) } });
  return { token: jwt.sign({ sid }, key, { subject: String(id), expiresIn: '7d', algorithm: 'HS256' }), user: { id, username } };
}

export async function register(body) {
  const { confirmPassword, name, email } = body ?? {};
  const username = readUsername(body?.username);
  const password = readPassword(body?.password);
  // name, email and confirmPassword become required when the new screens arrive.
  if (confirmPassword !== undefined && confirmPassword !== password) throw new HttpError(400, 'Passwords do not match');
  const data = { username, ...(name !== undefined && { name: readName(name) }), ...(email !== undefined && { email: readEmail(email) }) };
  secret();
  try {
    return await startSession(await prisma.user.create({ data: { ...data, passwordHash: await hashPassword(password) } }));
  } catch (error) {
    if (error.code === 'P2002') throw new HttpError(409, data.email ? 'That username or email is already registered' : 'Username is already taken');
    throw error;
  }
}

// Five wrong passwords lock that account name for 15 minutes (one server, in memory).
const failures = new Map();

export async function login(body) {
  // Older accounts have no email, so a username still works.
  const identifier = body?.email ?? body?.username;
  if (typeof identifier !== 'string' || identifier.length > 254) throw new HttpError(400, 'Enter your email or username');
  const password = readPassword(body?.password);
  const key = identifier.trim().toLowerCase();
  const entry = failures.get(key);
  if (entry?.count >= 5 && Date.now() < entry.until) throw new HttpError(429, 'Too many failed attempts. Try again in 15 minutes');
  const user = await prisma.user.findUnique({ where: key.includes('@') ? { email: key } : { username: key } });
  if (!(await checkPassword(password, user?.passwordHash)) || !user) {
    if (failures.size > 10_000) failures.clear();
    failures.set(key, { count: entry && Date.now() < entry.until ? entry.count + 1 : 1, until: Date.now() + 15 * 60_000 });
    throw new HttpError(401, 'Wrong email/username or password');
  }
  failures.delete(key);
  return startSession(user);
}

// The token must be valid AND its session must still exist, so logout really ends it.
export async function sessionFromToken(token) {
  const key = secret();
  let claims;
  try {
    claims = jwt.verify(token, key, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Please log in again');
  }
  const session = typeof claims.sid === 'string' && (await prisma.session.findUnique({ where: { id: claims.sid }, include: { user: true } }));
  if (!session || session.expiresAt < new Date() || session.userId !== Number(claims.sub)) throw new HttpError(401, 'Please log in again');
  return { id: session.id, user: session.user };
}
