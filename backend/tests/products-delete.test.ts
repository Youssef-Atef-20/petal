import './guardTestDb.js';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { app } from '../src/index.js';
import { AuditLog } from '../src/models/admin.js';
import { Category, DeliveryZone, Product } from '../src/models/catalog.js';
import { Customer } from '../src/models/customer.js';
import { Order } from '../src/models/orders.js';

describe('Admin product delete & archive (when MONGODB_URI is set)', () => {
  const hasDb = Boolean(process.env.MONGODB_URI && process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD);
  let server: Server;
  let baseUrl = '';
  const createdProductIds: string[] = [];
  const createdOrderCodes: string[] = [];
  const createdMobiles: string[] = [];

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
    if (createdOrderCodes.length > 0) {
      await Order.deleteMany({ orderCode: { $in: createdOrderCodes } });
    }
    if (createdProductIds.length > 0) {
      await Product.deleteMany({ _id: { $in: createdProductIds } });
      await AuditLog.deleteMany({ entityId: { $in: createdProductIds } });
    }
    if (createdMobiles.length > 0) {
      await Customer.deleteMany({ mobile: { $in: createdMobiles } });
    }
    await mongoose.disconnect();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects non-admin delete, hard-deletes unused product, and archives product with orders', async (t) => {
    if (!hasDb) {
      t.skip('MONGODB_URI or admin credentials not set');
      return;
    }

    // 1. Login as Admin
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: process.env.ADMIN_USERNAME,
        password: process.env.ADMIN_PASSWORD,
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = (await loginRes.json()) as { role: string; csrfToken: string };
    const adminCookies = (loginRes.headers.getSetCookie?.() ?? [])
      .map((c) => c.split(';')[0])
      .join('; ');
    const adminHeaders = {
      'Content-Type': 'application/json',
      Cookie: adminCookies,
      'X-CSRF-Token': loginJson.csrfToken,
    };

    const category = await Category.findOne({ active: true }).lean();
    const zone = await DeliveryZone.findOne({ active: true }).lean();
    assert.ok(category && zone);

    // 2. Create two throwaway products
    const ts = Date.now();
    const unusedSlug = `test-unused-${ts}`;
    const usedSlug = `test-used-${ts}`;

    const createUnused = await fetch(`${baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        name: 'منتج اختبار غير مطلوب',
        slug: unusedSlug,
        category: String(category._id),
        line: 'accessory',
        basePrice: 120,
        active: true,
      }),
    });
    assert.equal(createUnused.status, 201);
    const unusedProd = ((await createUnused.json()) as { product: { _id: string } }).product;
    createdProductIds.push(unusedProd._id);

    const createUsed = await fetch(`${baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        name: 'منتج اختبار مرتبط بطلب',
        slug: usedSlug,
        category: String(category._id),
        line: 'accessory',
        basePrice: 150,
        active: true,
      }),
    });
    assert.equal(createUsed.status, 201);
    const usedProd = ((await createUsed.json()) as { product: { _id: string } }).product;
    createdProductIds.push(usedProd._id);

    // 3. Non-admin cannot delete
    const unauthDel = await fetch(`${baseUrl}/api/admin/products/${unusedProd._id}`, {
      method: 'DELETE',
    });
    assert.equal(unauthDel.status, 401);

    // 4. Hard-delete unused product
    const delUnused = await fetch(`${baseUrl}/api/admin/products/${unusedProd._id}`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
    assert.equal(delUnused.status, 200);
    const delUnusedJson = (await delUnused.json()) as { mode: string };
    assert.equal(delUnusedJson.mode, 'deleted');

    const unusedInDb = await Product.findById(unusedProd._id).lean();
    assert.equal(unusedInDb, null);

    // 5. Sign up a customer and place an order on the second product, then delete -> must archive instead
    const custMobile = `010${String(Math.floor(10000000 + Math.random() * 89999999))}`;
    createdMobiles.push(custMobile);
    const custSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'عميل أرشفة',
        mobile: custMobile,
        password: 'StrongPass123!',
        confirmPassword: 'StrongPass123!',
      }),
    });
    assert.equal(custSignup.status, 201);
    const custJson = (await custSignup.json()) as { csrfToken: string };
    const custCookies = (custSignup.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');

    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: custCookies,
        'X-CSRF-Token': custJson.csrfToken,
        'Idempotency-Key': `test-del-ord-${ts}`,
      },
      body: JSON.stringify({
        customerName: 'عميل أرشفة',
        mobile: custMobile,
        zoneId: String(zone._id),
        address: 'شارع الجمهورية المنصورة عمارة ٩',
        giftWrapping: false,
        acceptedPolicy: true,
        items: [{ productId: usedProd._id, quantity: 1, selectedChoices: {}, textInputs: {} }],
      }),
    });
    assert.equal(orderRes.status, 201);
    const orderJson = (await orderRes.json()) as { order: { orderCode: string } };
    createdOrderCodes.push(orderJson.order.orderCode);

    const delUsed = await fetch(`${baseUrl}/api/admin/products/${usedProd._id}`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
    assert.equal(delUsed.status, 200);
    const delUsedJson = (await delUsed.json()) as { mode: string };
    assert.equal(delUsedJson.mode, 'archived');

    // Archived product still exists in DB with deletedAt set & active: false
    const archivedInDb = await Product.findById(usedProd._id).lean();
    assert.ok(archivedInDb);
    assert.equal(archivedInDb.active, false);
    assert.ok(archivedInDb.deletedAt);

    // Archived product is absent from public list, direct slug returns 404, and checkout rejects it
    const pubList = await (await fetch(`${baseUrl}/api/products`)).json() as { products: Array<{ _id: string }> };
    assert.equal(pubList.products.some((p) => p._id === usedProd._id), false);

    const slugRes = await fetch(`${baseUrl}/api/products/${usedSlug}`);
    assert.equal(slugRes.status, 404);

    // Free the temporary test order from weekly capacity before testing archived-product rejection
    await Order.deleteOne({ orderCode: orderJson.order.orderCode });

    const buyArchived = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: custCookies,
        'X-CSRF-Token': custJson.csrfToken,
        'Idempotency-Key': `test-buy-arch-${ts}`,
      },
      body: JSON.stringify({
        customerName: 'عميل أرشفة',
        mobile: custMobile,
        zoneId: String(zone._id),
        address: 'شارع المشاية المنصورة عمارة ١٠',
        giftWrapping: false,
        acceptedPolicy: true,
        items: [{ productId: usedProd._id, quantity: 1, selectedChoices: {}, textInputs: {} }],
      }),
    });
    assert.equal(buyArchived.status, 400);
  });
});
