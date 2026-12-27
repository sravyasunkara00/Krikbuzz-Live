import { Router } from 'express';
import * as chat from '../services/chatService.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { readPage, validId } from '../middleware/validate.js';

export const chatRouter = Router();
chatRouter.param('matchId', validId(/^[a-z0-9-]{1,30}$/i));

// Reading is public, like scores; sending needs a login.
chatRouter.get('/:matchId/messages', async (req, res) => {
  const { limit } = readPage({ limit: req.query.limit ?? '50' });
  const cursor = req.query.cursor === undefined ? null : Number(req.query.cursor);
  if (cursor !== null && !(Number.isInteger(cursor) && cursor > 0 && cursor < 2 ** 31)) throw new HttpError(400, 'Invalid cursor');
  res.json({ success: true, ...(await chat.listMessages(req.params.matchId, { cursor, limit })) });
});

chatRouter.post('/:matchId/messages', requireAuth, async (req, res) => {
  const { duplicate, message } = await chat.sendMessage(req.user.id, req.params.matchId, req.body);
  res.status(duplicate ? 200 : 201).json({ success: true, data: message });
});
