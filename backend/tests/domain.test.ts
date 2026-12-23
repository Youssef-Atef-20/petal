import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateCancellationRefund,
  calculateOrderMoney,
  checkOrderTransition,
  generateOrderCode,
  isValidEgyptianMobile,
  normalizeEgyptianPhone,
} from '../src/domain/orders.js';
import {
  createOrderSchema,
  productSchema,
  trackOrderSchema,
} from '../src/validation/schemas.js';

describe('Order money calculation', () => {
  it('computes subtotal, gift wrap, delivery, 50% deposit (ceil), and remainder', () => {
    const result = calculateOrderMoney({
      items: [
        { unitPrice: 185, quantity: 2 }, // 370
        { unitPrice: 145, quantity: 1 }, // 145
      ],
      giftWrapping: true,
      giftWrappingFee: 35,
      deliveryFee: 40,
    });
    assert.equal(result.subtotal, 515);
    assert.equal(result.giftWrapFee, 35);
    assert.equal(result.deliveryFee, 40);
    assert.equal(result.total, 590);
    assert.equal(result.depositDue, 295);
    assert.equal(result.remainderDue, 295);
  });

  it('rounds odd totals up for deposit so deposit + remainder === total', () => {
    const result = calculateOrderMoney({
      items: [{ unitPrice: 101, quantity: 1 }],
      giftWrapping: false,
      giftWrappingFee: 35,
      deliveryFee: 0,
    });
    assert.equal(result.total, 101);
    assert.equal(result.depositDue, 51);
    assert.equal(result.remainderDue, 50);
    assert.equal(result.depositDue + result.remainderDue, result.total);
  });
});

describe('Order status transitions & cancellation rules', () => {
  it('blocks moving to in_production when deposit is not paid', () => {
    const check = checkOrderTransition({
      from: 'deposit_confirmed',
      to: 'in_production',
      depositPaid: 0,
      depositDue: 200,
      productionStartedAt: null,
    });
    assert.equal(check.allowed, false);
    assert.ok(check.reason?.includes('عربون'));
  });

  it('sets productionStartedAt when moving to in_production with deposit paid', () => {
    const check = checkOrderTransition({
      from: 'deposit_confirmed',
      to: 'in_production',
      depositPaid: 200,
      depositDue: 200,
      productionStartedAt: null,
    });
    assert.equal(check.allowed, true);
    assert.equal(check.setsProductionStartedAt, true);
  });

  it('rejects skipping statuses directly from pending_confirmation to delivered', () => {
    const check = checkOrderTransition({
      from: 'pending_confirmation',
      to: 'delivered',
      depositPaid: 200,
      depositDue: 200,
      productionStartedAt: null,
    });
    assert.equal(check.allowed, false);
  });

  it('refunds full deposit when cancelled before production starts', () => {
    const refund = calculateCancellationRefund({
      depositPaid: 180,
      productionStartedAt: null,
    });
    assert.equal(refund.refundable, true);
    assert.equal(refund.refundAmount, 180);
  });

  it('marks deposit non-refundable when cancelled after production starts', () => {
    const refund = calculateCancellationRefund({
      depositPaid: 180,
      productionStartedAt: new Date(),
    });
    assert.equal(refund.refundable, false);
    assert.equal(refund.refundAmount, 0);
  });
});

describe('Phone normalization & order code', () => {
  it('normalizes +20 Egyptian numbers and rejects invalid ones', () => {
    assert.equal(normalizeEgyptianPhone('+20 101 234 5678'), '01012345678');
    assert.equal(isValidEgyptianMobile('01012345678'), true);
    assert.equal(isValidEgyptianMobile('12345'), false);
  });

  it('generates non-sequential PTL-XXXXXX order codes', () => {
    const code1 = generateOrderCode();
    const code2 = generateOrderCode();
    assert.match(code1, /^PTL-[A-Z0-9]{6}$/);
    assert.notEqual(code1, code2);
  });
});

describe('Zod validation schemas', () => {
  it('rejects order without policy acceptance', () => {
    const parsed = createOrderSchema.safeParse({
      customerName: 'سارة علي',
      mobile: '01012345678',
      zoneId: '507f1f77bcf86cd799439011',
      address: 'شارع الجمهورية عمارة ١٢ الدور الثالث',
      giftWrapping: false,
      acceptedPolicy: false,
      items: [{ productId: '507f1f77bcf86cd799439012', quantity: 1 }],
    });
    assert.equal(parsed.success, false);
  });

  it('rejects negative product price', () => {
    const parsed = productSchema.safeParse({
      name: 'منتج تجريبي',
      slug: 'test-item',
      category: '507f1f77bcf86cd799439011',
      line: 'accessory',
      basePrice: -10,
    });
    assert.equal(parsed.success, false);
  });

  it('rejects tracking payload with invalid mobile', () => {
    const parsed = trackOrderSchema.safeParse({
      orderCode: 'PTL-ABC123',
      mobile: '0000',
    });
    assert.equal(parsed.success, false);
  });
});
