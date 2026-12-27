import Form from './Form.jsx';
import { request } from '../lib/api.js';

export function Frame({ title, children }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#0b1f3a] p-4">
      <div className="w-full max-w-sm">
        <p className="mb-4 text-center text-2xl font-extrabold text-white">Krikbuzz<span className="text-emerald-400"> Live</span></p>
        <section className="rounded-2xl bg-white p-6 text-slate-900 shadow-lg">
          <h1 className="mb-3 text-lg font-bold text-[#0b1f3a]">{title}</h1>
          {children}
        </section>
      </div>
    </main>
  );
}

const Links = ({ items }) => (
  <p className="mt-4 flex justify-between text-sm">
    {items.map(([href, text]) => <a key={href} href={href} className="font-bold text-emerald-700 underline">{text}</a>)}
  </p>
);
const passwords = [['password', 'New password (8 characters or more)'], ['confirmPassword', 'Confirm password']];

export default function AuthScreen({ screen, token, login, register }) {
  if (screen === 'register') {
    return (
      <Frame title="Create your account">
        <Form fields={[['name', 'Full name'], ['username', 'Username'], ['email', 'Email'], ...passwords]} submit="Register" onSubmit={register} />
        <Links items={[['#/login', 'I already have an account']]} />
      </Frame>
    );
  }
  if (screen === 'forgot') {
    return (
      <Frame title="Forgot password">
        <Form fields={[['email', 'Email']]} submit="Send reset link" done="If that email is registered, a reset link has been sent."
          onSubmit={(body) => request('/auth/forgot-password', { method: 'POST', body })} />
        <Links items={[['#/login', 'Back to log in']]} />
      </Frame>
    );
  }
  if (screen === 'reset') {
    return (
      <Frame title="Choose a new password">
        <Form fields={passwords} submit="Reset password" done="Password changed. You can now log in."
          onSubmit={(body) => request('/auth/reset-password', { method: 'POST', body: { ...body, token } })} />
        <Links items={[['#/login', 'Log in'], ['#/forgot', 'Get a new link']]} />
      </Frame>
    );
  }
  return (
    <Frame title="Log in">
      <Form fields={[['identifier', 'Email or username'], ['password', 'Password']]} submit="Log in" check={false}
        onSubmit={({ identifier, password }) => login({ [identifier.includes('@') ? 'email' : 'username']: identifier.trim(), password })} />
      <Links items={[['#/forgot', 'Forgot password?'], ['#/register', 'Create account']]} />
    </Frame>
  );
}
