import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { standings } from '../services/leaderboardService.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { validId } from '../middleware/validate.js';

const MATCH_ID = /^[a-z0-9-]{1,30}$/i;

async function checkMatch(matchId) {
  if (matchId === undefined) return;
  if (typeof matchId !== 'string' || !MATCH_ID.test(matchId)) throw new HttpError(400, 'Invalid ID');
  if (!(await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } }))) throw new HttpError(404, 'Match not found');
}

export const leaderboardRouter = Router();
leaderboardRouter.param('matchId', validId(MATCH_ID));

leaderboardRouter.get('/', async (req, res) => res.json({ success: true, data: await standings(prisma) }));

// Your own row, even outside the top 10. Add ?matchId= for one match.
leaderboardRouter.get('/me', requireAuth, async (req, res) => {
  const { matchId } = req.query;
  await checkMatch(matchId);
  const [row] = await standings(prisma, { matchId, userId: req.user.id });
  res.json({ success: true, data: row ?? null });
});

leaderboardRouter.get('/:matchId', async (req, res) => {
  await checkMatch(req.params.matchId);
  res.json({ success: true, data: await standings(prisma, { matchId: req.params.matchId }) });
});
