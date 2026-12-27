import { Prisma } from '@prisma/client';

// Totals are summed from the prediction rows each time, so they cannot drift.
// Equal points share a rank (1, 1, 3) and are listed by username.
export async function standings(db, { matchId, userId, limit = 10 } = {}) {
  const inMatch = matchId ? Prisma.sql`WHERE p."matchId" = ${matchId}` : Prisma.empty;
  const only = userId ? Prisma.sql`WHERE id = ${userId}` : Prisma.empty;
  const rows = await db.$queryRaw`
    WITH stats AS (
      SELECT u.id, u.username,
        COALESCE(SUM(p.points), 0)::int AS points,
        COUNT(*)::int AS predictions,
        COUNT(*) FILTER (WHERE p.points = 10)::int AS correct,
        COUNT(p.points)::int AS scored
      FROM "Prediction" p JOIN "User" u ON u.id = p."userId"
      ${inMatch}
      GROUP BY u.id, u.username
    ), ranked AS (
      SELECT *, (RANK() OVER (ORDER BY points DESC))::int AS rank FROM stats
    )
    SELECT * FROM ranked ${only} ORDER BY rank, username LIMIT ${limit}`;
  return rows.map(({ rank, username, points, predictions, correct, scored }) => ({
    rank, username, points, predictions, correct,
    accuracy: scored ? Math.round((correct * 1000) / scored) / 10 : null,
  }));
}
