import { Router } from 'express';
import * as c from '../controllers/matchController.js';
import { validId } from '../middleware/validate.js';

export const matchRouter = Router();

matchRouter.param('id', validId(/^[a-z0-9-]{1,30}$/i));
matchRouter.get('/', c.list());
matchRouter.get('/live', c.list('LIVE'));
matchRouter.get('/upcoming', c.list('UPCOMING'));
matchRouter.get('/completed', c.list('COMPLETED'));
matchRouter.get('/:id', c.details);
matchRouter.get('/:id/scorecard', c.scorecard);
matchRouter.get('/:id/commentary', c.commentary);
