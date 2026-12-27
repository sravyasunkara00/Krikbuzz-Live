import { useEffect, useRef, useState } from 'react';
import { createMatchSocket } from '../lib/matchSocket.js';
import { applyEvent } from '../lib/liveUpdate.js';
import { get } from '../lib/api.js';

const socketUrl = () =>
  import.meta.env.VITE_WS_URL || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

// REST data is the starting point; socket events are applied on top of it.
export function useMatchSocket(matchId, data, reload) {
  const [live, setLive] = useState({});
  const [status, setStatus] = useState('connecting');
  // Change when events arrive, so prediction data knows when to refresh.
  const [ticks, setTicks] = useState({ score: 0, board: 0 });
  // Chat messages from this socket. Tagged with the match so another match never shows them.
  const [chat, setChat] = useState({ items: [] });
  const latest = useRef();
  latest.current = { data, reload };
  const baseline = data?.match.sequence;

  useEffect(() => {
    if (baseline === undefined) return;
    const source = latest.current.data;
    let timer, request;
    const update = (change) =>
      setLive((prev) => ({ source, value: change(prev.source === source ? prev.value : source) }));

    const socket = createMatchSocket({
      url: socketUrl(),
      matchId,
      lastSequence: baseline,
      onStatus: setStatus,
      onResync: () => latest.current.reload(),
      onEvent: (event) => {
        // Chat does not change scores or predictions, so nothing else needs refreshing.
        if (event.type === 'CHAT_MESSAGE') {
          setChat((old) => ({ matchId, items: [...(old.matchId === matchId ? old.items : []), event.payload].slice(-500) }));
          return;
        }
        const forBoard = /PREDICTION|LEADERBOARD/.test(event.type);
        setTicks((old) => ({ score: event.sequence, board: forBoard ? event.sequence : old.board }));
        update((current) => applyEvent(current, event));
        if (event.type !== 'SCORE_UPDATE') return;
        // Events carry no batting or bowling rows, so fetch the scorecard once per burst.
        clearTimeout(timer);
        timer = setTimeout(() => {
          request?.abort(); // an older reply must not overwrite a newer one
          request = new AbortController();
          get(`/matches/${encodeURIComponent(matchId)}/scorecard`, request.signal)
            .then((innings) => update((current) => ({ ...current, innings })))
            .catch(() => {});
        }, 300);
      },
    });
    const reconnectNow = () => latest.current.reload();
    window.addEventListener('online', reconnectNow);

    return () => {
      window.removeEventListener('online', reconnectNow);
      clearTimeout(timer);
      request?.abort();
      socket.close();
    };
  }, [matchId, baseline]);

  return { view: live.source === data ? live.value : data, status, ticks, chat: chat.matchId === matchId ? chat.items : undefined };
}
