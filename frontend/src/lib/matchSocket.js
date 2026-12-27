// One socket for one match. Reconnects with exponential backoff and resumes from the last sequence.
export function createMatchSocket({ url, matchId, lastSequence, onEvent, onStatus, onResync, WebSocketImpl = WebSocket }) {
  let socket, timer, attempt = 0, last = lastSequence, stopped = false;

  const apply = (event) => {
    if (event.matchId !== matchId || event.sequence <= last) return; // duplicate or unrelated
    last = event.sequence;
    onEvent(event);
  };

  function connect() {
    clearTimeout(timer);
    onStatus(attempt ? 'reconnecting' : 'connecting');
    const ws = new WebSocketImpl(url);
    socket = ws;
    ws.onopen = () => ws.send(JSON.stringify({ type: 'RESUME_MATCH', matchId, lastSequence: last }));
    ws.onmessage = ({ data }) => {
      let msg;
      try { msg = JSON.parse(data); } catch { return; }
      if (msg.type === 'SUBSCRIPTION_SUCCESS') {
        attempt = 0;
        onStatus('live');
        if (msg.lastSequence < last) onResync?.(); // the database was reset
      } else if (msg.type === 'SUBSCRIPTION_ERROR') {
        stop('unavailable');
      } else if (msg.type === 'REPLAY_EVENTS') {
        msg.events.forEach(apply);
      } else if (msg.sequence) {
        apply(msg);
      }
    };
    ws.onclose = () => {
      if (stopped || ws !== socket) return;
      onStatus('reconnecting');
      timer = setTimeout(connect, Math.min(1000 * 2 ** attempt++, 30_000));
    };
  }

  function stop(status) {
    stopped = true;
    clearTimeout(timer);
    const ws = socket;
    if (ws.readyState === 0) ws.onopen = () => ws.close(); // still connecting
    else {
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'UNSUBSCRIBE_MATCH', matchId }));
      ws.close();
    }
    ws.onmessage = null;
    if (status) onStatus(status);
  }

  connect();
  return { close: () => stop() };
}
