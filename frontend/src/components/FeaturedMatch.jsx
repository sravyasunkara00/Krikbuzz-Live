import LiveTag from './LiveTag.jsx';
import TeamRows from './TeamRows.jsx';

export default function FeaturedMatch({ match }) {
  return (
    <a href={`#/match/${match.id}`} className="block rounded-2xl bg-[#0b1f3a] p-5 text-white shadow-lg sm:p-7">
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-slate-300">
        <LiveTag /> <span>Featured {match.format}, {match.venue}</span>
      </div>
      <TeamRows sides={match.sides} />
      <p className="mt-4 text-2xl font-bold text-emerald-400">{match.note}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-300">Last six balls</span>
        {match.recent.map((ball, i) => (
          <span key={i} className={`grid h-8 w-8 place-items-center rounded-full font-bold ${ball === '4' || ball === '6' ? 'bg-emerald-500 text-slate-900' : 'bg-white/10'}`}>
            {ball}
          </span>
        ))}
      </div>
    </a>
  );
}
