import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { buildLive, liveInclude, overs } from './liveState.js';

export { overs };

const score = (i) => (i.wickets === 10 ? `${i.runs}` : `${i.runs}/${i.wickets}`);
const include = { teams: { orderBy: { side: 'asc' }, include: { team: true } }, innings: { orderBy: { number: 'asc' } }, result: true };

function toMatch(m) {
  return {
    id: m.id, format: m.format, status: m.status, venue: m.venue, startTime: m.startTime,
    note: m.result?.summary ?? m.note, toss: m.toss, officials: m.officials, sequence: m.lastSequence,
    sides: m.teams.map(({ team }) => {
      // A Test side can bat twice: show the latest innings and keep the earlier scores.
      const played = m.innings.filter((i) => i.teamId === team.id);
      const inn = played.at(-1);
      return { team: team.code, teamId: team.id, name: team.name, color: team.color, ...(inn && { score: score(inn), overs: overs(inn.balls), previous: played.slice(0, -1).map(score) }) };
    }),
  };
}

export async function listMatches(status, { page, limit }) {
  const where = status ? { status } : {};
  const [rows, total] = await Promise.all([
    prisma.match.findMany({ where, include, orderBy: [{ startTime: status === 'UPCOMING' ? 'asc' : 'desc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit }),
    prisma.match.count({ where }),
  ]);
  return { data: rows.map(toMatch), meta: { page, limit, total } };
}

async function findOr404(id, args) {
  const match = await prisma.match.findUnique({ where: { id }, ...args });
  if (!match) throw new HttpError(404, 'Match not found');
  return match;
}

export async function getMatch(id) {
  const match = await findOr404(id, { include: { ...include, players: { orderBy: { position: 'asc' }, include: { player: { include: { team: true } } } } } });
  const current = await prisma.match.findUnique({ where: { id }, include: liveInclude });
  return {
    ...toMatch(match),
    live: buildLive(current),
    players: match.players.map((p) => ({ id: p.playerId, name: p.player.name, team: p.player.team.code, role: p.role, captain: p.captain, keeper: p.keeper })),
  };
}

export async function getScorecard(id) {
  const byPosition = { orderBy: { position: 'asc' }, include: { player: true } };
  const match = await findOr404(id, { include: { innings: { orderBy: { number: 'asc' }, include: { team: true, batting: byPosition, bowling: byPosition, fallOfWickets: { orderBy: { wicket: 'asc' } } } } } });
  return match.innings.map((i) => ({
    number: i.number, team: i.team.code, score: score(i), overs: overs(i.balls),
    extras: { b: i.byes, lb: i.legByes, w: i.wides, nb: i.noBalls },
    batting: i.batting.map((p) => ({ playerId: p.playerId, name: p.player.name, out: p.dismissal, runs: p.runs, balls: p.balls, fours: p.fours, sixes: p.sixes })),
    bowling: i.bowling.map((p) => ({ playerId: p.playerId, name: p.player.name, overs: overs(p.balls), maidens: p.maidens, runs: p.runs, wickets: p.wickets })),
    fow: i.fallOfWickets.map((f) => [f.score, f.over]),
  }));
}

export async function getCommentary(id, { page, limit }) {
  await findOr404(id);
  const where = { innings: { matchId: id } };
  const [rows, total] = await Promise.all([
    prisma.ballDelivery.findMany({ where, include: { innings: { select: { number: true } } }, orderBy: [{ innings: { number: 'desc' } }, { sequence: 'desc' }], skip: (page - 1) * limit, take: limit }),
    prisma.ballDelivery.count({ where }),
  ]);
  return { data: rows.map(({ id, innings, ball, runs, type, text }) => ({ id, innings: innings.number, ball, runs, type, text })), meta: { page, limit, total } };
}
