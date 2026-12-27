// The only way to change a live match. Never called with data sent by a browser.
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errors.js';
import { overs } from '../services/matchService.js';
import { LIMITS, decide, inningsOver, overStarted } from './rules.js';
import { buildLive, liveInclude } from '../services/liveState.js';
import { bandOf, settleOver, voidUnsettled } from '../services/evaluationService.js';
import { standings } from '../services/leaderboardService.js';

const fail = (message, status = 409) => { throw new HttpError(status, message); };

// Updating lastSequence first locks the match row, so writers to one match run one at a time.
const lock = (tx, id) => tx.match.update({ where: { id }, data: { lastSequence: { increment: 1 } } });

async function emit(tx, matchId, first, events, requestId) {
  await tx.match.update({ where: { id: matchId }, data: { lastSequence: first + events.length - 1 } });
  await tx.matchEvent.createMany({
    data: events.map(([type, payload], i) => ({ matchId, type, payload, sequence: first + i, requestId: i ? null : requestId })),
  });
  // PostgreSQL delivers this only after the transaction commits.
  await tx.$executeRaw`SELECT pg_notify('match_events', ${matchId})`;
}

// The SCORE_UPDATE payload, read back after the changes in this transaction.
async function snapshot(tx, matchId) {
  const match = await tx.match.findUnique({ where: { id: matchId }, include: liveInclude });
  const inn = match.innings.at(-1);
  return { team: inn.team.code, totalScore: inn.runs, wickets: inn.wickets, overs: overs(inn.balls), note: match.note, live: buildLive(match) };
}

const loadInnings = (tx, matchId) => tx.innings.findMany({
  where: { matchId }, orderBy: { number: 'asc' },
  include: { team: true, batting: { orderBy: { position: 'asc' } }, bowling: { orderBy: { position: 'asc' } }, deliveries: { orderBy: { sequence: 'desc' } } },
});

function checkScorable(match) {
  if (match.status !== 'LIVE') fail('Match is not live');
  if (!LIMITS[match.format]) fail('Live scoring supports T20 and ODI only');
}

async function liveMatch(tx, matchId) {
  const match = await lock(tx, matchId);
  checkScorable(match);
  return match;
}

const fielders = (tx, matchId, battingTeamId) => tx.matchPlayer.findMany({
  where: { matchId, player: { teamId: { not: battingTeamId } }, role: { in: ['Bowler', 'All-rounder'] } },
  include: { player: true }, orderBy: { position: 'desc' },
});

// Checks the chosen bowler, or picks the one with the fewest balls who is allowed to bowl.
async function pickBowler(tx, matchId, inn, format, wanted) {
  const bowled = (id) => inn.bowling.find((b) => b.playerId === id)?.balls ?? 0;
  const midOver = overStarted(inn);
  const current = midOver && (inn.bowlerId ?? inn.bowling.find((b) => b.balls % 6)?.playerId);
  if (current) return current;
  const previous = inn.deliveries[0]?.bowlerId;
  const allowed = (await fielders(tx, matchId, inn.teamId))
    .filter((p) => p.playerId !== previous && bowled(p.playerId) < LIMITS[format].bowler)
    .sort((a, b) => bowled(a.playerId) - bowled(b.playerId));
  if (wanted) return allowed.find((p) => p.playerId === wanted)?.playerId ?? fail('That player cannot bowl this over');
  return allowed[0]?.playerId ?? fail('No bowler is available');
}

