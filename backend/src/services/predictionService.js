import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { LIMITS, inningsOver } from '../realtime/rules.js';
import { BANDS } from './evaluationService.js';

export { BANDS };

// The one over that can be predicted now: the first that has no delivery yet. Overs count from 1.
export async function predictionWindow(db, matchId) {
  const match = await db.match.findUnique({
    where: { id: matchId },
    include: { innings: { orderBy: { number: 'desc' }, take: 1 } },
  });
  if (!match) throw new HttpError(404, 'Match not found');
  const inn = match.innings[0];
  const closed = (reason) => ({ open: false, reason, inningsNumber: inn?.number ?? null, over: null });

  if (!LIMITS[match.format]) return closed('Predictions are for T20 and ODI matches only');
  if (match.status !== 'LIVE') return closed(match.status === 'UPCOMING' ? 'The match has not started' : 'The match has finished');
  if (!inn) return closed('Waiting for the innings to start');
  if (inningsOver(inn, match.format)) {
    return closed(inn.number === 1 ? 'Waiting for the second innings to start' : 'The innings has finished');
  }

  const current = Math.floor(inn.balls / 6);
  // A wide is not a legal ball but still starts the over, so check the deliveries too.
  const started = inn.balls % 6 !== 0 ||
    Boolean(await db.ballDelivery.findFirst({ where: { inningsId: inn.id, ball: { startsWith: `${current}.` } }, select: { id: true } }));
  const over = current + (started ? 2 : 1);
  if (over > LIMITS[match.format].balls / 6) return closed('No further overs in this innings');
  return { open: true, reason: null, inningsNumber: inn.number, over };
}

function statusOf(prediction, window) {
  if (prediction.evaluatedAt) return prediction.points === null ? 'VOID' : 'COMPLETED';
  const open = window.open && window.inningsNumber === prediction.inningsNumber && window.over === prediction.over;
  return open ? 'OPEN' : 'LOCKED';
}

const view = ({ id, matchId, inningsNumber, over, category, actualRuns, points, evaluatedAt }, window) =>
  ({ id, matchId, inningsNumber, over, category, actualRuns, points, status: statusOf({ inningsNumber, over, evaluatedAt, points }, window) });

const whole = (value) => Number.isInteger(value) && value > 0 && value <= 1000;

function readBody(body) {
  const { matchId, inningsNumber, over, category } = body ?? {};
  if (typeof matchId !== 'string' || !/^[a-z0-9-]{1,30}$/i.test(matchId)) throw new HttpError(400, 'Invalid match ID');
  if (!whole(inningsNumber) || !whole(over)) throw new HttpError(400, 'Innings and over must be positive whole numbers');
  if (!BANDS.includes(category)) throw new HttpError(400, `Category must be one of ${BANDS.join(', ')}`);
  return { matchId, inningsNumber, over, category };
}

// Tells viewers how many predictions exist, never who made them.
async function announce(tx, { matchId, inningsNumber, over }) {
  const { lastSequence } = await tx.match.update({ where: { id: matchId }, data: { lastSequence: { increment: 1 } } });
  const count = await tx.prediction.count({ where: { matchId, inningsNumber, over } });
  await tx.matchEvent.create({ data: { matchId, sequence: lastSequence, type: 'PREDICTION_SUBMITTED', payload: { inningsNumber, over, count } } });
  await tx.$executeRaw`SELECT pg_notify('match_events', ${matchId})`;
}

async function save(userId, body, write, isNew) {
  const { matchId, inningsNumber, over, category } = readBody(body);
  return prisma.$transaction(async (tx) => {
    // The scoring engine locks this row too, so a ball and a prediction can never overlap.
    await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${matchId} FOR UPDATE`;
    const window = await predictionWindow(tx, matchId);
    if (!window.open) throw new HttpError(409, window.reason);
    if (window.inningsNumber !== inningsNumber || window.over !== over) throw new HttpError(409, 'Predictions for that over are closed');
    const key = { userId, matchId, inningsNumber, over };
    const saved = await write(tx, key, category);
    if (isNew) await announce(tx, key);
    return view(saved, window);
  });
}

export async function createPrediction(userId, body) {
  try {
    return await save(userId, body, (tx, key, category) => tx.prediction.create({ data: { ...key, category } }), true);
  } catch (error) {
    if (error.code === 'P2002') throw new HttpError(409, 'You have already predicted this over');
    throw error;
  }
}

export async function changePrediction(userId, body) {
  try {
    return await save(userId, body, (tx, key, category) =>
      tx.prediction.update({ where: { userId_matchId_inningsNumber_over: key, evaluatedAt: null }, data: { category } }));
  } catch (error) {
    if (error.code === 'P2025') throw new HttpError(404, 'You have no prediction for this over');
    throw error;
  }
}

export async function currentPrediction(userId, matchId) {
  const window = await predictionWindow(prisma, matchId);
  const found = window.open && await prisma.prediction.findUnique({
    where: { userId_matchId_inningsNumber_over: { userId, matchId, inningsNumber: window.inningsNumber, over: window.over } },
  });
  return { window, prediction: found ? view(found, window) : null };
}

export async function history(userId, matchId, { page, limit }) {
  const window = await predictionWindow(prisma, matchId);
  const where = { userId, matchId };
  const [rows, total] = await Promise.all([
    prisma.prediction.findMany({ where, orderBy: [{ inningsNumber: 'desc' }, { over: 'desc' }], skip: (page - 1) * limit, take: limit }),
    prisma.prediction.count({ where }),
  ]);
  return { data: rows.map((row) => view(row, window)), meta: { page, limit, total } };
}
