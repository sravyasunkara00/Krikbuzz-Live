import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errors.js';

export async function listTeams({ page, limit }) {
  const [data, total] = await Promise.all([
    prisma.team.findMany({ orderBy: { name: 'asc' }, skip: (page - 1) * limit, take: limit }),
    prisma.team.count(),
  ]);
  return { data, meta: { page, limit, total } };
}

export async function getTeam(id) {
  const team = await prisma.team.findUnique({ where: { id }, include: { players: { select: { id: true, name: true } } } });
  if (!team) throw new HttpError(404, 'Team not found');
  return team;
}

export async function getPlayer(id) {
  const player = await prisma.player.findUnique({ where: { id }, include: { team: true } });
  if (!player) throw new HttpError(404, 'Player not found');
  return player;
}
