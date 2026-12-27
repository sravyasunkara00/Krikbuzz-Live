import TeamBadge from './TeamBadge.jsx';
import { teams } from '../data/matches.js';

export default function TeamRows({ sides }) {
  return sides.map(({ team, score, overs }) => (
    <div key={team} className="flex items-center gap-3 py-1.5">
      <TeamBadge code={team} />
      <span className="flex-1 font-semibold">{teams[team].name}</span>
      {score && (
        <span className="tabular-nums">
          <b className="text-lg">{score}</b> <span className="text-sm opacity-60">({overs})</span>
        </span>
      )}
    </div>
  ));
}