export async function recordBall(matchId, { kind = 'run', runs = 0, text, requestId }) {
  if (!['run', 'wide', 'wicket'].includes(kind)) fail('Invalid ball kind', 400);
  if (!Number.isInteger(runs) || runs < 0 || runs > 6) fail('Runs must be 0 to 6', 400);
  if (!text?.trim() || text.length > 300) fail('Commentary must be 1 to 300 characters', 400);
  const wide = kind === 'wide';
  const out = kind === 'wicket';
  const scored = wide ? 1 : out ? 0 : runs;

  return prisma.$transaction(async (tx) => {
    const match = await lock(tx, matchId); // lock first, so a simultaneous retry waits here
    if (requestId && (await tx.matchEvent.findUnique({ where: { requestId } }))) {
      await tx.match.update({ where: { id: matchId }, data: { lastSequence: match.lastSequence - 1 } });
      return { duplicate: true };
    }
    checkScorable(match);
    const all = await loadInnings(tx, matchId);
    const inn = all.at(-1) ?? fail('Start an innings first');
    if (inningsOver(inn, match.format)) fail('Innings is over');

    const notOut = inn.batting.filter((b) => b.dismissal === 'not out').map((b) => b.playerId);
    let striker = notOut.includes(inn.strikerId) ? inn.strikerId : notOut[0];
    let other = notOut.find((id) => id !== striker) ?? null;
    if (!striker) fail('No batter is at the crease');
    let bowlerId = await pickBowler(tx, matchId, inn, match.format, inn.bowlerId);

    const legal = wide ? 0 : 1;
    const total = inn.runs + scored;
    const wickets = inn.wickets + (out ? 1 : 0);
    const balls = inn.balls + legal;
    const overNumber = Math.floor(inn.balls / 6);
    const over = `${overNumber}.${(inn.balls % 6) + 1}`;
    const type = out ? 'wicket' : wide ? 'wide' : '';
    const overDone = legal === 1 && balls % 6 === 0;

    const delivery = await tx.ballDelivery.create({ data: { inningsId: inn.id, sequence: (inn.deliveries[0]?.sequence ?? -1) + 1, ball: over, runs: wide ? 0 : scored, type, text, bowlerId } });

    // A maiden needs six legal balls on record with nothing charged to the bowler.
    const thisOver = [...inn.deliveries.filter((d) => d.ball.startsWith(`${overNumber}.`)), { runs: wide ? 0 : scored, type }];
    const maiden = overDone && thisOver.filter((d) => d.type !== 'wide').length === 6 &&
      thisOver.every((d) => d.type !== 'wide' && (d.type === 'leg bye' || d.runs === 0));
    const figures = { balls: legal, runs: scored, wickets: out ? 1 : 0, maidens: maiden ? 1 : 0 };
    await tx.bowlingScore.upsert({
      where: { inningsId_playerId: { inningsId: inn.id, playerId: bowlerId } },
      create: { inningsId: inn.id, playerId: bowlerId, position: inn.bowling.length, ...figures },
      update: Object.fromEntries(Object.entries(figures).map(([k, v]) => [k, { increment: v }])),
    });

    if (!wide) {
      const bowler = await tx.player.findUnique({ where: { id: bowlerId } });
      await tx.battingScore.update({
        where: { inningsId_playerId: { inningsId: inn.id, playerId: striker } },
        data: { balls: { increment: 1 }, runs: { increment: scored }, fours: { increment: scored === 4 ? 1 : 0 }, sixes: { increment: scored === 6 ? 1 : 0 }, ...(out && { dismissal: `b ${bowler.name}` }) },
      });
    }
    if (out) {
      await tx.fallOfWicket.create({ data: { inningsId: inn.id, wicket: wickets, score: total, over } });
      const next = wickets < 10 && await tx.matchPlayer.findFirst({
        where: { matchId, player: { teamId: inn.teamId }, playerId: { notIn: inn.batting.map((b) => b.playerId) } },
        orderBy: { position: 'asc' },
      });
      if (next) await tx.battingScore.create({ data: { inningsId: inn.id, playerId: next.playerId, position: inn.batting.length, dismissal: 'not out', runs: 0, balls: 0, fours: 0, sixes: 0 } });
      striker = next ? next.playerId : null;
    }

    // Odd runs cross the batters; the end of an over swaps them again.
    if (!wide && scored % 2) [striker, other] = [other, striker];
    if (overDone) { [striker, other] = [other, striker]; bowlerId = null; }

    const state = { runs: total, wickets, balls };
    await tx.innings.update({ where: { id: inn.id }, data: { ...state, wides: { increment: wide ? 1 : 0 }, strikerId: striker, nonStrikerId: other, bowlerId } });

    const now = { ...inn, ...state };
    const result = inn.number === 2 ? decide(all[0], now, match.format) : null;
    // Prediction events carry totals only; each user fetches their own result.
    const predictionEvents = [];
    const slot = { matchId, inningsNumber: inn.number, over: overNumber + 1 };
    const publicSlot = { inningsNumber: slot.inningsNumber, over: slot.over };
    if (!overStarted(inn)) {
      const count = await tx.prediction.count({ where: slot });
      if (count) predictionEvents.push(['PREDICTIONS_LOCKED', { ...publicSlot, count }]);
    }
    // Same transaction as the ball: both are saved, or neither is.
    if (overDone) {
      const overRuns = thisOver.reduce((total, d) => total + d.runs + (d.type === 'wide' ? 1 : 0), 0);
      const evaluated = await settleOver(tx, { ...slot, runs: overRuns });
      if (evaluated) {
        const done = { ...publicSlot, runs: overRuns, band: bandOf(overRuns) };
        predictionEvents.push(
          ['OVER_COMPLETED', done],
          ['PREDICTIONS_EVALUATED', { ...done, count: evaluated }],
          ['LEADERBOARD_UPDATED', { match: await standings(tx, { matchId }), allTime: await standings(tx) }],
        );
      }
    }
    if (result || inningsOver(now, match.format)) {
      const { count } = await voidUnsettled(tx, { matchId, inningsNumber: inn.number });
      if (count) predictionEvents.push(['PREDICTIONS_VOIDED', { inningsNumber: inn.number, count }]);
    }

    let note = null;
    if (result) note = result.summary;
    else if (inn.number === 2) note = `${inn.team.name} need ${all[0].runs + 1 - total} runs from ${LIMITS[match.format].balls - balls} balls`;
    else if (inningsOver(now, match.format)) note = `Innings break. Target ${total + 1}`;
    await tx.match.update({ where: { id: matchId }, data: { note, ...(result && { status: 'COMPLETED' }) } });
    if (result) await tx.matchResult.create({ data: { matchId, ...result } });

    const { live, ...summary } = await snapshot(tx, matchId);
    const score = { ...summary, strikerId: striker, nonStrikerId: other, bowlerId };
    await emit(tx, matchId, match.lastSequence, [
      ['BALL_UPDATE', { over, runs: scored, kind, commentary: text, ...score }],
      ['SCORE_UPDATE', { ...score, live }],
      ['COMMENTARY_UPDATE', { id: delivery.id, innings: inn.number, ball: over, runs: wide ? 0 : scored, type, text }],
      ...(result ? [['MATCH_STATUS_UPDATE', { status: 'COMPLETED', result: result.summary }]] : []),
      ...predictionEvents,
    ], requestId);
    return { duplicate: false, over, ...score, live };
  });
}

