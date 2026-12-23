import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { app } from '../src/index.js';

let server: Server;
let baseUrl = '';

before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
});

describe('API HTTP security & foundation', () => {
  it('GET /api/health returns 200 with security headers', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
    const body = (await res.json()) as { status: string; service: string };
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'petal-api');
  });

  it('returns 404 JSON for unknown routes', async () => {
    const res = await fetch(`${baseUrl}/api/unknown-route`);
    assert.ok(res.status === 404 || res.status === 503);
    const body = (await res.json()) as { error: string };
    assert.ok(typeof body.error === 'string');
  });

  it('returns 503 DB_NOT_CONFIGURED when MONGODB_URI is unset', async () => {
    if (process.env.MONGODB_URI) return;
    const res = await fetch(`${baseUrl}/api/products`);
    assert.equal(res.status, 503);
    const body = (await res.json()) as { error: string };
    assert.equal(body.error, 'DB_NOT_CONFIGURED');
  });
});
