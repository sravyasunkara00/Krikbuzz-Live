import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AiCommentary, Analysis, Assistant, Insights } from './AiViews.jsx';
import AuthForm from '../predict/AuthForm.jsx';
import { useSession } from '../../hooks/useSession.js';
import { createFeed } from '../../lib/aiStore.js';

const useStore = (store) => useSyncExternalStore(store.subscribe, store.getState, store.getState);

export default function AiPanel({ matchId, assistant, balls, ticks }) {
  const insights = useMemo(() => createFeed(matchId, 'insights'), [matchId]);
  const commentary = useMemo(() => createFeed(matchId, 'commentary'), [matchId]);
  const facts = useStore(insights);
  const lines = useStore(commentary);
  const chat = useStore(assistant);
  const { session, signIn, logout } = useSession();
  const [draft, setDraft] = useState('');

  // Load on opening, then after score events from the existing match socket. No AI calls here.
  const tick = ticks?.score;
  useEffect(() => {
    insights.refresh(tick ? 800 : 0);
    commentary.refresh(tick ? 800 : 0);
  }, [insights, commentary, tick]);

  const signOut = () => { assistant.reset(); logout(); };
  const check = (result) => { if (result.status === 401) signOut(); return result; };
  const ask = async (question) => {
    if (check(await assistant.ask(question, session.token)).ok && question === draft) setDraft('');
  };

  return (
    <div className="space-y-4">
      <Insights state={facts} onRetry={() => insights.refresh(0)} />
      {session ? (
        <>
          <Analysis analysis={chat.analysis} busy={chat.analysing} error={chat.analysisError} onRun={async () => check(await assistant.analyse(session.token))} />
          <Assistant messages={chat.messages} asking={chat.asking} error={chat.error} draft={draft} onDraft={setDraft} onAsk={ask} />
          <p className="text-sm text-slate-500">Logged in as <b>{session.user.username}</b> <button onClick={signOut} className="underline">Log out</button></p>
        </>
      ) : <AuthForm title="Log in to use AI analysis and ask questions" onSubmit={signIn} />}
      <AiCommentary state={lines} balls={balls} onRetry={() => commentary.refresh(0)} />
    </div>
  );
}
