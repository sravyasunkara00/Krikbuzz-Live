import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import ChatView from './ChatView.jsx';
import { createChat } from '../../lib/chatStore.js';
import { useSession } from '../../hooks/useSession.js';

const NONE = [];

// `live` holds the messages received on the match socket; this panel opens no connection of its own.
export default function ChatPanel({ matchId, live = NONE, connection }) {
  const chat = useMemo(() => createChat(matchId), [matchId]);
  const state = useSyncExternalStore(chat.subscribe, chat.getState, chat.getState);
  const { session, signIn, logout } = useSession();
  const [draft, setDraft] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => { chat.load(); }, [chat]);
  useEffect(() => { chat.receive(live); }, [chat, live]);

  async function send() {
    const result = await chat.send(draft, session.token);
    if (result.ok) {
      setDraft('');
      setSent(true);
    } else if (result.status === 401) {
      logout();
    }
  }

  return (
    <ChatView state={state} user={session?.user} draft={draft} sent={sent} connection={connection}
      onDraft={(text) => { setDraft(text); setSent(false); }} onSend={send} onSignIn={signIn} onLogout={logout}
      onOlder={() => chat.load(true)} onRetry={() => chat.load()} />
  );
}
