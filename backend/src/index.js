import { createServer } from 'node:http';
import { env } from './config/env.js';
import { app } from './app.js';
import { attachWebSocket } from './ws/index.js';
import { startCommentaryWorker } from './services/ai/commentary.js';

const server = createServer(app);
const hub = attachWebSocket(server);
startCommentaryWorker();
server.listen(env.port, () => console.log(`Backend running on http://localhost:${env.port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    setTimeout(() => process.exit(0), 3000).unref();
    await hub.close();
    server.close(() => process.exit(0));
  });
}
