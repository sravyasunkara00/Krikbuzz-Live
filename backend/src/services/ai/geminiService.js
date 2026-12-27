// The only file that talks to Gemini.
import { GoogleGenAI } from '@google/genai';

export class AiUnavailable extends Error {}

export const modelName = () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

let transport; // tests replace the real call
export const setTransport = (fn) => { transport = fn; calls = []; };

async function callGoogle({ system, prompt, signal }) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: modelName(),
    contents: prompt,
    config: { systemInstruction: system, maxOutputTokens: 1024, abortSignal: signal },
  });
  return response.text;
}

let calls = [];
export async function generate({ system, prompt }) {
  if (!process.env.GEMINI_API_KEY) throw new AiUnavailable('No API key');
  const now = Date.now();
  calls = calls.filter((t) => now - t < 60_000);
  if (calls.length >= (Number(process.env.AI_MAX_CALLS_PER_MINUTE) || 10)) throw new AiUnavailable('Call limit reached');
  calls.push(now);

  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error('Timed out')); }, Number(process.env.GEMINI_TIMEOUT_MS) || 8000);
  });
  try {
    const text = (await Promise.race([(transport ?? callGoogle)({ system, prompt, signal: controller.signal }), timeout]))?.trim();
    if (!text) throw new Error('Empty answer');
    return text;
  } catch (error) {
    // Log the kind of failure only: provider messages can echo request details.
    console.error('gemini:', error.status ?? error.message.slice(0, 40));
    throw new AiUnavailable('Gemini request failed');
  } finally {
    clearTimeout(timer);
  }
}
