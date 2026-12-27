// Free, rule-based moderation (English). Independent of HTTP and WebSocket code.
const rules = [
  ['Threats are not allowed', /\b(kill yourself|kys|go die|(i|we)('?ll| will| am going to|'?m going to| m going to| gonna| will come and) (kill|hurt|stab|shoot|beat) (you|u)\b)/],
  ['Hate speech is not allowed', /\b(all \w+ (should|must|deserve to) (die|be killed)|go back to your (own )?country|i hate (all )?(muslims|hindus|christians|sikhs|jews|blacks|whites|women|gays))\b/],
  ['Please do not insult other fans', /\b(you|u)( are|'?re| r)?( such)?( an?| a total| a complete)? (idiot|moron|loser|stupid|dumb|pathetic|useless|trash)\b/],
  ['Please keep the language clean', /\b(f+u+c+k\w*|motherfucker|bitch(es)?|bastard|asshole|dickhead|slut|whore|bullshit)\b/],
  ['Explicit content is not allowed', /\b(porn\w*|nudes?|sex (video|chat)|xxx)\b/],
];

const normalise = (text) => text.normalize('NFKC').toLowerCase()
  .replace(/[\u200b-\u200f]/g, '')
  .replace(/@/g, 'a').replace(/\$/g, 's').replace(/(?<=[a-z])0|0(?=[a-z])/g, 'o').replace(/(?<=[a-z])1|1(?=[a-z])/g, 'i');

function spam(text) {
  if (/(https?:\/\/|www\.)\S+|\b\S+\.(com|net|in|io|xyz)\b/i.test(text)) return true;
  if (/([^\s\d])\1{14,}/u.test(text)) return true;
  return /\b(\w{3,})\b(\W+\1\b){5,}/i.test(text);
}

export async function moderate(text) {
  if (spam(text)) return { ok: false, reason: 'This looks like spam (links and long repeats are not allowed)' };
  const clean = normalise(text);
  const hit = rules.find(([, pattern]) => pattern.test(clean));
  return hit ? { ok: false, reason: hit[0] } : { ok: true };
}
