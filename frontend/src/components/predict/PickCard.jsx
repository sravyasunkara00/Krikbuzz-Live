import { useState } from 'react';
import { BANDS } from './labels.js';

export default function PickCard({ window, prediction, onSubmit }) {
  const [choice, setChoice] = useState(prediction?.category);
  const [status, setStatus] = useState({});
  const selected = choice ?? prediction?.category;

  async function submit() {
    setStatus({ busy: true });
    try {
      await onSubmit(selected);
      setStatus({ done: 'Prediction saved' });
    } catch (error) {
      setStatus({ error: error.message });
    }
  }

  if (!window.open) return <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm">{window.reason}.</p>;
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="font-bold">Innings {window.inningsNumber}, over {window.over}: how many runs?</h3>
      <p className="text-sm text-emerald-700">Open. Locks at the first delivery of this over.</p>
      <div className="my-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {Object.entries(BANDS).map(([value, label]) => (
          <button key={value} aria-pressed={selected === value} onClick={() => setChoice(value)}
            className={`rounded-xl border-2 p-3 font-bold ${selected === value ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200'}`}>
            {label}
          </button>
        ))}
      </div>
      <button onClick={submit} disabled={!selected || status.busy || selected === prediction?.category} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold disabled:opacity-50">
        {prediction ? 'Change prediction' : 'Submit prediction'}
      </button>
      {prediction && <p className="mt-2 text-sm">Your pick: <b>{BANDS[prediction.category]}</b></p>}
      <p role="status" className={`mt-1 text-sm ${status.error ? 'text-red-700' : 'text-slate-500'}`}>{status.error || status.done}</p>
    </section>
  );
}
