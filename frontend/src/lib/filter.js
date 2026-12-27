export function filterMatches(matches, teams, query) {
  const q = query.trim().toLowerCase();
  if (!q) return matches;
  return matches.filter((m) =>
    m.sides.some(({ team }) => `${team} ${teams[team].name}`.toLowerCase().includes(q))
  );
}