// Starts innings 1 (give the batting team code) or innings 2.
export async function startInnings(matchId, teamCode) {
  return prisma.$transaction(async (tx) => {
    const match = await liveMatch(tx, matchId);
    const all = await loadInnings(tx, matchId);
    if (all.length >= 2) fail('Both innings have already started');
    if (all[0] && !inningsOver(all[0], match.format)) fail('The first innings is not finished');
    const sides = await tx.matchTeam.findMany({ where: { matchId }, include: { team: true } });
    const batting = sides.find((s) => (all[0] ? s.teamId !== all[0].teamId : s.team.code === teamCode)) ?? fail('Give the batting team code', 400);

    // Upcoming sample matches have no XI yet, so copy each side's last known one.
    for (const { teamId } of sides) {
      if (await tx.matchPlayer.count({ where: { matchId, player: { teamId } } })) continue;
      const known = await tx.matchPlayer.findMany({ where: { player: { teamId } }, distinct: ['playerId'] });
      if (known.length < 11) fail('No playing XI is available for one of the teams');
      await tx.matchPlayer.createMany({ data: known.slice(0, 11).map((p) => ({ ...p, matchId })) });
    }

    const openers = await tx.matchPlayer.findMany({ where: { matchId, player: { teamId: batting.teamId } }, orderBy: { position: 'asc' }, take: 2 });
    const inn = await tx.innings.create({ data: {
      matchId, teamId: batting.teamId, number: all.length + 1, runs: 0, wickets: 0, balls: 0,
      strikerId: openers[0].playerId, nonStrikerId: openers[1].playerId,
      batting: { create: openers.map((p, position) => ({ playerId: p.playerId, position, dismissal: 'not out', runs: 0, balls: 0, fours: 0, sixes: 0 })) },
    } });
    const note = all[0] ? `${batting.team.name} need ${all[0].runs + 1} runs from ${LIMITS[match.format].balls} balls` : null;
    await tx.match.update({ where: { id: matchId }, data: { note } });
    const payload = await snapshot(tx, matchId);
    await emit(tx, matchId, match.lastSequence, [['SCORE_UPDATE', { ...payload, strikerId: inn.strikerId, nonStrikerId: inn.nonStrikerId, bowlerId: null }]]);
  });
}

export async function setBowler(matchId, name) {
  return prisma.$transaction(async (tx) => {
    const match = await liveMatch(tx, matchId);
    const inn = (await loadInnings(tx, matchId)).at(-1) ?? fail('Start an innings first');
    if (overStarted(inn)) fail('The bowler can only change between overs');
    const player = (await fielders(tx, matchId, inn.teamId)).find((p) => p.player.name === name) ?? fail('Bowler not found in the fielding side', 404);
    const bowlerId = await pickBowler(tx, matchId, inn, match.format, player.playerId);
    await tx.innings.update({ where: { id: inn.id }, data: { bowlerId } });
    await emit(tx, matchId, match.lastSequence, [['SCORE_UPDATE', await snapshot(tx, matchId)]]);
  });
}

export async function setStatus(matchId, status) {
  if (!['LIVE', 'UPCOMING', 'COMPLETED'].includes(status)) fail('Invalid status', 400);
  return prisma.$transaction(async (tx) => {
    const match = await lock(tx, matchId);
    let result;
    let voided = 0;
    if (status === 'COMPLETED') {
      const [first, second] = await loadInnings(tx, matchId);
      const stored = await tx.matchResult.findUnique({ where: { matchId } });
      result = stored ?? (second && LIMITS[match.format] && decide(first, second, match.format)) ?? { winnerId: null, summary: 'No result' };
      voided = (await voidUnsettled(tx, { matchId })).count;
      if (!stored) await tx.matchResult.create({ data: { matchId, winnerId: result.winnerId, summary: result.summary } });
    } else {
      await tx.matchResult.deleteMany({ where: { matchId } });
    }
    await tx.match.update({ where: { id: matchId }, data: { status } });
    await emit(tx, matchId, match.lastSequence, [
      ['MATCH_STATUS_UPDATE', { status, result: result?.summary }],
      ...(voided ? [['PREDICTIONS_VOIDED', { count: voided }]] : []),
    ]);
  });
}
