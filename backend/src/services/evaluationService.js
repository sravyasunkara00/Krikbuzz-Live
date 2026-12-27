// Scores predictions. Always called inside the scoring engine's transaction.
export const BANDS = ['ZERO_TO_FIVE', 'SIX_TO_TEN', 'ELEVEN_TO_FIFTEEN', 'SIXTEEN_PLUS'];

export const bandOf = (runs) => BANDS[runs <= 5 ? 0 : runs <= 10 ? 1 : runs <= 15 ? 2 : 3];

// Exact band 10, a neighbouring band 3, anything else 0.
export function pointsFor(predicted, runs) {
  const distance = Math.abs(BANDS.indexOf(predicted) - BANDS.indexOf(bandOf(runs)));
  return distance === 0 ? 10 : distance === 1 ? 3 : 0;
}

// Only unevaluated rows are touched, so an over can never be scored twice.
export async function settleOver(tx, { matchId, inningsNumber, over, runs }) {
  let count = 0;
  for (const category of BANDS) {
    const updated = await tx.prediction.updateMany({
      where: { matchId, inningsNumber, over, category, evaluatedAt: null },
      data: { actualRuns: runs, points: pointsFor(category, runs), evaluatedAt: new Date() },
    });
    count += updated.count;
  }
  return count;
}

// Void: evaluated with no points. Used when an over can never be completed.
export const voidUnsettled = (tx, where) =>
  tx.prediction.updateMany({ where: { ...where, evaluatedAt: null }, data: { evaluatedAt: new Date() } });
