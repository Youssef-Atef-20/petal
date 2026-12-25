import argon2 from 'argon2';
import { Router, type Response } from 'express';
import mongoose from 'mongoose';
import { ORDER_STATUS_LABELS, normalizeEgyptianPhone } from '../domain/orders.js';
import { requireCsrf, requireCustomer, type AuthedRequest } from '../middleware/auth.js';
import { DeliveryZone } from '../models/catalog.js';
import { Customer } from '../models/customer.js';
import { Notification, notifyAdmin } from '../models/notification.js';
import { CustomRequest, Order } from '../models/orders.js';
import { getSignedPrivateImageUrl, isCloudinaryConfigured } from '../services/cloudinary.js';
import {
  changePasswordSchema,
  customerQuoteDecisionSchema,
  objectIdSchema,
  updateProfileSchema,
} from '../validation/schemas.js';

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

// --- Customer custom requests and quote decision ---

accountRouter.get('/custom-requests', async (req: AuthedRequest, res: Response) => {
  const requests = await CustomRequest.find({ customerId: req.customer!.sub })
    .sort({ createdAt: -1 })
    .select(
      'requestCode description referenceImageIds status quotedPrice quotedLeadTime quotedDeposit depositPaid quoteNote customerDecisionAt createdAt updatedAt',
    )
    .lean();

  const canSign = isCloudinaryConfigured();

  res.json({
    requests: requests.map((r) => ({
      id: String(r._id),
      requestCode: r.requestCode ?? null,
      description: r.description,
      referenceImageUrls: canSign
        ? (r.referenceImageIds ?? []).map((id) => getSignedPrivateImageUrl(id))
        : [],
      status: r.status,
      quotedPrice: r.quotedPrice ?? null,
      quotedLeadTime: r.quotedLeadTime ?? null,
      quotedDeposit: r.quotedDeposit ?? null,
      depositPaid: r.depositPaid ?? 0,
      quoteNote: r.quoteNote ?? '',
      customerDecisionAt: r.customerDecisionAt ?? null,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    })),
  });
});

accountRouter.post(
  '/custom-requests/:id/decision',
  async (req: AuthedRequest, res: Response) => {
    const idCheck = objectIdSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      res.status(400).json({ error: 'INVALID_ID', message: 'معرف الطلب الخاص غير صالح.' });
      return;
    }

    const parsed = customerQuoteDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
      return;
    }

    // Only the owner can decide, and only while a quote is waiting
    const updated = await CustomRequest.findOneAndUpdate(
      { _id: idCheck.data, customerId: req.customer!.sub, status: 'quoted' },
      { $set: { status: parsed.data.decision, customerDecisionAt: new Date() } },
      { returnDocument: 'after', runValidators: true },
    );

    if (!updated) {
      res.status(409).json({
        error: 'QUOTE_NOT_AVAILABLE',
        message: 'هذا السعر المقترح غير متاح للموافقة أو الرفض حاليا.',
      });
      return;
    }

    const accepted = parsed.data.decision === 'accepted';
    const codeLabel = updated.requestCode ? ` (${updated.requestCode})` : '';
    await notifyAdmin({
      type: accepted ? 'custom_quote_accepted' : 'custom_quote_rejected',
      title: accepted ? 'الزبون وافق على السعر المقترح' : 'الزبون رفض السعر المقترح',
      message: accepted
        ? `وافق ${updated.customerName} على سعر الطلب الخاص${codeLabel} ${updated.quotedPrice} ج.م. والعربون ${updated.quotedDeposit} ج.م.`
        : `رفض ${updated.customerName} السعر المقترح للطلب الخاص${codeLabel} ${updated.quotedPrice} ج.م.`,
      link: '/admin/custom-requests',
      entityType: 'custom_request',
      entityId: String(updated._id),
    });

    res.json({
      request: {
        id: String(updated._id),
        status: updated.status,
        message: accepted
          ? 'بانتظار العربون علشان نبدأ نشتغل على طلبك. تواصل معانا على واتساب لتأكيد التحويل، وأول ما يوصل هنبدأ التنفيذ على طول.'
          : 'تم رفض السعر المقترح.',
      },
    });
  },
);

// --- Customer notifications ---

accountRouter.get('/notifications', async (req: AuthedRequest, res: Response) => {
  const filter = { audience: 'customer' as const, customerId: req.customer!.sub };
  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .select('type title message link readAt createdAt')
      .lean(),
    Notification.countDocuments({ ...filter, readAt: null }),
  ]);
  res.json({ notifications, unreadCount });
});

accountRouter.patch('/notifications/:id/read', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف الإشعار غير صالح.' });
    return;
  }
  await Notification.updateOne(
    {
      _id: idCheck.data,
      audience: 'customer',
      customerId: req.customer!.sub,
      readAt: null,
    },
    { $set: { readAt: new Date() } },
  );
  res.json({ ok: true });
});

accountRouter.post('/notifications/read-all', async (req: AuthedRequest, res: Response) => {
  await Notification.updateMany(
    { audience: 'customer', customerId: req.customer!.sub, readAt: null },
    { $set: { readAt: new Date() } },
  );
  res.json({ ok: true });
});