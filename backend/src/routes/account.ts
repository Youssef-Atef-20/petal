import argon2 from 'argon2';
import { Router, type Response } from 'express';
import mongoose from 'mongoose';
import { ORDER_STATUS_LABELS, normalizeEgyptianPhone } from '../domain/orders.js';
import { requireCsrf, requireCustomer, type AuthedRequest } from '../middleware/auth.js';
import { DeliveryZone } from '../models/catalog.js';
import { Customer } from '../models/customer.js';
import { Order } from '../models/orders.js';
import { changePasswordSchema, updateProfileSchema } from '../validation/schemas.js';

export const accountRouter = Router();

function firstZodMessage(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? 'البيانات المدخلة غير صالحة.';
}

accountRouter.use(requireCustomer);
accountRouter.use(requireCsrf);

accountRouter.get('/profile', async (req: AuthedRequest, res: Response) => {
  const customer = await Customer.findById(req.customer!.sub)
    .select('name mobile defaultZoneId defaultAddress')
    .lean();

  if (!customer) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'الحساب غير موجود.' });
    return;
  }

  res.json({
    customer: {
      id: String(customer._id),
      name: customer.name,
      mobile: customer.mobile,
      defaultZoneId: customer.defaultZoneId ? String(customer.defaultZoneId) : null,
      defaultAddress: customer.defaultAddress ?? '',
    },
  });
});

accountRouter.patch('/profile', async (req: AuthedRequest, res: Response) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const customer = await Customer.findById(req.customer!.sub);
  if (!customer) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'الحساب غير موجود.' });
    return;
  }

  const nextMobile = normalizeEgyptianPhone(parsed.data.mobile);
  if (nextMobile !== customer.mobile) {
    if (!parsed.data.currentPassword) {
      res.status(400).json({
        error: 'PASSWORD_REQUIRED',
        message: 'يرجى إدخال كلمة المرور الحالية لتأكيد تغيير رقم الموبايل.',
      });
      return;
    }
    const valid = await argon2.verify(customer.passwordHash, parsed.data.currentPassword);
    if (!valid) {
      res.status(401).json({
        error: 'INVALID_PASSWORD',
        message: 'كلمة المرور الحالية غير صحيحة.',
      });
      return;
    }

    const mobileTaken = await Customer.exists({
      mobile: nextMobile,
      _id: { $ne: customer._id },
    });
    if (mobileTaken) {
      res.status(409).json({
        error: 'MOBILE_UNAVAILABLE',
        message: 'تعذر تحديث رقم الموبايل، يرجى التحقق من الرقم المدخل.',
      });
      return;
    }
    customer.mobile = nextMobile;
  }

  if (parsed.data.defaultZoneId) {
    const zoneExists = await DeliveryZone.exists({ _id: parsed.data.defaultZoneId, active: true });
    if (!zoneExists) {
      res.status(400).json({
        error: 'ZONE_INVALID',
        message: 'منطقة التوصيل المختارة غير متاحة حاليا.',
      });
      return;
    }
  }

  customer.name = parsed.data.name;
  customer.defaultZoneId = parsed.data.defaultZoneId
    ? new mongoose.Types.ObjectId(parsed.data.defaultZoneId)
    : null;
  customer.defaultAddress = parsed.data.defaultAddress ?? '';
  await customer.save();

  res.json({
    customer: {
      id: String(customer._id),
      name: customer.name,
      mobile: customer.mobile,
      defaultZoneId: customer.defaultZoneId ? String(customer.defaultZoneId) : null,
      defaultAddress: customer.defaultAddress ?? '',
    },
    message: 'تم حفظ البيانات بنجاح.',
  });
});

accountRouter.post('/change-password', async (req: AuthedRequest, res: Response) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const customer = await Customer.findById(req.customer!.sub);
  if (!customer) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'الحساب غير موجود.' });
    return;
  }

  const valid = await argon2.verify(customer.passwordHash, parsed.data.currentPassword);
  if (!valid) {
    res.status(401).json({
      error: 'INVALID_PASSWORD',
      message: 'كلمة المرور الحالية غير صحيحة.',
    });
    return;
  }

  customer.passwordHash = await argon2.hash(parsed.data.newPassword, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  await customer.save();

  res.json({ ok: true, message: 'تم تغيير كلمة المرور بنجاح.' });
});

accountRouter.get('/orders', async (req: AuthedRequest, res: Response) => {
  const orders = await Order.find({ customerId: req.customer!.sub })
    .sort({ createdAt: -1 })
    .select(
      'orderCode status zoneSnapshot.name subtotal giftWrapFee deliveryFee total depositDue depositPaid remainder items.productName items.quantity createdAt',
    )
    .lean();

  res.json({
    orders: orders.map((o) => ({
      orderCode: o.orderCode,
      status: o.status,
      statusLabel: ORDER_STATUS_LABELS[o.status],
      zoneName: o.zoneSnapshot.name,
      subtotal: o.subtotal,
      giftWrapFee: o.giftWrapFee,
      deliveryFee: o.deliveryFee,
      total: o.total,
      depositDue: o.depositDue,
      depositPaid: o.depositPaid,
      remainder: o.remainder,
      items: o.items.map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
      })),
      createdAt: o.createdAt,
    })),
  });
});

accountRouter.get('/orders/:orderCode', async (req: AuthedRequest, res: Response) => {
  const orderCode = String(req.params.orderCode ?? '').trim().toUpperCase();
  if (!orderCode) {
    res.status(400).json({ error: 'INVALID_ORDER_CODE', message: 'رقم الطلب مطلوب.' });
    return;
  }

  // Strictly enforce ownership: customerId must match the logged-in customer
  const order = await Order.findOne({
    orderCode,
    customerId: req.customer!.sub,
  })
    .select(
      'orderCode status zoneSnapshot.name subtotal giftWrapFee deliveryFee total depositDue depositPaid remainder productionStartedAt statusHistory items.productName items.quantity createdAt',
    )
    .lean();

  if (!order) {
    res.status(404).json({
      error: 'ORDER_NOT_FOUND',
      message: 'الطلب غير موجود ضمن طلبات هذا الحساب.',
    });
    return;
  }

  res.json({
    order: {
      orderCode: order.orderCode,
      status: order.status,
      statusLabel: ORDER_STATUS_LABELS[order.status],
      zoneName: order.zoneSnapshot.name,
      items: order.items.map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
      })),
      subtotal: order.subtotal,
      giftWrapFee: order.giftWrapFee,
      deliveryFee: order.deliveryFee,
      total: order.total,
      depositDue: order.depositDue,
      depositPaid: order.depositPaid,
      remainder: order.remainder,
      productionStartedAt: order.productionStartedAt,
      timeline: order.statusHistory.map((h) => ({
        status: h.status,
        label: ORDER_STATUS_LABELS[h.status],
        at: h.at,
      })),
      createdAt: order.createdAt,
    },
  });
});
