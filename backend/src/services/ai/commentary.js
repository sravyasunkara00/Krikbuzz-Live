
// Extra AI commentary. Runs after scoring has committed and never changes scoring data.
import pg from 'pg';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { generate, modelName } from './geminiService.js';
import { buildContext } from './matchContext.js';
import { SYSTEM, isGrounded } from './guard.js';

const busy = new Set();

// Writes commentary for the newest delivery of a match, at most once.
export async function commentOnLatest(matchId) {
  let deliveryId = null;

  try {
    const ball = await prisma.ballDelivery.findFirst({
      where: { innings: { matchId } },
      orderBy: [{ innings: { number: 'desc' } }, { sequence: 'desc' }],
      include: { innings: { include: { team: true } } },
    });

    if (!ball || !/^\d+\.[1-6]$/.test(ball.ball) || busy.has(ball.id)) {
      return null;
    }

    deliveryId = ball.id;
    busy.add(deliveryId);

    if (await prisma.aiCommentary.findUnique({
      where: { deliveryId },
    })) {
      return null;
    }

    const [facts, bowler, previous] = await Promise.all([
      buildContext(matchId),
      ball.bowlerId
        ? prisma.player.findUnique({ where: { id: ball.bowlerId } })
        : null,
      prisma.aiCommentary.findMany({
        where: { matchId },
        orderBy: { deliveryId: 'desc' },
        take: 3,
      }),
    ]);

    const isWide = ball.type === 'wide';

    const delivery = {
      ball: ball.ball,
      battingTeam: ball.innings.team.name,
      bowler: bowler?.name ?? null,
      runsOffBat: ball.runs,
      type: ball.type || (ball.runs ? 'run' : 'dot ball'),
      isLegalDelivery: !isWide,
      extras: isWide ? { wides: 1 } : {},
      scorerNote: ball.text,
    };

    const data = {
      delivery,
      match: { teams: facts.teams, live: facts.live },
    };

    const text = await generate({
      system: SYSTEM,
      prompt: `MATCH_DATA:
${JSON.stringify(data)}

TASK:
Write one lively commentary sentence about this delivery.
Use the supplied delivery type and scorer note accurately.
If it is a wide, describe it as a wide and never call it a legal ball.
Do not say which batter faced it.
Do not invent runs, wickets, player names or events.
Avoid repeating these: ${JSON.stringify(previous.map((p) => p.text))}`,
    });

    if (
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > 400 ||
      !isGrounded(text, data)
    ) {
      return null;
    }

    return await prisma.aiCommentary.create({
      data: {
        deliveryId,
        matchId,
        text,
        model: modelName(),
      },
    });
  } catch (error) {
    if (error?.code !== 'P2002') {
      console.error(
        'ai commentary skipped:',
        String(error?.message ?? error).slice(0, 80),
      );
    }
    return null;
  } finally {
    if (deliveryId !== null) {
      busy.delete(deliveryId);
    }
  }
}

// Listens for committed match events on its own database connection. Off unless enabled.
export function startCommentaryWorker() {
  if (process.env.AI_COMMENTARY !== 'true' || !process.env.GEMINI_API_KEY) {
    return;
  }

  const connect = () => {
    const client = new pg.Client({ connectionString: env.databaseUrl });
    let retried = false;

    const retry = () => {
      if (!retried) {
        retried = true;
        client.end().catch(() => {});
        setTimeout(connect, 5000).unref();
      }
    };

    client.on('error', retry);
    client.on('end', retry);

    client.on('notification', ({ payload }) => {
      if (!payload) return;

      commentOnLatest(payload).catch((error) => {
        console.error(
          'ai commentary notification skipped:',
          String(error?.message ?? error).slice(0, 80),
        );
      });
    });

    client.connect()
      .then(() => client.query('LISTEN match_events'))
      .catch(retry);
  };

  connect();
}

export async function listAiCommentary(matchId) {
  return prisma.aiCommentary.findMany({
    where: { matchId },
    orderBy: { deliveryId: 'desc' },
    take: 50,
    select: {
      deliveryId: true,
      text: true,
      createdAt: true,
    },
  });
}
