import LiveTag from './LiveTag.jsx';
import TeamRows from './TeamRows.jsx';

export default function MatchCard({ match }) {
  return (
    <a href={`#/match/${match.id}`} className="block hover:border-emerald-500 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2 text-sm text-slate-500">
        <span>{match.format}, {match.venue}</span>
        {match.status === 'live' && <LiveTag />}
      </div>
      <TeamRows sides={match.sides} />
      <p className="mt-2 border-t border-slate-100 pt-2 text-sm font-semibold text-emerald-700">
        {match.note || match.when}
      </p>
    </a>
  );
}
