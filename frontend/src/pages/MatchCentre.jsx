import { useCallback, useMemo, useState } from 'react';
import { Loading, ErrorState, Empty } from '../components/Status.jsx';
import { useApi } from '../hooks/useApi.js';
import { get } from '../lib/api.js';
import { toMatch } from '../lib/adapt.js';
import { useMatchSocket } from '../hooks/useMatchSocket.js';
import LivePanel from '../components/match/LivePanel.jsx';
import PredictPanel from '../components/predict/PredictPanel.jsx';
import ChatPanel from '../components/chat/ChatPanel.jsx';
import AiPanel from '../components/ai/AiPanel.jsx';
import { createAssistant } from '../lib/aiStore.js';
import ConnectionStatus from '../components/match/ConnectionStatus.jsx';
import TeamBadge from '../components/TeamBadge.jsx';
import Scorecard from '../components/match/Scorecard.jsx';
import Commentary from '../components/match/Commentary.jsx';
import PlayingXI from '../components/match/PlayingXI.jsx';
import { teams } from '../data/matches.js';

const statusText = { live: 'Live (sample)', result: 'Completed', upcoming: 'Upcoming' };

export default function MatchCentre({ id }) {
  const load = useCallback(async (signal) => {
    const path = `/matches/${encodeURIComponent(id)}`;
    const match = await get(path, signal); // first, so its sequence is never newer than the rest
    const [innings, balls] = await Promise.all(
      [`${path}/scorecard`, `${path}/commentary?limit=50`].map((url) => get(url, signal))
    );
    return { match: toMatch(match), innings, commentary: balls.reverse() };
  }, [id]);
  const { data, error, loading, retry } = useApi(load);
  const missing = error?.status === 404 || error?.status === 400;
  const { view, status, ticks, chat } = useMatchSocket(id, data, retry);
  return <MatchView {...view} ticks={ticks} chat={chat} connection={view && status} loading={loading} error={!missing && error} retry={retry} />;
}

export function MatchView({ match, innings = [], commentary = [], loading, error, retry, connection, ticks, chat, initialTab = 'Scorecard' }) {
  const [tab, setTab] = useState(initialTab);
  // Held here so the AI conversation survives tab changes and resets with a new match.
  const assistant = useMemo(() => createAssistant(match?.id), [match?.id]);
  const codes = match?.sides.map((s) => s.team) ?? [];
  const squads = Object.fromEntries(codes.map((code) => [code, (match.players ?? []).filter((p) => p.team === code)]));
  const hasCard = innings.some((i) => i.batting.length);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-[#0b1f3a] text-white">
        <div className="mx-auto flex max-w-4xl justify-between px-4 py-3">
          <b className="text-xl">Krikbuzz<span className="text-emerald-400"> Live</span></b>
          <a href="#home" className="text-sm hover:text-emerald-400">Back to dashboard</a>
        </div>
        {match && (
          <div className="mx-auto max-w-4xl px-4 pb-5">
            <p className="text-sm text-slate-300">
              <b className="text-emerald-400">{statusText[match.status]}</b>. {match.format}, {match.venue}. {match.when}
            </p>
            {connection && <ConnectionStatus status={connection} />}
            {match.sides.map((s) => (
              <div key={s.team} className="mt-3 flex flex-wrap items-center gap-3">
                <TeamBadge code={s.team} />
                <span className="flex-1 font-semibold">
                  {teams[s.team].name}
                  {match.live && <span className="ml-2 text-xs text-emerald-400">{match.live.battingTeam === s.team ? 'Batting' : 'Bowling'}</span>}
                </span>
                {s.score && <span className="tabular-nums">{s.previous?.length > 0 && <span className="mr-2 text-slate-300">{s.previous.join(' & ')} &</span>}<b className="text-2xl">{s.score}</b> ({s.overs})</span>}
              </div>
            ))}
            {match.note && <p className="mt-3 font-bold text-emerald-400">{match.note}</p>}
          </div>
        )}
      </header>
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-5">
        {loading ? <Loading /> : error ? <ErrorState onRetry={retry} /> : !match ? (
          <p>Match not found. Choose a match from the dashboard.</p>
        ) : (
          <>
            {match.live && <LivePanel live={match.live} />}
            <div className="flex gap-2 overflow-x-auto whitespace-nowrap">
              {['Scorecard', 'Commentary', 'Playing XI', 'Info', 'Predict', 'Chat', 'AI'].map((name) => (
                <button key={name} onClick={() => setTab(name)} aria-pressed={tab === name}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold ${tab === name ? 'bg-emerald-500' : 'bg-white'}`}>{name}</button>
              ))}
            </div>
            {tab === 'AI' ? (
              <AiPanel matchId={match.id} assistant={assistant} balls={commentary} ticks={ticks} />
            ) : tab === 'Chat' ? (
              <ChatPanel matchId={match.id} live={chat} connection={connection} />
            ) : tab === 'Predict' ? (
              <PredictPanel matchId={match.id} match={match} ticks={ticks} connection={connection} />
            ) : tab === 'Info' ? (
              <dl className="grid grid-cols-[6rem_1fr] gap-2 text-sm">
                {[['Venue', match.venue], ['Format', match.format], ['Date', match.when], ['Toss', match.toss], ['Officials', match.officials], ['Result', match.status === 'result' ? match.note : 'Not decided yet']].map(([k, v]) => (
                  <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd>{v || 'Not available'}</dd></div>
                ))}
              </dl>
            ) : tab === 'Playing XI' && match.players?.length ? (
              <PlayingXI codes={codes} data={squads} />
            ) : tab === 'Scorecard' && hasCard ? (
              innings.map((inn) => <Scorecard key={inn.number ?? inn.team} innings={inn} />)
            ) : tab === 'Commentary' && commentary.length ? (
              <Commentary items={commentary} />
            ) : (
              <Empty>{match.status === 'upcoming' ? 'This will be available once the match starts.' : 'No data available for this match yet.'}</Empty>
            )}
          </>
        )}
      </main>
    </div>
  );
}
