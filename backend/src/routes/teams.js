import { Router } from 'express';
import * as service from '../services/teamService.js';
import { readPage, validId } from '../middleware/validate.js';

const numeric = validId(/^[1-9]\d{0,8}$/);

export const teamRouter = Router();
teamRouter.param('id', numeric);
teamRouter.get('/', async (req, res) => res.json({ success: true, ...(await service.listTeams(readPage(req.query))) }));
teamRouter.get('/:id', async (req, res) => res.json({ success: true, data: await service.getTeam(Number(req.params.id)) }));

export const playerRouter = Router();
playerRouter.param('id', numeric);
playerRouter.get('/:id', async (req, res) => res.json({ success: true, data: await service.getPlayer(Number(req.params.id)) }));
