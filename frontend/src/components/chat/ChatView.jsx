import { useEffect, useRef } from 'react';
import AuthForm from '../predict/AuthForm.jsx';
import { Empty, ErrorState, Loading } from '../Status.jsx';
import { lengthOf, MAX_LENGTH } from '../../lib/chatStore.js';

const time = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function ChatView({ state, user, draft, onDraft, onSend, onOlder, onRetry, onSignIn, onLogout, connection, sent }) {
  const { messages, loaded, loading, loadError, nextCursor, sending, error } = state;
  const box = useRef(null);
  const newest = messages.at(-1)?.id;

  // Follow new messages unless the reader has scrolled up.
  useEffect(() => {
    const el = box.current;
    if (el && (!el.dataset.seen || el.scrollHeight - el.scrollTop - el.clientHeight < 200)) {
      el.scrollTop = el.scrollHeight;
      if (newest) el.dataset.seen = 'yes';
    }
  }, [newest]);

  const length = lengthOf(draft);
  return (
    <section aria-label="Fan chat" className="space-y-3">
      <p className="text-sm text-slate-500">{connection === 'live' ? '● Chat updates live' : 'Disconnected. New messages will appear after reconnecting.'}</p>
      <div ref={box} tabIndex={0} role="log" aria-label="Messages" className="max-h-96 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        {nextCursor && (
          <button onClick={onOlder} disabled={loading} className="mb-2 w-full text-sm font-bold text-emerald-700 disabled:opacity-50">
            {loading ? 'Loading...' : 'Load older messages'}
          </button>
        )}
        {!loaded && loading && <Loading />}
        {loadError && <ErrorState onRetry={onRetry} />}
        {loaded && !messages.length && <Empty>No messages yet. Start the conversation.</Empty>}
        <ul className="space-y-3">
          {messages.map((m) => (
            <li key={m.id} className="text-sm">
              <b className={m.username === user?.username ? 'text-emerald-700' : 'text-[#0b1f3a]'}>{m.username}</b>
              <time dateTime={m.createdAt} className="ml-2 text-xs text-slate-500">{time(m.createdAt)}</time>
              <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.message}</p>
            </li>
          ))}
        </ul>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {user ? (
        <form onSubmit={(e) => { e.preventDefault(); onSend(); }} className="space-y-2">
          <div className="flex gap-2">
            <input aria-label="Message" value={draft} onChange={(e) => onDraft(e.target.value)} placeholder="Say something about the match"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
            <button disabled={sending || !length || length > MAX_LENGTH} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold disabled:opacity-50">
              {sending ? 'Sending...' : 'Send'}
            </button>
          </div>
          <p className="flex justify-between text-xs text-slate-500">
            <span role="status">{sent ? 'Message sent' : <>Chatting as <b>{user.username}</b> <button type="button" onClick={onLogout} className="underline">Log out</button></>}</span>
            <span className={length > MAX_LENGTH ? 'font-bold text-red-700' : ''}>{length}/{MAX_LENGTH}</span>
          </p>
        </form>
      ) : (
        <AuthForm title="Log in to join the chat" onSubmit={onSignIn} />
      )}
    </section>
  );
}
