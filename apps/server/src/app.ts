import { STATE_VERSION } from '@schedule-ii/simulation';
import Fastify, { type FastifyInstance } from 'fastify';

export function buildServer(options: { logger?: boolean } = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });

  app.get('/health', () => ({ status: 'ok', stateVersion: STATE_VERSION }));

  return app;
}
