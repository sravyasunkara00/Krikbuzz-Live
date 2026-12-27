export const LIMITS = { T20: { balls: 120, bowler: 24 }, ODI: { balls: 300, bowler: 60 } };

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const inningsOver = (inn, format) => inn.wickets >= 10 || inn.balls >= LIMITS[format].balls;

// True once the current over has any delivery. A wide counts, although it is not a legal ball.
// `deliveries` are newest first.
export const overStarted = (inn) =>
  inn.balls % 6 !== 0 || Boolean(inn.deliveries[0]?.ball.startsWith(`${inn.balls / 6}.`));

// Result of a two-innings limited-overs match, or null while it is still going.
export function decide(first, second, format) {
  if (second.runs > first.runs) {
    return { winnerId: second.teamId, summary: `${second.team.name} won by ${plural(10 - second.wickets, 'wicket')}` };
  }
  if (!inningsOver(second, format)) return null;
  if (second.runs === first.runs) return { winnerId: null, summary: 'Match tied' };
  return { winnerId: first.teamId, summary: `${first.team.name} won by ${plural(first.runs - second.runs, 'run')}` };
}
