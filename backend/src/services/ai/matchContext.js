// Facts for one match, read from the database. All arithmetic happens here, not in the AI.
import { getCommentary, getMatch, getScorecard } from '../matchService.js';
import { LIMITS } from '../../realtime/rules.js';
import { overs } from '../liveState.js';

const top = (rows, score) => rows.reduce((best, row) => (!best || score(row) > score(best) ? row : best), null);

function overSummaries(balls) {
  const list = [];
  for (const b of [...balls].reverse()) {
    const over = Number(b.ball.split('.')[0]) + 1;
    let last = list.at(-1);
    if (!last || last.over !== over || last.innings !== b.innings) list.push((last = { innings: b.innings, over, runs: 0, wickets: 0, legalBallsRecorded: 0 }));
    last.runs += b.runs + (b.type === 'wide' ? 1 : 0);
    last.wickets += b.type === 'wicket' ? 1 : 0;
    last.legalBallsRecorded += b.type === 'wide' ? 0 : 1;
  }
  return list;
}

export async function buildContext(matchId) {
  const match = await getMatch(matchId); // throws 404
  const [card, { data: balls }] = await Promise.all([getScorecard(matchId), getCommentary(matchId, { page: 1, limit: 30 })]);
  const { live } = match;
  const current = card.at(-1);

  const innings = card.map((i) => {
    const batter = top(i.batting, (b) => b.runs);
    const bowler = top(i.bowling, (b) => b.wickets * 1000 - b.runs);
    return {
      number: i.number, team: i.team, score: i.score, overs: i.overs, wickets: i.fow.length || Number(i.score.split('/')[1] ?? 10),
      topScorer: batter && { name: batter.name, runs: batter.runs, balls: batter.balls },
      bestBowler: bowler && { name: bowler.name, overs: bowler.overs, runs: bowler.runs, wickets: bowler.wickets },
    };
  });

  const limit = LIMITS[match.format];
  const bowled = current ? Number(current.overs.split('.')[0]) * 6 + Number(current.overs.split('.')[1] ?? 0) : 0;
  const lastWicket = current?.fow.at(-1)?.[0] ?? 0;

  return {
    format: match.format, status: match.status, venue: match.venue, result: match.status === 'COMPLETED' ? match.note : null,
    teams: match.sides.map((s) => ({ code: s.team, name: s.name, score: s.score ?? null, overs: s.overs ?? null })),
    live: live && { ...live, oversRemaining: live.ballsRemaining === null ? null : overs(live.ballsRemaining) },
    currentPartnershipRuns: live && current ? Number(current.score.split('/')[0]) - lastWicket : null,
    inningsOversLimit: limit ? limit.balls / 6 : null,
    currentInningsBallsBowled: bowled,
    innings,
    recentOvers: overSummaries(balls).slice(-4),
    recentBalls: balls.slice(0, 12).map((b) => ({ innings: b.innings, ball: b.ball, runs: b.runs, type: b.type || 'run', note: b.text.slice(0, 120) })),
  };
}
