import { useCallback, useEffect, useState } from 'react';
import AuthForm from './AuthForm.jsx';
import PickCard from './PickCard.jsx';
import History from './History.jsx';
import Leaderboard from './Leaderboard.jsx';
import { Loading, ErrorState } from '../Status.jsx';
import { useData } from '../../hooks/useData.js';
import { useSession } from '../../hooks/useSession.js';
import { get, request } from '../../lib/api.js';

const show = ({ data, error, retry }, render) => (data ? render(data) : error ? <ErrorState onRetry={retry} /> : <Loading />);

// Explains, before login, why a match cannot be predicted right now.
function unavailable(match) {
  if (match.format === 'Test') return 'Predictions are for T20 and ODI matches only.';
  if (match.status === 'upcoming') return 'The match has not started, so predictions are not open yet.';
  if (match.status === 'result') return 'The match has finished, so predictions are closed.';
  return null;
}

export default function PredictPanel({ matchId, match = {}, ticks = {}, connection }) {
  const { session, signIn, logout } = useSession();
  const signedIn = Boolean(session);
  const [scope, setScope] = useState('match');
  const [page, setPage] = useState(1);

  const loadPick = useCallback(async (signal) => (signedIn ? get(`/predictions/${matchId}`, signal) : null), [matchId, signedIn]);
  const loadHistory = useCallback(async (signal) => (signedIn ? request(`/predictions/${matchId}/history?limit=10&page=${page}`, { signal }) : null), [matchId, signedIn, page]);
  const loadBoard = useCallback(async (signal) => {
    const [top, me] = await Promise.all([
      get(scope === 'match' ? `/leaderboard/${matchId}` : '/leaderboard', signal),
      signedIn ? get(`/leaderboard/me${scope === 'match' ? `?matchId=${matchId}` : ''}`, signal) : null,
    ]);
    return { top, me };
  }, [matchId, signedIn, scope]);

  const pick = useData(loadPick, ticks.score);
  const history = useData(loadHistory, ticks.score);
  const board = useData(loadBoard, ticks.board);

  const expired = [pick, history, board].some((part) => part.error?.status === 401);
  useEffect(() => { if (expired) logout(); }, [expired]);

  async function submit(category) {
    const { inningsNumber, over } = pick.data.window;
    try {
      await request('/predictions', { method: pick.data.prediction ? 'PUT' : 'POST', body: { matchId, inningsNumber, over, category } });
    } finally {
      pick.retry();
      history.retry();
      board.retry();
    }
  }

  return (
    <div className="space-y-4">
      {session ? (
        <>
          <p className="text-sm">Logged in as <b>{session.user.username}</b> <button onClick={logout} className="ml-2 underline">Log out</button></p>
          {show(pick, (data) => <PickCard key={`${data.window.inningsNumber}-${data.window.over}`} {...data} onSubmit={submit} />)}
          {show(history, ({ data, meta }) => (
            <>
              <History rows={data} />
              {meta.total > meta.limit && (
                <p className="flex gap-4 text-sm font-bold">
                  <button disabled={page === 1} onClick={() => setPage(page - 1)} className="disabled:opacity-40">Newer</button>
                  <button disabled={page * meta.limit >= meta.total} onClick={() => setPage(page + 1)} className="disabled:opacity-40">Older</button>
                </p>
              )}
            </>
          ))}
        </>
      ) : (
        <>
          {unavailable(match) && <p className="text-sm text-slate-600">{unavailable(match)} Log in to see your history.</p>}
          <AuthForm onSubmit={signIn} />
        </>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <h3 className="mr-auto text-base font-bold">Leaderboard</h3>
        <span className="text-slate-500">{connection === 'live' ? '● Updates live' : 'Not updating live'}</span>
        {[['match', 'This match'], ['all', 'All time']].map(([value, label]) => (
          <button key={value} aria-pressed={scope === value} onClick={() => setScope(value)} className={`rounded-lg px-3 py-1.5 font-bold ${scope === value ? 'bg-emerald-500' : 'bg-white'}`}>{label}</button>
        ))}
      </div>
      {show(board, ({ top, me }) => <Leaderboard top={top} me={me} username={session?.user.username} />)}
    </div>
  );
}
