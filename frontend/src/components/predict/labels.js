export const BANDS = { ZERO_TO_FIVE: '0–5 runs', SIX_TO_TEN: '6–10 runs', ELEVEN_TO_FIFTEEN: '11–15 runs', SIXTEEN_PLUS: '16+ runs' };

export function outcome({ status, points }) {
  if (status === 'OPEN') return 'Open';
  if (status === 'LOCKED') return 'Locked';
  if (status === 'VOID') return 'Void';
  return points === 10 ? 'Correct' : points === 3 ? 'Close' : 'Incorrect';
}
