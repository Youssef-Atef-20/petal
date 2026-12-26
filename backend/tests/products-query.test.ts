import './guardTestDb.js';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { app } from '../src/index.js';

describe('GET /api/products optimization & query behavior (when MONGODB_URI is set)', () => {
  const hasDb = Boolean(process.env.MONGODB_URI);
  let server: Server;
  let baseUrl = '';

  before(async () => {
    if (!hasDb) return;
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
    if (!hasDb) return;
    await mongoose.disconnect();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('returns expected fields, supports category/legacy line/search/sort, and keeps GET /products/:slug full', async (t) => {
    if (!hasDb) {
      t.skip('MONGODB_URI not set');
      return;
    }

    const res = await fetch(`${baseUrl}/api/products`);
    assert.equal(res.status, 200);
    const raw = await res.text();
    const body = JSON.parse(raw) as { products: Array<Record<string, unknown>> };
    const first = body.products[0];
    assert.ok(first);

    console.log(
      'PRODUCTS_MEASURE',
      JSON.stringify({
        bytes: Buffer.byteLength(raw, 'utf8'),
        count: body.products.length,
        keys: Object.keys(first),
        categoryKeys:
          first.category && typeof first.category === 'object'
            ? Object.keys(first.category as Record<string, unknown>)
            : [],
      }),
    );

    // Excluded heavy/internal fields must not be present in list response
    for (const excluded of ['description', 'modifications', 'deletedAt', 'createdAt', 'updatedAt', '__v']) {
      assert.equal(excluded in first, false, `list item must not contain ${excluded}`);
    }
    for (const required of ['_id', 'name', 'slug', 'basePrice', 'images', 'leadTimeDaysMin', 'leadTimeDaysMax', 'category']) {
      assert.equal(required in first, true, `list item must contain ${required}`);
    }

    // Check category slug filter, legacy accessory/mug filtering & sort modes
    const catSlug =
      first.category && typeof first.category === 'object'
        ? String((first.category as { slug?: string }).slug ?? '')
        : '';
    if (catSlug) {
      const catRes = await fetch(`${baseUrl}/api/products?category=${encodeURIComponent(catSlug)}`);
      assert.equal(catRes.status, 200);
      const catData = (await catRes.json()) as { products: Array<{ slug: string }> };
      assert.ok(catData.products.some((p) => p.slug === first.slug));
    }

    const [accRes, mugRes, ascRes, descRes, newestRes] = await Promise.all([
      fetch(`${baseUrl}/api/products?category=accessory`),
      fetch(`${baseUrl}/api/products?category=mug`),
      fetch(`${baseUrl}/api/products?sort=price_asc`),
      fetch(`${baseUrl}/api/products?sort=price_desc`),
      fetch(`${baseUrl}/api/products?sort=newest`),
    ]);
    assert.equal(accRes.status, 200);
    assert.equal(mugRes.status, 200);
    assert.equal(ascRes.status, 200);
    assert.equal(descRes.status, 200);
    assert.equal(newestRes.status, 200);

    const ascData = (await ascRes.json()) as { products: Array<{ basePrice: number }> };
    for (let i = 1; i < ascData.products.length; i++) {
      assert.ok(ascData.products[i]!.basePrice >= ascData.products[i - 1]!.basePrice);
    }

    const descData = (await descRes.json()) as { products: Array<{ basePrice: number }> };
    for (let i = 1; i < descData.products.length; i++) {
      assert.ok(descData.products[i]!.basePrice <= descData.products[i - 1]!.basePrice);
    }

    // Search q with regex special characters should not crash and should match safely
    const qRes = await fetch(`${baseUrl}/api/products?q=${encodeURIComponent(String(first.name).slice(0, 4))}`);
    assert.equal(qRes.status, 200);
    const qData = (await qRes.json()) as { products: Array<{ slug: string }> };
    assert.ok(qData.products.some((p) => p.slug === first.slug));

    const regexSafeRes = await fetch(`${baseUrl}/api/products?q=${encodeURIComponent('.*+?^${}()|[]\\')}`);
    assert.equal(regexSafeRes.status, 200);

    // Detail endpoint still returns full product including description and modifications
    const detailRes = await fetch(`${baseUrl}/api/products/${encodeURIComponent(String(first.slug))}`);
    assert.equal(detailRes.status, 200);
    const detailData = (await detailRes.json()) as { product: Record<string, unknown> };
    assert.ok('description' in detailData.product);
    assert.ok('modifications' in detailData.product);
  });
});
