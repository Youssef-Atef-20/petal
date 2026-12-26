import './guardTestDb.js';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { generateCustomRequestCode } from '../src/domain/orders.js';
import { app } from '../src/index.js';
import { Customer } from '../src/models/customer.js';
import { Notification } from '../src/models/notification.js';
import { CustomRequest } from '../src/models/orders.js';
import { backfillCustomRequestCodes } from '../src/scripts/backfillCustomRequestCodes.js';

describe('Custom design requests (required image, requestCode, backfill)', () => {
  const hasDb = Boolean(process.env.MONGODB_URI && process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD);
  let server: Server;
  let baseUrl = '';
  const createdIds: string[] = [];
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
    if (createdIds.length > 0) {
      await CustomRequest.deleteMany({ _id: { $in: createdIds } });
      await Notification.deleteMany({ entityId: { $in: createdIds } });
    }
    if (createdMobiles.length > 0) {
      await Customer.deleteMany({ mobile: { $in: createdMobiles } });
    }
    await mongoose.disconnect();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('generates PTL-C-XXXXXX codes distinct from order codes', () => {
    const code = generateCustomRequestCode();
    assert.match(code, /^PTL-C-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  });

  it('rejects custom request without reference image, assigns unique requestCode, searches by code, and backfills legacy docs', async (t) => {
    if (!hasDb) {
      t.skip('MONGODB_URI or admin credentials not set');
      return;
    }

    // 0. Unauthenticated guest custom request & upload are rejected with 401 AUTH_REQUIRED
    const guestReq = await fetch(`${baseUrl}/api/custom-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'عميل اختبار',
        mobile: '01012345678',
        description: 'تصميم إسورة لؤلؤ باللون الوردي الفاتح',
        referenceImageIds: ['petal/custom_references/test-ref-guest'],
      }),
    });
    assert.equal(guestReq.status, 401);
    const guestReqJson = (await guestReq.json()) as { error: string };
    assert.equal(guestReqJson.error, 'AUTH_REQUIRED');

    // Sign up authenticated customer for custom request tests
    const custMobile = `010${String(Math.floor(10000000 + Math.random() * 89999999))}`;
    createdMobiles.push(custMobile);
    const custSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'عميل اختبار',
        mobile: custMobile,
        password: 'StrongPass123!',
        confirmPassword: 'StrongPass123!',
      }),
    });
    assert.equal(custSignup.status, 201);
    const custJson = (await custSignup.json()) as { csrfToken: string };
    const custCookies = (custSignup.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');

    // 1. Missing reference image is rejected with 400 REFERENCE_IMAGE_REQUIRED
    const missingImgRes = await fetch(`${baseUrl}/api/custom-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: custCookies,
        'X-CSRF-Token': custJson.csrfToken,
      },
      body: JSON.stringify({
        customerName: 'عميل اختبار',
        mobile: custMobile,
        description: 'تصميم إسورة لؤلؤ باللون الوردي الفاتح',
        referenceImageIds: [],
      }),
    });
    assert.equal(missingImgRes.status, 400);
    const missingImgJson = (await missingImgRes.json()) as { error: string; message: string };
    assert.equal(missingImgJson.error, 'REFERENCE_IMAGE_REQUIRED');
    assert.equal(missingImgJson.message, 'لازم ترفع صورة مرجعية للتصميم المطلوب.');

    // 2. Valid request with referenceImageIds receives a unique PTL-C-XXXXXX requestCode and links customerId
    const validRes = await fetch(`${baseUrl}/api/custom-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: custCookies,
        'X-CSRF-Token': custJson.csrfToken,
      },
      body: JSON.stringify({
        customerName: 'عميل اختبار',
        mobile: custMobile,
        description: 'تصميم إسورة لؤلؤ باللون الوردي الفاتح',
        referenceImageIds: ['petal/custom_references/test-ref-1'],
      }),
    });
    assert.equal(validRes.status, 201);
    const validJson = (await validRes.json()) as {
      request: { id: string; requestCode: string; linkedToAccount: boolean };
    };
    assert.equal(validJson.request.linkedToAccount, true);
    createdIds.push(validJson.request.id);
    assert.match(validJson.request.requestCode, /^PTL-C-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);

    const savedDoc = await CustomRequest.findById(validJson.request.id).lean();
    assert.ok(savedDoc?.customerId);

    // 3. Admin search by requestCode finds the request
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: process.env.ADMIN_USERNAME,
        password: process.env.ADMIN_PASSWORD,
      }),
    });
    assert.equal(loginRes.status, 200);
    const adminCookies = (loginRes.headers.getSetCookie?.() ?? [])
      .map((c) => c.split(';')[0])
      .join('; ');

    const searchRes = await fetch(
      `${baseUrl}/api/admin/custom-requests?q=${encodeURIComponent(validJson.request.requestCode)}`,
      { headers: { Cookie: adminCookies } },
    );
    assert.equal(searchRes.status, 200);
    const searchJson = (await searchRes.json()) as {
      requests: Array<{ _id: string; requestCode?: string }>;
    };
    assert.ok(searchJson.requests.some((r) => r._id === validJson.request.id));

    // 4. Backfill assigns codes to legacy docs without changing existing codes
    const legacyDoc = await CustomRequest.create({
      customerName: 'طلب قديم بدون كود',
      mobile: '01112345678',
      description: 'طلب قديم قبل إضافة الكود والصورة الإلزامية',
      referenceImageIds: [],
      status: 'new',
    });
    createdIds.push(String(legacyDoc._id));

    const firstRun = await backfillCustomRequestCodes();
    assert.ok(firstRun.updated >= 1);

    const afterLegacy = await CustomRequest.findById(legacyDoc._id).lean();
    const afterExisting = await CustomRequest.findById(validJson.request.id).lean();
    assert.ok(afterLegacy?.requestCode);
    assert.match(afterLegacy.requestCode, /^PTL-C-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    assert.equal(afterExisting?.requestCode, validJson.request.requestCode);

    // Re-running backfill is idempotent and does not change the newly backfilled code
    const secondRun = await backfillCustomRequestCodes();
    assert.equal(secondRun.found, 0);
    const afterSecondRun = await CustomRequest.findById(legacyDoc._id).lean();
    assert.equal(afterSecondRun?.requestCode, afterLegacy.requestCode);
  });
});
