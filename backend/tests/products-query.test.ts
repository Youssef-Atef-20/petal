import './guardTestDb.js';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { connectToDatabase } from '../src/db/mongo.js';
import { app } from '../src/index.js';
import { Category, Product } from '../src/models/catalog.js';

describe('GET /api/products optimization & query behavior (when MONGODB_URI is set)', () => {
  const hasDb = Boolean(process.env.MONGODB_URI);
  let server: Server;
  let baseUrl = '';
  let createdCategoryId: mongoose.Types.ObjectId | null = null;
  const createdProductIds: mongoose.Types.ObjectId[] = [];

  before(async () => {
    if (!hasDb) return;
    await connectToDatabase(process.env.MONGODB_URI!);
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
    try {
      if (createdProductIds.length > 0) {
        await Product.deleteMany({ _id: { $in: createdProductIds } });
      }
      if (createdCategoryId) {
        await Category.deleteOne({ _id: createdCategoryId });
      }
    } finally {
      await mongoose.disconnect();
      server?.closeAllConnections?.();
      if (server) {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  });

  it('returns expected fields, supports category/legacy line/search/sort, and keeps GET /products/:slug full', async (t) => {
    if (!hasDb) {
      t.skip('MONGODB_URI not set');
      return;
    }

    // Create isolated category and products so this test never depends on shared seed or other test files
    const token = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const catSlug = `test-query-cat-${token}`;
    const cat = await Category.create({
      name: `فئة استعلام ${token}`,
      slug: catSlug,
      line: 'accessory',
      description: 'فئة معزولة لاختبار استعلام المنتجات',
      active: true,
      sortOrder: 999,
    });
    createdCategoryId = cat._id;

    const cheapSlug = `test-query-cheap-${token}`;
    const expensiveSlug = `test-query-exp-${token}`;
    const cheapName = `منتج استعلام اقتصادي ${token}`;
    const expensiveName = `منتج استعلام فاخر ${token}`;

    const cheapProduct = await Product.create({
      name: cheapName,
      slug: cheapSlug,
      category: cat._id,
      line: 'accessory',
      shortDescription: 'وصف مختصر اقتصادي',
      description: 'وصف كامل للمنتج الاقتصادي',
      basePrice: 111,
      badge: 'جديد',
      images: [],
      modifications: [],
      leadTimeDaysMin: 2,
      leadTimeDaysMax: 4,
      active: true,
      sortOrder: 1,
    });
    createdProductIds.push(cheapProduct._id);

    const expensiveProduct = await Product.create({
      name: expensiveName,
      slug: expensiveSlug,
      category: cat._id,
      line: 'accessory',
      shortDescription: 'وصف مختصر فاخر',
      description: 'وصف كامل للمنتج الفاخر',
      basePrice: 999,
      images: [],
      modifications: [],
      leadTimeDaysMin: 3,
      leadTimeDaysMax: 6,
      active: true,
      sortOrder: 2,
    });
    createdProductIds.push(expensiveProduct._id);

    const res = await fetch(`${baseUrl}/api/products`);
    assert.equal(res.status, 200);
    const raw = await res.text();
    const body = JSON.parse(raw) as { products: Array<Record<string, unknown>> };
    const ownItem = body.products.find((p) => p.slug === cheapSlug);
    assert.ok(ownItem, 'created test product must appear in GET /api/products');

    console.log(
      'PRODUCTS_MEASURE',
      JSON.stringify({
        bytes: Buffer.byteLength(raw, 'utf8'),
        count: body.products.length,
        keys: Object.keys(ownItem),
        categoryKeys:
          ownItem.category && typeof ownItem.category === 'object'
            ? Object.keys(ownItem.category as Record<string, unknown>)
            : [],
      }),
    );

    // Excluded heavy/internal fields must not be present in list response
    for (const excluded of ['description', 'modifications', 'deletedAt', 'createdAt', 'updatedAt', '__v']) {
      assert.equal(excluded in ownItem, false, `list item must not contain ${excluded}`);
    }
    for (const required of ['_id', 'name', 'slug', 'basePrice', 'images', 'leadTimeDaysMin', 'leadTimeDaysMax', 'category']) {
      assert.equal(required in ownItem, true, `list item must contain ${required}`);
    }

    // Category slug filter returns our isolated products and only that category
    const catRes = await fetch(`${baseUrl}/api/products?category=${encodeURIComponent(catSlug)}`);
    assert.equal(catRes.status, 200);
    const catData = (await catRes.json()) as { products: Array<{ slug: string }> };
    assert.deepEqual(
      catData.products.map((p) => p.slug).sort(),
      [cheapSlug, expensiveSlug].sort(),
    );

    // Legacy line filters & sort modes
    const [accRes, mugRes, ascRes, descRes, newestRes] = await Promise.all([
      fetch(`${baseUrl}/api/products?category=accessory`),
      fetch(`${baseUrl}/api/products?category=mug`),
      fetch(`${baseUrl}/api/products?category=${encodeURIComponent(catSlug)}&sort=price_asc`),
      fetch(`${baseUrl}/api/products?category=${encodeURIComponent(catSlug)}&sort=price_desc`),
      fetch(`${baseUrl}/api/products?sort=newest`),
    ]);
    assert.equal(accRes.status, 200);
    assert.equal(mugRes.status, 200);
    assert.equal(ascRes.status, 200);
    assert.equal(descRes.status, 200);
    assert.equal(newestRes.status, 200);

    const accData = (await accRes.json()) as { products: Array<{ slug: string }> };
    assert.ok(accData.products.some((p) => p.slug === cheapSlug));

    const ascData = (await ascRes.json()) as { products: Array<{ slug: string; basePrice: number }> };
    assert.deepEqual(
      ascData.products.map((p) => p.slug),
      [cheapSlug, expensiveSlug],
    );

    const descData = (await descRes.json()) as { products: Array<{ slug: string; basePrice: number }> };
    assert.deepEqual(
      descData.products.map((p) => p.slug),
      [expensiveSlug, cheapSlug],
    );

    // Search q with unique token and regex special characters should not crash and should match safely
    const qRes = await fetch(`${baseUrl}/api/products?q=${encodeURIComponent(token)}`);
    assert.equal(qRes.status, 200);
    const qData = (await qRes.json()) as { products: Array<{ slug: string }> };
    assert.deepEqual(
      qData.products.map((p) => p.slug).sort(),
      [cheapSlug, expensiveSlug].sort(),
    );

    const regexSafeRes = await fetch(`${baseUrl}/api/products?q=${encodeURIComponent('.*+?^${}()|[]\\')}`);
    assert.equal(regexSafeRes.status, 200);

    // Detail endpoint still returns full product including description and modifications
    const detailRes = await fetch(`${baseUrl}/api/products/${encodeURIComponent(cheapSlug)}`);
    assert.equal(detailRes.status, 200);
    const detailData = (await detailRes.json()) as { product: Record<string, unknown> };
    assert.equal(detailData.product.description, 'وصف كامل للمنتج الاقتصادي');
    assert.ok('modifications' in detailData.product);
  });
});
