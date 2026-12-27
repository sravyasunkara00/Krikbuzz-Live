export const toBalls = (overs) => {
  const [o, b = 0] = String(overs).split('.').map(Number);
  return o * 6 + b;
};
export const rate = (runs, balls) => (balls ? ((runs * 6) / balls).toFixed(2) : '0.00');
export const strikeRate = (runs, balls) => (balls ? ((runs * 100) / balls).toFixed(1) : '-');
export const sum = (list) => list.reduce((a, b) => a + b, 0);
export function partnerships(fow, total, wickets) {
  const marks = [0, ...fow.map(([score]) => score)];
  if (wickets < 10 && total >= marks.at(-1)) marks.push(total);
  return marks.slice(1).map((score, i) => ({ wicket: i + 1, runs: score - marks[i], unbroken: i === fow.length }));
}
