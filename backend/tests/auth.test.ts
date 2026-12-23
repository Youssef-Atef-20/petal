import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import argon2 from 'argon2';
import mongoose from 'mongoose';
import { app } from '../src/index.js';
import { AdminUser, AuthIdentity } from '../src/models/admin.js';
import { Customer } from '../src/models/customer.js';
import { DeliveryZone, Product } from '../src/models/catalog.js';
import { Order, PaymentRecord } from '../src/models/orders.js';
import { changePasswordSchema, signupSchema, updateProfileSchema } from '../src/validation/schemas.js';

describe('Customer auth Zod schemas', () => {
  it('rejects signup with invalid mobile or mismatched password', () => {
    const badMobile = signupSchema.safeParse({
      name: 'سارة',
      mobile: '1234',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    assert.equal(badMobile.success, false);

    const mismatch = signupSchema.safeParse({
      name: 'سارة',
      mobile: '01012345678',
      password: 'Password123',
      confirmPassword: 'DifferentPassword',
    });
    assert.equal(mismatch.success, false);
  });

  it('validates profile update and password change schemas', () => {
    const badPass = changePasswordSchema.safeParse({
      currentPassword: 'old',
      newPassword: '123',
      confirmPassword: '123',
    });
    assert.equal(badPass.success, false);

    const goodProfile = updateProfileSchema.safeParse({
      name: 'ندى علي',
      mobile: '01012345678',
      defaultAddress: 'شارع الجمهورية المنصورة',
    });
    assert.equal(goodProfile.success, true);
  });
});

describe('Customer & Admin auth integration (when MONGODB_URI is set)', () => {
  const hasDb = Boolean(process.env.MONGODB_URI);
  let server: Server;
  let baseUrl = '';
  const createdMobiles: string[] = [];
  const createdOrderCodes: string[] = [];
  const createdAdminUsernames: string[] = [];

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
      const orders = await Order.find({ orderCode: { $in: createdOrderCodes } }).select('_id').lean();
      const ids = orders.map((o) => o._id);
      if (ids.length > 0) {
        await PaymentRecord.deleteMany({ order: { $in: ids } });
      }
      await Order.deleteMany({ orderCode: { $in: createdOrderCodes } });
    }
    if (createdMobiles.length > 0) {
      await Customer.deleteMany({ mobile: { $in: createdMobiles } });
      await AuthIdentity.deleteMany({ identifier: { $in: createdMobiles } });
    }
    if (createdAdminUsernames.length > 0) {
      await AdminUser.deleteMany({ username: { $in: createdAdminUsernames } });
      await AuthIdentity.deleteMany({ identifier: { $in: createdAdminUsernames } });
    }
    await mongoose.disconnect();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('handles signup, duplicate mobile rejection, wrong password, ownership isolation, guest checkout, and admin login', async (t) => {
    if (!hasDb) {
      t.skip('MONGODB_URI not set');
      return;
    }

    const suffixA = String(Math.floor(10000000 + Math.random() * 89999999));
    const suffixB = String(Math.floor(10000000 + Math.random() * 89999999));
    const mobileA = `010${suffixA}`;
    const mobileB = `011${suffixB}`;
    createdMobiles.push(mobileA, mobileB);

    // 1. Signup customer A
    const signupA = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'عميلة أ',
        mobile: mobileA,
        password: 'StrongPass123!',
        confirmPassword: 'StrongPass123!',
      }),
    });
    assert.equal(signupA.status, 201);
    const signupAJson = (await signupA.json()) as { role: string; csrfToken: string };
    assert.equal(signupAJson.role, 'customer');
    const cookiesA = (signupA.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');

    // 2. Duplicate mobile rejection
    const dup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'مكررة',
        mobile: mobileA,
        password: 'StrongPass123!',
        confirmPassword: 'StrongPass123!',
      }),
    });
    assert.equal(dup.status, 409);

    // 3. Wrong password
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: mobileA, password: 'WrongPassword!' }),
    });
    assert.equal(badLogin.status, 401);

    // 4. Customer A places an order while logged in
    const product = await Product.findOne({ active: true }).lean();
    const zone = await DeliveryZone.findOne({ active: true }).lean();
    assert.ok(product && zone);

    const selectedChoices: Record<string, string> = {};
    for (const mod of product.modifications) {
      if (mod.type === 'select' && mod.choices[0]) {
        selectedChoices[mod.id] = mod.choices[0].id;
      }
    }

    const orderA = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiesA,
        'Idempotency-Key': `test-cust-${Date.now()}-${Math.random()}`,
      },
      body: JSON.stringify({
        customerName: 'عميلة أ',
        mobile: mobileA,
        zoneId: String(zone._id),
        address: 'شارع الجمهورية المنصورة عمارة ٤',
        giftWrapping: false,
        acceptedPolicy: true,
        items: [{ productId: String(product._id), quantity: 1, selectedChoices, textInputs: {} }],
      }),
    });
    assert.equal(orderA.status, 201);
    const orderAJson = (await orderA.json()) as { order: { orderCode: string } };
    createdOrderCodes.push(orderAJson.order.orderCode);

    // 5. Signup customer B and verify B cannot read A's order
    const signupB = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'عميلة ب',
        mobile: mobileB,
        password: 'StrongPass123!',
        confirmPassword: 'StrongPass123!',
      }),
    });
    assert.equal(signupB.status, 201);
    const cookiesB = (signupB.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');

    const bList = await fetch(`${baseUrl}/api/account/orders`, { headers: { Cookie: cookiesB } });
    const bListJson = (await bList.json()) as { orders: Array<{ orderCode: string }> };
    assert.equal(bListJson.orders.length, 0);

    const bReadA = await fetch(`${baseUrl}/api/account/orders/${orderAJson.order.orderCode}`, {
      headers: { Cookie: cookiesB },
    });
    assert.equal(bReadA.status, 404);

    // 6. Guest checkout still works without any cookie
    const guestOrder = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': `test-guest-${Date.now()}-${Math.random()}`,
      },
      body: JSON.stringify({
        customerName: 'ضيفة اختبار',
        mobile: '01234567890',
        zoneId: String(zone._id),
        address: 'شارع المشاية المنصورة عمارة ٢',
        giftWrapping: false,
        acceptedPolicy: true,
        items: [{ productId: String(product._id), quantity: 1, selectedChoices, textInputs: {} }],
      }),
    });
    assert.equal(guestOrder.status, 201);
    const guestJson = (await guestOrder.json()) as { order: { orderCode: string } };
    createdOrderCodes.push(guestJson.order.orderCode);

    // 7. Admin login through unified /api/auth/login returns role: 'admin' & enforces valid order transitions
    if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD) {
      const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: process.env.ADMIN_USERNAME,
          password: process.env.ADMIN_PASSWORD,
        }),
      });
      assert.equal(adminLogin.status, 200);
      const adminJson = (await adminLogin.json()) as { role: string; csrfToken: string };
      assert.equal(adminJson.role, 'admin');
      const adminCookies = (adminLogin.headers.getSetCookie?.() ?? [])
        .map((c) => c.split(';')[0])
        .join('; ');

      const savedOrder = await Order.findOne({ orderCode: orderAJson.order.orderCode }).lean();
      assert.ok(savedOrder);

      // Invalid transition: pending_confirmation -> in_production must be rejected (409)
      const invalidJump = await fetch(`${baseUrl}/api/admin/orders/${savedOrder._id}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookies,
          'X-CSRF-Token': adminJson.csrfToken,
        },
        body: JSON.stringify({ status: 'in_production' }),
      });
      assert.equal(invalidJump.status, 409);

      // Recording deposit advances cleanly pending_confirmation -> awaiting_deposit -> deposit_confirmed
      const payRes = await fetch(`${baseUrl}/api/admin/orders/${savedOrder._id}/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookies,
          'X-CSRF-Token': adminJson.csrfToken,
        },
        body: JSON.stringify({
          amount: savedOrder.depositDue,
          type: 'deposit',
          method: 'instapay',
        }),
      });
      assert.equal(payRes.status, 201);
      const payJson = (await payRes.json()) as { order: { status: string } };
      assert.equal(payJson.order.status, 'deposit_confirmed');

      // Now moving to in_production succeeds
      const prodRes = await fetch(`${baseUrl}/api/admin/orders/${savedOrder._id}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookies,
          'X-CSRF-Token': adminJson.csrfToken,
        },
        body: JSON.stringify({ status: 'in_production' }),
      });
      assert.equal(prodRes.status, 200);
    }

    // 8. Signup with Admin identifier (username or mobile) is rejected with generic 409
    const adminMobile = `015${String(Math.floor(10000000 + Math.random() * 89999999))}`;
    createdAdminUsernames.push(adminMobile);
    const adminHash = await argon2.hash('AdminTempPass123!');
    const tempAdmin = await AdminUser.create({
      username: adminMobile,
      mobile: adminMobile,
      name: 'مشغلة اختبار',
      passwordHash: adminHash,
      role: 'operator',
      active: true,
    });
    await AuthIdentity.create({
      identifier: adminMobile,
      kind: 'admin',
      refId: tempAdmin._id,
    });

    const signupAsAdmin = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'محاولة تكرار',
        mobile: adminMobile,
        password: 'StrongPass123!',
        confirmPassword: 'StrongPass123!',
      }),
    });
    assert.equal(signupAsAdmin.status, 409);
  });
});
