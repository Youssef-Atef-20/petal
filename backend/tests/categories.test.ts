import './guardTestDb.js';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { app } from '../src/index.js';
import { AuditLog } from '../src/models/admin.js';
import { Category, Product } from '../src/models/catalog.js';

describe('Admin category management (when MONGODB_URI is set)', () => {
  const hasDb = Boolean(
    process.env.MONGODB_URI && process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD,
  );
  let server: Server;
  let baseUrl = '';
  const createdCategoryIds: string[] = [];
  const createdProductIds: string[] = [];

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
    if (createdProductIds.length > 0) {
      await Product.deleteMany({ _id: { $in: createdProductIds } });
    }
    if (createdCategoryIds.length > 0) {
      await Category.deleteMany({ _id: { $in: createdCategoryIds } });
      await AuditLog.deleteMany({ entityId: { $in: createdCategoryIds } });
    }
    await mongoose.disconnect();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('supports create, duplicate rejection, edit, delete blocking, empty delete, and public filtering', async (t) => {
    if (!hasDb) {
      t.skip('MONGODB_URI or admin credentials not set');
      return;
    }

    // 1. Non-admin cannot create category
    const unauthRes = await fetch(`${baseUrl}/api/admin/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'فئة غير مصرح بها', line: 'accessory' }),
    });
    assert.ok(unauthRes.status === 401 || unauthRes.status === 403);

    // 2. Login as Admin
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: process.env.ADMIN_USERNAME,
        password: process.env.ADMIN_PASSWORD,
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = (await loginRes.json()) as { csrfToken: string };
    const adminCookies = (loginRes.headers.getSetCookie?.() ?? [])
      .map((c) => c.split(';')[0])
      .join('; ');
    const adminHeaders = {
      'Content-Type': 'application/json',
      Cookie: adminCookies,
      'X-CSRF-Token': loginJson.csrfToken,
    };

    const ts = Date.now();
    const catName = `بروشات اختبار ${ts}`;
    const catSlug = `test-brooches-${ts}`;

    // 3. Create category
    const createRes = await fetch(`${baseUrl}/api/admin/categories`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        name: catName,
        slug: catSlug,
        line: 'accessory',
        description: 'وصف فئة الاختبار',
        active: true,
        sortOrder: 99,
      }),
    });
    assert.equal(createRes.status, 201);
    const createJson = (await createRes.json()) as { category: { _id: string; slug: string } };
    createdCategoryIds.push(createJson.category._id);
    assert.equal(createJson.category.slug, catSlug);

    // 4. Duplicate name or slug rejected
    const dupNameRes = await fetch(`${baseUrl}/api/admin/categories`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ name: catName, slug: `${catSlug}-2`, line: 'accessory' }),
    });
    assert.equal(dupNameRes.status, 409);

    const dupSlugRes = await fetch(`${baseUrl}/api/admin/categories`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ name: `${catName} 2`, slug: catSlug, line: 'accessory' }),
    });
    assert.equal(dupSlugRes.status, 409);

    // 5. Edit category
    const editedName = `بروشات معدلة ${ts}`;
    const editRes = await fetch(`${baseUrl}/api/admin/categories/${createJson.category._id}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ name: editedName, description: 'وصف محدث' }),
    });
    assert.equal(editRes.status, 200);
    const editJson = (await editRes.json()) as { category: { name: string } };
    assert.equal(editJson.category.name, editedName);

    // 6. Independent category appears in public /api/categories even before it has products
    const pubBeforeProd = await fetch(`${baseUrl}/api/categories`);
    const pubBeforeJson = (await pubBeforeProd.json()) as { categories: Array<{ _id: string }> };
    assert.ok(pubBeforeJson.categories.some((c) => c._id === createJson.category._id));
    
    // 7. Create a product in this category
    const prodRes = await fetch(`${baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        name: `منتج اختبار الفئة ${ts}`,
        slug: `test-cat-prod-${ts}`,
        category: createJson.category._id,
        line: 'accessory',
        basePrice: 120,
        active: true,
      }),
    });
    assert.equal(prodRes.status, 201);
    const prodJson = (await prodRes.json()) as { product: { _id: string } };
    createdProductIds.push(prodJson.product._id);

    // Now active category with active product appears in public API
    const pubWithProd = await fetch(`${baseUrl}/api/categories`);
    const pubWithJson = (await pubWithProd.json()) as { categories: Array<{ _id: string }> };
    assert.ok(pubWithJson.categories.some((c) => c._id === createJson.category._id));

    // 8. Deactivating category hides it from public /api/categories and its products from /api/products
    const deactRes = await fetch(`${baseUrl}/api/admin/categories/${createJson.category._id}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ active: false }),
    });
    assert.equal(deactRes.status, 200);

    const pubAfterDeact = await fetch(`${baseUrl}/api/categories`);
    const pubDeactJson = (await pubAfterDeact.json()) as { categories: Array<{ _id: string }> };
    assert.ok(!pubDeactJson.categories.some((c) => c._id === createJson.category._id));

    // 9. Delete category with products is blocked (409)
    const blockedDelRes = await fetch(
      `${baseUrl}/api/admin/categories/${createJson.category._id}`,
      { method: 'DELETE', headers: adminHeaders },
    );
    assert.equal(blockedDelRes.status, 409);

    // 10. Delete product, then delete empty category succeeds
    const delProdRes = await fetch(`${baseUrl}/api/admin/products/${prodJson.product._id}`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
    assert.equal(delProdRes.status, 200);

    const delCatRes = await fetch(`${baseUrl}/api/admin/categories/${createJson.category._id}`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
    assert.equal(delCatRes.status, 200);
  });
});
