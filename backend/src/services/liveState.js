// Current players, run rates and target. Used by the REST API and by live events.
import { LIMITS } from '../realtime/rules.js';

export const overs = (balls) => (balls % 6 ? `${Math.floor(balls / 6)}.${balls % 6}` : `${balls / 6}`);
const perOver = (runs, balls) => (balls > 0 ? Number(((runs * 6) / balls).toFixed(2)) : 0);

export const liveInclude = {
  teams: { include: { team: true } },
  innings: {
    orderBy: { number: 'asc' },
    include: { team: true, batting: { orderBy: { position: 'asc' }, include: { player: true } }, bowling: { include: { player: true } } },
  },
};

export function buildLive({ status, format, teams, innings }) {
  const inn = innings.at(-1);
  if (status !== 'LIVE' || !inn) return null;

  const notOut = inn.batting.filter((b) => b.dismissal === 'not out');
  const striker = notOut.find((b) => b.playerId === inn.strikerId) ?? notOut[0];
  const nonStriker = notOut.find((b) => b !== striker);
  const bowler = inn.bowling.find((b) => (inn.bowlerId ? b.playerId === inn.bowlerId : b.balls % 6));
  const batter = (b) => (b ? { id: b.playerId, name: b.player.name, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes } : null);

  const limit = LIMITS[format];
  const chasing = Boolean(limit) && inn.number === 2;
  const target = chasing ? innings[0].runs + 1 : null;
  const runsNeeded = chasing ? Math.max(target - inn.runs, 0) : null;
  const ballsRemaining = limit ? limit.balls - inn.balls : null;

  return {
    innings: inn.number,
    battingTeam: inn.team.code,
    bowlingTeam: teams.find((t) => t.teamId !== inn.teamId)?.team.code ?? null,
    striker: batter(striker),
    nonStriker: batter(nonStriker),
    // A bowler chosen for a new over has no figures until the first ball.
    bowler: bowler ? { id: bowler.playerId, name: bowler.player.name, overs: overs(bowler.balls), maidens: bowler.maidens, runs: bowler.runs, wickets: bowler.wickets } : null,
    currentRunRate: perOver(inn.runs, inn.balls),
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate: chasing && runsNeeded > 0 && ballsRemaining > 0 ? perOver(runsNeeded, ballsRemaining) : null,
  };
}
