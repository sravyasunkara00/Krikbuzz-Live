import Table from './Table.jsx';
import { strikeRate, rate, toBalls } from '../../lib/cricket.js';
import { teams } from '../../data/matches.js';

export default function LivePanel({ live }) {
  const { striker, nonStriker, bowler, target } = live;
  const figures = [
    ['Current RR', live.currentRunRate.toFixed(2)],
    target && ['Target', target],
    target && ['Required RR', live.requiredRunRate?.toFixed(2) ?? '-'],
    target && ['Need', `${live.runsNeeded} off ${live.ballsRemaining}`],
  ].filter(Boolean);
  return (
    <section aria-label="Live scoreboard" className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="text-lg font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-3 md:grid-cols-2">
        <Table title={`${teams[live.battingTeam]?.name ?? live.battingTeam} at the crease`} head={['Batter', 'R', 'B', '4s', '6s', 'SR']}
          rows={[striker, nonStriker].filter(Boolean).map((p) => [
            <b>{p.name}{p.id === striker?.id && ' *'}</b>, p.runs, p.balls, p.fours, p.sixes, strikeRate(p.runs, p.balls),
          ])} />
        {bowler ? (
          <Table title="Current bowler" head={['Bowler', 'O', 'M', 'R', 'W', 'Econ']}
            rows={[[<b>{bowler.name}</b>, bowler.overs, bowler.maidens, bowler.runs, bowler.wickets, rate(bowler.runs, toBalls(bowler.overs))]]} />
        ) : (
          <p className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-500">The bowler for this over is not confirmed yet.</p>
        )}
      </div>
    </section>
  );
}
