import Table from '../match/Table.jsx';
import { Empty } from '../Status.jsx';

export default function Leaderboard({ top, me, username }) {
  if (!top.length) return <Empty>No predictions have been made yet.</Empty>;
  const rows = me && !top.some((r) => r.username === me.username) ? [...top, me] : top;
  return (
    <Table title="Top 10" head={['Player', 'Pts', 'Picks', 'Right', 'Accuracy']}
      rows={rows.map((r) => {
        const name = <>#{r.rank} {r.username}{r.username === username && ' (you)'}</>;
        return [r.username === username ? <b className="text-emerald-700">{name}</b> : name, r.points, r.predictions, r.correct, r.accuracy === null ? '-' : `${r.accuracy}%`];
      })} />
  );
}
