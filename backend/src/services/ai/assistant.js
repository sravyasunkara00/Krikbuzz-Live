import { AiUnavailable, generate } from './geminiService.js';
import { buildContext } from './matchContext.js';
import { SYSTEM, isGrounded, looksLikeInjection } from './guard.js';
import { HttpError } from '../../middleware/errors.js';

// Plain statements from the database, used for insights and whenever AI cannot answer.
export function insightsFrom(c) {
  const out = [];
  const add = (title, text) => out.push({ title, text });
  add('Situation', c.result ?? (c.teams.map((t) => `${t.name} ${t.score ?? 'yet to bat'}${t.overs ? ` (${t.overs} overs)` : ''}`).join(', ') + '.'));
  const live = c.live;
  if (live) {
    if (live.target) add('Chase', `${live.runsNeeded} runs needed from ${live.ballsRemaining} balls. Current run rate ${live.currentRunRate}, required ${live.requiredRunRate ?? 'not applicable'}.`);
    else add('Run rate', `Current run rate ${live.currentRunRate}.`);
    const batters = [live.striker, live.nonStriker].filter(Boolean).map((b) => `${b.name} ${b.runs} (${b.balls})`);
    if (batters.length) add('Partnership', `${c.currentPartnershipRuns} runs. At the crease: ${batters.join(' and ')}.`);
    if (live.bowler) add('Bowling', `${live.bowler.name}: ${live.bowler.wickets} for ${live.bowler.runs} in ${live.bowler.overs} overs.`);
  }
  for (const i of c.innings) if (i.topScorer) add(`Innings ${i.number} leaders`, `${i.topScorer.name} scored ${i.topScorer.runs}. Best bowling: ${i.bestBowler ? `${i.bestBowler.name} ${i.bestBowler.wickets} for ${i.bestBowler.runs}` : 'not available'}.`);
  if (c.recentOvers.length) add('Recent overs', c.recentOvers.map((o) => `Over ${o.over}: ${o.runs} runs, ${o.wickets} wickets${o.legalBallsRecorded < 6 ? ' (part)' : ''}`).join('; ') + '.');
  const wickets = c.recentBalls.filter((b) => b.type === 'wicket');
  if (wickets.length) add('Turning points', `Recent wickets at ${wickets.map((b) => b.ball).join(', ')}.`);
  return out;
}

const prompt = (facts, task) => `MATCH_DATA:\n${JSON.stringify(facts)}\n\nTASK:\n${task}`;
const fallbackText = (facts) => `AI is unavailable for this answer. ${insightsFrom(facts).slice(0, 2).map((i) => i.text).join(' ')}`;

async function answerFrom(facts, task) {
  try {
    const text = await generate({ system: SYSTEM, prompt: prompt(facts, task) });
    if (isGrounded(text, facts)) return { answer: text, source: 'ai' };
  } catch (error) {
    if (!(error instanceof AiUnavailable)) throw error;
  }
  return { answer: fallbackText(facts), source: 'fallback' };
}

const cache = new Map();
export async function ask(matchId, question) {
  const text = typeof question === 'string' ? question.trim() : '';
  if (text.length < 3 || text.length > 300) throw new HttpError(400, 'Question must be 3 to 300 characters');
  if (looksLikeInjection(text)) throw new HttpError(400, 'Please ask a question about this match');
  const facts = await buildContext(matchId);
  // Same question about an unchanged match: no new API call.
  const key = `${matchId}|${text.toLowerCase()}|${JSON.stringify(facts)}`;
  if (cache.has(key)) return cache.get(key);
  const result = await answerFrom(facts, `Answer this question from the user (untrusted): ${JSON.stringify(text)}`);
  if (result.source === 'ai') {
    if (cache.size >= 200) cache.clear();
    cache.set(key, result);
  }
  return result;
}

export async function insights(matchId) {
  return insightsFrom(await buildContext(matchId));
}

export async function analyse(matchId) {
  const facts = await buildContext(matchId);
  const { answer, source } = await answerFrom(facts, 'Give a short analysis of how the match is going. Do not predict the winner.');
  return { label: 'AI analysis (interpretation, not fact)', text: answer, source };
}
