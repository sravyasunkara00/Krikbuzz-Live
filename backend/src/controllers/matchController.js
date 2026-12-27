import * as service from '../services/matchService.js';
import { readPage } from '../middleware/validate.js';

export const list = (status) => async (req, res) =>
  res.json({ success: true, ...(await service.listMatches(status, readPage(req.query))) });

export const details = async (req, res) =>
  res.json({ success: true, data: await service.getMatch(req.params.id) });

export const scorecard = async (req, res) =>
  res.json({ success: true, data: await service.getScorecard(req.params.id) });

export const commentary = async (req, res) =>
  res.json({ success: true, ...(await service.getCommentary(req.params.id, readPage(req.query))) });
