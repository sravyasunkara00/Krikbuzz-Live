import Table from './Table.jsx';
import { teams } from '../../data/matches.js';
import { partnerships, rate, strikeRate, sum, toBalls } from '../../lib/cricket.js';

export default function Scorecard({ innings }) {
  const side = innings;
  const total = Number(side.score.split('/')[0]);
  const wickets = Number(side.score.split('/')[1] ?? 10);
  const { b, lb, w, nb } = innings.extras;
  return (
    <div className="space-y-3">
      <h2 className="text-xl font-bold">{teams[innings.team].name} innings</h2>
      <Table title="Batting" head={['Batter', 'R', 'B', '4s', '6s', 'SR']}
        rows={innings.batting.map((p) => [
          <><b>{p.name}</b><div className="text-slate-500">{p.out}</div></>,
          p.runs, p.balls, p.fours, p.sixes, strikeRate(p.runs, p.balls),
        ])} />
      <p className="text-sm">
        Extras {sum([b, lb, w, nb])} (b {b}, lb {lb}, w {w}, nb {nb}). <b>Total {side.score} in {side.overs} overs</b>, run rate {rate(total, toBalls(side.overs))}.
      </p>
      <Table title="Bowling" head={['Bowler', 'O', 'M', 'R', 'W', 'Econ']}
        rows={innings.bowling.map((p) => [p.name, p.overs, p.maidens, p.runs, p.wickets, rate(p.runs, toBalls(p.overs))])} />
      <p className="text-sm"><b>Fall of wickets:</b> {innings.fow.map(([score, over], i) => `${score}/${i + 1} (${over})`).join(', ')}</p>
      <p className="text-sm"><b>Partnerships:</b> {partnerships(innings.fow, total, wickets).map((p) => `${p.wicket}: ${p.runs}${p.unbroken ? '*' : ''}`).join(', ')}</p>
    </div>
  );
}
