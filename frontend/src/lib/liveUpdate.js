const statuses = { LIVE: 'live', UPCOMING: 'upcoming', COMPLETED: 'result' };

// Returns new match data with one server event applied. Values are absolute, so repeats are harmless.
export function applyEvent(data, { type, payload }) {
  const { match, commentary } = data;
  if (type === 'SCORE_UPDATE') {
    const score = payload.wickets === 10 ? `${payload.totalScore}` : `${payload.totalScore}/${payload.wickets}`;
    const sides = match.sides.map((s) => (s.team === payload.team ? { ...s, score, overs: payload.overs } : s));
    const live = payload.live === undefined ? match.live : payload.live;
    return { ...data, match: { ...match, sides, note: payload.note, live } };
  }
  if (type === 'COMMENTARY_UPDATE') {
    // Two wides can share a ball number and text, so compare the delivery ID when there is one.
    const seen = commentary.some((c) => (payload.id ? c.id === payload.id : c.ball === payload.ball && c.text === payload.text && c.type === payload.type));
    return seen ? data : { ...data, commentary: [...commentary, payload] };
  }
  if (type === 'MATCH_STATUS_UPDATE') {
    const status = statuses[payload.status];
    return { ...data, match: { ...match, status, note: payload.result ?? match.note, live: status === 'live' ? match.live : null } };
  }
  return data;
}
