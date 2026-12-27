import { Router } from 'express';
import * as service from '../services/predictionService.js';
import { requireAuth } from '../middleware/auth.js';
import { readPage, validId } from '../middleware/validate.js';

export const predictionRouter = Router();
predictionRouter.use(requireAuth);
predictionRouter.param('matchId', validId(/^[a-z0-9-]{1,30}$/i));

predictionRouter.post('/', async (req, res) => res.status(201).json({ success: true, data: await service.createPrediction(req.user.id, req.body) }));
predictionRouter.put('/', async (req, res) => res.json({ success: true, data: await service.changePrediction(req.user.id, req.body) }));
predictionRouter.get('/:matchId', async (req, res) => res.json({ success: true, data: await service.currentPrediction(req.user.id, req.params.matchId) }));
predictionRouter.get('/:matchId/history', async (req, res) =>
  res.json({ success: true, ...(await service.history(req.user.id, req.params.matchId, readPage(req.query))) }));
