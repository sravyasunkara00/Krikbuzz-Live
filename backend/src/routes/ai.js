import { Router } from 'express';
import { analyse, ask, insights } from '../services/ai/assistant.js';
import { listAiCommentary } from '../services/ai/commentary.js';
import { buildContext } from '../services/ai/matchContext.js';
import { requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { validId } from '../middleware/validate.js';

// Anything that can call Gemini needs a login and is limited.
const limit = rateLimit({ max: 10, windowMs: 60_000 });
const send = (res, data) => res.json({ success: true, data });

export const aiRouter = Router();
aiRouter.param('matchId', validId(/^[a-z0-9-]{1,30}$/i));
aiRouter.post('/matches/:matchId/ask', requireAuth, limit, async (req, res) => send(res, await ask(req.params.matchId, req.body?.question)));
aiRouter.get('/matches/:matchId/insights', async (req, res) => send(res, await insights(req.params.matchId)));
aiRouter.get('/matches/:matchId/analysis', requireAuth, limit, async (req, res) => send(res, await analyse(req.params.matchId)));
aiRouter.get('/matches/:matchId/commentary', async (req, res) => {
  await buildContext(req.params.matchId); // 404 for an unknown match
  send(res, await listAiCommentary(req.params.matchId));
});
