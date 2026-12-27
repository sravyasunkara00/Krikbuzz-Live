export const matchIdFromHash = (hash) =>
  hash.startsWith('#/match/') ? hash.slice('#/match/'.length) : null;
