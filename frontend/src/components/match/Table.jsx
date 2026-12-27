export default function Table({ title, head, rows }) {
  return (
    <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <h3 className="mb-1 font-bold text-[#0b1f3a]">{title}</h3>
      <table className="w-full text-sm">
        <thead className="text-slate-500">
          <tr>{head.map((h, i) => <th key={h} className={`px-1.5 py-1 ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, r) => (
            <tr key={r}>{row.map((cell, i) => <td key={i} className={`px-1.5 py-1.5 ${i ? 'text-right tabular-nums' : ''}`}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
