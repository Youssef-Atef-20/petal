import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { app } from '../src/index.js';
import { Customer } from '../src/models/customer.js';
import { DeliveryZone, Product } from '../src/models/catalog.js';
import { Order } from '../src/models/orders.js';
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
    if (createdMobiles.length > 0) {
      await Customer.deleteMany({ mobile: { $in: createdMobiles } });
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

    // 7. Admin login through unified /api/auth/login returns role: 'admin'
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
      const adminJson = (await adminLogin.json()) as { role: string };
      assert.equal(adminJson.role, 'admin');
    }
  });
});
