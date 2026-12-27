// Presentation only. React escapes all text, so AI replies are never treated as HTML.
import { Empty, Loading } from '../Status.jsx';

const card = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';
const button = 'rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-bold text-slate-900 disabled:opacity-50';
export const QUICK = ['How is the match progressing?', 'How many runs are needed?', 'Who is the top scorer?', 'What is the required run rate?', 'How has the last over gone?'];

function Heading({ title, note, children }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <h3 className="font-bold text-[#0b1f3a]">{title}</h3>
      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{note}</span>
      <span className="ml-auto">{children}</span>
    </div>
  );
}

function Feed({ state, onRetry, empty, render }) {
  if (state.error) return <p role="alert" className="text-sm text-red-700">Could not load this. <button onClick={onRetry} className="font-bold underline">Try again</button></p>;
  if (!state.data) return <Loading />;
  return state.data.length ? render(state.data) : <Empty>{empty}</Empty>;
}

export function Insights({ state, onRetry }) {
  return (
    <section className={card}>
      <Heading title="Match insights" note="Facts from match data" />
      <Feed state={state} onRetry={onRetry} empty="No insights yet for this match." render={(items) => (
        <dl className="grid gap-2 sm:grid-cols-2">
          {items.map((item) => (
            <div key={item.title} className="rounded-lg border-l-4 border-emerald-500 bg-slate-50 p-3">
              <dt className="text-xs font-bold text-slate-500">{item.title}</dt>
              <dd className="text-sm">{item.text}</dd>
            </div>
          ))}
        </dl>
      )} />
    </section>
  );
}

export function Analysis({ analysis, busy, error, onRun }) {
  return (
    <section className={card}>
      <Heading title="Match analysis" note={analysis?.source === 'fallback' ? 'AI unavailable: database summary' : 'AI interpretation'}>
        <button onClick={onRun} disabled={busy} className={button}>{busy ? 'Analysing...' : analysis ? 'Refresh analysis' : 'Get analysis'}</button>
      </Heading>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {analysis ? <><p className="whitespace-pre-wrap break-words text-sm">{analysis.text}</p><p className="mt-1 text-xs text-slate-500">Written when requested. Refresh after the score changes.</p></> : !error && <Empty>Ask for an AI reading of the match so far.</Empty>}
    </section>
  );
}

export function Assistant({ messages, asking, error, draft, onDraft, onAsk }) {
  return (
    <section className="rounded-xl bg-[#0b1f3a] p-4 text-white shadow-sm">
      <h3 className="font-bold">Ask AI <span className="text-xs font-normal text-slate-300">about this match. AI can make mistakes.</span></h3>
      <div role="log" aria-label="Conversation" className="my-3 max-h-80 space-y-2 overflow-y-auto">
        {messages.map((m) => (
          <div key={m.id} className={`w-fit max-w-[90%] rounded-lg px-3 py-2 text-sm ${m.role === 'you' ? 'ml-auto bg-emerald-500 text-slate-900' : 'bg-white/10'}`}>
            {m.source === 'fallback' && <p className="text-xs text-amber-300">Database summary</p>}
            <p className="whitespace-pre-wrap break-words">{m.text}</p>
          </div>
        ))}
        {asking && <p role="status" className="animate-pulse text-sm text-slate-300">Thinking...</p>}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {QUICK.map((q) => <button key={q} disabled={asking} onClick={() => onAsk(q)} className="rounded-full border border-white/30 px-3 py-1 text-xs hover:border-emerald-400 disabled:opacity-50">{q}</button>)}
      </div>
      {error && <p role="alert" className="mb-2 text-sm text-red-300">{error}</p>}
      <form onSubmit={(e) => { e.preventDefault(); onAsk(draft); }} className="flex gap-2">
        <input aria-label="Question" value={draft} onChange={(e) => onDraft(e.target.value)} placeholder="Ask a question" className="min-w-0 flex-1 rounded-lg bg-white px-3 py-2 text-sm text-slate-900" />
        <button disabled={asking || !draft.trim()} className={button}>Send</button>
      </form>
    </section>
  );
}

// `balls` is the ordinary commentary, used to show which delivery each AI line belongs to.
export function AiCommentary({ state, balls = [], onRetry }) {
  return (
    <section className={card}>
      <Heading title="AI commentary" note="Written by AI">
        <button onClick={onRetry} disabled={state.loading} className="text-sm font-bold text-emerald-700">Refresh</button>
      </Heading>
      <Feed state={state} onRetry={onRetry} empty="No AI commentary has been saved for this match." render={(items) => (
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {items.map((item) => {
            const ball = balls.find((b) => b.id === item.deliveryId);
            return (
              <li key={item.deliveryId} className="flex gap-3 text-sm">
                <span className="w-16 shrink-0 font-bold text-emerald-700">AI {ball?.ball}</span>
                <span className="break-words">{item.text}</span>
              </li>
            );
          })}
        </ul>
      )} />
    </section>
  );
}
