import { STATE_VERSION } from '@schedule-ii/simulation';
import { describe, expect, it } from 'vitest';
import { buildServer } from './app';

describe('server', () => {
  it('reports health', async () => {
    const app = buildServer();
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', stateVersion: STATE_VERSION });
    await app.close();
  });
});
