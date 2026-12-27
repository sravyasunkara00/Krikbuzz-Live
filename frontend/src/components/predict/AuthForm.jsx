import { useState } from 'react';

const input = 'w-full rounded-lg border border-slate-300 px-3 py-2';

export default function AuthForm({ onSubmit, title = 'Log in to predict' }) {
  const [form, setForm] = useState({ username: '', password: '' });
  const [status, setStatus] = useState({});

  async function send(mode) {
    setStatus({ busy: true });
    try {
      await onSubmit(mode, form);
    } catch (error) {
      setStatus({ error: error.message });
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); send('login'); }} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
      <h3 className="font-bold">{title}</h3>
      {['username', 'password'].map((name) => (
        <label key={name} className="block capitalize">{name}
          <input className={input} type={name === 'password' ? 'password' : 'text'} autoComplete={name === 'password' ? 'current-password' : 'username'}
            value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} required />
        </label>
      ))}
      {status.error && <p role="alert" className="text-red-700">{status.error}</p>}
      <button disabled={status.busy} className="rounded-lg bg-emerald-500 px-4 py-2 font-bold disabled:opacity-50">Log in</button>
      <button type="button" disabled={status.busy} onClick={() => send('register')} className="ml-3 font-bold underline">Create account</button>
    </form>
  );
}
