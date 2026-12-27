import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { moderate } from './moderationService.js';

export const MAX_LENGTH = 500;

// Keyed by user, so reconnecting or changing network does not reset it. One server only.
const recent = new Map();
function checkRate(userId) {
  const now = Date.now();
  const times = (recent.get(userId) ?? []).filter((t) => now - t < 10_000);
  if (times.length >= 5) throw new HttpError(429, 'You are sending messages too quickly. Wait a few seconds');
  recent.set(userId, [...times, now]);
  if (recent.size > 10_000) recent.clear();
}

const view = ({ id, message, createdAt, clientId, user }) => ({ id, username: user.username, message, createdAt, clientId });
const include = { user: { select: { username: true } } };

async function requireMatch(matchId) {
  if (!(await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } }))) throw new HttpError(404, 'Match not found');
}

function readBody(body) {
  const { message, clientId } = body ?? {};
  if (typeof message !== 'string') throw new HttpError(400, 'Message must be text');
  if (typeof clientId !== 'string' || !/^[a-z0-9-]{8,64}$/i.test(clientId)) throw new HttpError(400, 'Invalid client ID');
  const text = message.trim();
  if (!text) throw new HttpError(400, 'Message cannot be empty');
  if ([...text].length > MAX_LENGTH) throw new HttpError(400, `Message cannot be longer than ${MAX_LENGTH} characters`);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) throw new HttpError(400, 'Message contains invalid characters');
  return { text, clientId };
}

export async function sendMessage(userId, matchId, body, check = moderate) {
  const { text, clientId } = readBody(body);
  await requireMatch(matchId);

  const key = { userId_clientId: { userId, clientId } };
  const sent = await prisma.chatMessage.findUnique({ where: key, include });
  if (sent) return { duplicate: true, message: view(sent) };

  checkRate(userId);
  let verdict;
  try {
    verdict = await check(text);
  } catch {
    throw new HttpError(503, 'Messages cannot be checked right now. Please try again');
  }
  if (!verdict.ok) throw new HttpError(422, verdict.reason);

  try {
    const message = await prisma.$transaction(async (tx) => {
      // Uses the existing match event stream, which gives ordering, replay and match-only delivery.
      const { lastSequence } = await tx.match.update({ where: { id: matchId }, data: { lastSequence: { increment: 1 } } });
      const saved = view(await tx.chatMessage.create({ data: { matchId, userId, clientId, message: text }, include }));
      await tx.matchEvent.create({ data: { matchId, sequence: lastSequence, type: 'CHAT_MESSAGE', payload: saved } });
      await tx.$executeRaw`SELECT pg_notify('match_events', ${matchId})`;
      return saved;
    });
    return { duplicate: false, message };
  } catch (error) {
    if (error.code !== 'P2002') throw error; // the same message arrived twice at once
    return { duplicate: true, message: view(await prisma.chatMessage.findUnique({ where: key, include })) };
  }
}

// Newest page first from the database, returned oldest first for display.
export async function listMessages(matchId, { cursor, limit }) {
  await requireMatch(matchId);
  const rows = await prisma.chatMessage.findMany({
    where: { matchId, ...(cursor && { id: { lt: cursor } }) },
    orderBy: { id: 'desc' }, take: limit + 1, include,
  });
  const page = rows.slice(0, limit);
  return { data: page.map(view).reverse(), meta: { nextCursor: rows.length > limit ? page.at(-1).id : null } };
}
