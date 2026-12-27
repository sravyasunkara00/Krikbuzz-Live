import { useEffect, useRef, useState } from 'react';
import Dashboard from './pages/Dashboard.jsx';
import MatchCentre from './pages/MatchCentre.jsx';
import { matchIdFromHash } from './lib/route.js';
import { AuthProvider, useAuth } from './auth/AuthContext.jsx';
import AuthScreen, { Frame } from './auth/AuthScreens.jsx';
import Profile from './auth/Profile.jsx';
import Form from './auth/Form.jsx';
import { screenFor } from './auth/rules.js';
import { request } from './lib/api.js';

function Gate() {
  const [hash, setHash] = useState(window.location.hash);
  const auth = useAuth();
  const wanted = useRef('#home'); // where to go after logging in

  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  const { screen, token } = screenFor(auth.status, hash);
  const id = matchIdFromHash(hash);
  useEffect(() => { window.scrollTo(0, 0); }, [id, screen]);
  useEffect(() => {
    if (!auth.isAuthenticated && hash && !/^#\/(login|register|forgot|reset-password)/.test(hash)) wanted.current = hash;
    if (screen === 'redirect') { window.location.hash = wanted.current; wanted.current = '#home'; }
  }, [screen, hash, auth.isAuthenticated]);

  if (screen === 'loading' || screen === 'redirect') return <Frame title="Loading..."><p role="status" className="animate-pulse text-sm">Checking your session</p></Frame>;
  if (screen === 'offline') {
    return <Frame title="Cannot reach the server"><button onClick={auth.refreshSession} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold">Try again</button></Frame>;
  }
  if (screen === 'profile') return <Profile user={auth.user} updateUser={auth.updateUser} logout={auth.logout} />;
  if (screen === 'confirm') {
    return (
      <Frame title="Confirm your email">
        <Form fields={[]} submit="Confirm email" done="Email confirmed."
          onSubmit={async () => auth.updateUser((await request('/profile/email/confirm', { method: 'POST', body: { token } })).data)} />
        <a href="#/profile" className="mt-3 block text-sm underline">Back to profile</a>
      </Frame>
    );
  }
  if (screen !== 'app') return <AuthScreen key={screen} screen={screen} token={token} login={auth.login} register={auth.register} />;
  return id === null ? <Dashboard /> : <MatchCentre key={id} id={id} />;
}

export default function App() {
  return <AuthProvider><Gate /></AuthProvider>;
}
