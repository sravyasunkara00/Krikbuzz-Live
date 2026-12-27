import { teams } from '../../data/matches.js';

export default function PlayingXI({ codes, data }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {codes.map((code) => (
        <section key={code} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="font-bold">{teams[code].name}</h3>
          <ol className="divide-y divide-slate-100 text-sm">
            {data[code].map((p) => (
              <li key={p.name} className="flex justify-between gap-2 py-1.5">
                <span>{p.name}{p.captain && ' (C)'}{p.keeper && ' (WK)'}</span>
                <span className="text-slate-500">{p.role}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
