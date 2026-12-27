import Table from '../match/Table.jsx';
import { Empty } from '../Status.jsx';
import { BANDS, outcome } from './labels.js';

export default function History({ rows }) {
  if (!rows.length) return <Empty>You have no predictions for this match yet.</Empty>;
  return (
    <Table title="Your predictions" head={['Over', 'Pick', 'Runs', 'Points', 'Result']}
      rows={rows.map((p) => [`Inn ${p.inningsNumber}, ${p.over}`, BANDS[p.category], p.actualRuns ?? '-', p.points ?? '-', outcome(p)])} />
  );
}
