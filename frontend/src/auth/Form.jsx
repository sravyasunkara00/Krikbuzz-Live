import { useState } from 'react';
import { validate } from './rules.js';

const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:outline-2 focus:outline-emerald-500';
const types = { email: 'email', password: 'password', newPassword: 'password', confirmPassword: 'password', currentPassword: 'password' };
const autoComplete = { name: 'name', username: 'username', identifier: 'username', email: 'email', password: 'current-password', currentPassword: 'current-password', newPassword: 'new-password', confirmPassword: 'new-password' };

// One form for every account screen: labels, password toggle, checks, loading and messages.
export default function Form({ fields, submit, onSubmit, initial = {}, check = true, done }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(([key]) => [key, initial[key] ?? ''])));
  const [state, setState] = useState({});
  const [show, setShow] = useState(false);

  async function send(e) {
    e.preventDefault();
    if (state.busy) return;
    const problem = check && validate(values);
    if (problem) return setState({ error: problem });
    setState({ busy: true });
    try {
      await onSubmit(values);
      setState({ done });
      if (values.confirmPassword !== undefined) setValues(Object.fromEntries(fields.map(([key]) => [key, ''])));
    } catch (error) {
      setState({ error: error.status >= 500 ? 'Something went wrong. Please try again.' : error.message });
    }
  }

  return (
    <form onSubmit={send} noValidate className="space-y-3 text-sm">
      {fields.map(([key, label]) => (
        <label key={key} className="block font-semibold">{label}
          <input name={key} required className={`${input} mt-1 font-normal`} autoComplete={autoComplete[key]}
            type={types[key] === 'password' && show ? 'text' : types[key] ?? 'text'}
            value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} />
        </label>
      ))}
      {fields.some(([key]) => types[key] === 'password') && (
        <label className="flex items-center gap-2"><input type="checkbox" checked={show} onChange={() => setShow(!show)} /> Show password</label>
      )}
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-red-700">{state.error}</p>}
      {state.done && <p role="status" className="rounded-lg bg-emerald-50 p-2 text-emerald-800">{state.done}</p>}
      <button disabled={state.busy} className="w-full rounded-lg bg-emerald-500 px-4 py-2 font-bold text-slate-900 disabled:opacity-50">
        {state.busy ? 'Please wait...' : submit}
      </button>
    </form>
  );
}
