import { groupOvers } from '../../lib/overs.js';

const styles = { 4: 'bg-blue-600 text-white', 6: 'bg-emerald-600 text-white', W: 'bg-red-600 text-white', '•': 'bg-slate-200' };
const label = ({ type, runs }) =>
  type === 'wicket' ? 'W' : type === 'wide' ? 'Wd' : type === 'leg bye' ? `${runs}lb` : runs === 0 ? '•' : runs;

export default function Commentary({ items }) {
  return (
    <div className="space-y-3">
      {groupOvers(items).reverse().map((over) => (
        <section key={`${over.innings}-${over.number}`} className="rounded-xl border border-slate-200 bg-white px-3 shadow-sm">
          <h3 className="border-b border-slate-200 py-2 text-sm font-bold text-[#0b1f3a]">
            Over {over.number}: {over.runs} {over.runs === 1 ? 'run' : 'runs'}, {over.wickets} {over.wickets === 1 ? 'wicket' : 'wickets'}
            {over.legal < 6 && <span className="font-normal text-slate-500"> (from {over.legal} legal balls shown)</span>}
          </h3>
          <ol className="divide-y divide-slate-100">
            {[...over.balls].reverse().map((item, i) => (
              <li key={item.id ?? i} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="w-10 tabular-nums text-slate-500">{item.ball}</span>
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-bold ${styles[label(item)] || 'bg-amber-100'}`}>{label(item)}</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
