import { featured, live, upcoming, results } from '../data/matches.js';

export const allMatches = [featured, ...live, ...upcoming, ...results];
export const findMatch = (id) => allMatches.find((m) => m.id === id);
