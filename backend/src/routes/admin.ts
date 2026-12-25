import argon2 from 'argon2';
import { Router, type Request, type Response } from 'express';
import {
  calculateCancellationRefund,
  checkOrderTransition,
  ORDER_STATUS_LABELS,
} from '../domain/orders.js';
import {
  ADMIN_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  clearAuthCookies,
  loginLimiter,
  requireAdmin,
  requireCsrf,
  setAuthCookies,
  signSessionToken,
  type AuthedRequest,
} from '../middleware/auth.js';
import { AdminUser, AuditLog } from '../models/admin.js';
import { Category, DeliveryZone, Product, Settings } from '../models/catalog.js';
import { Notification, notifyCustomer } from '../models/notification.js';
import { CustomRequest, Order, PaymentRecord } from '../models/orders.js';
import {
  createSignedUploadParams,
  deleteCloudinaryImages,
  getSignedPrivateImageUrl,
  isCloudinaryConfigured,
  validateUploadMeta,
} from '../services/cloudinary.js';
import {
  categorySchema,
  loginSchema,
  objectIdSchema,
  productSchema,
  quoteCustomRequestSchema,
  recordPaymentSchema,
  signUploadSchema,
  transitionOrderSchema,
  updateSettingsSchema,
  zoneSchema,
} from '../validation/schemas.js';

export const adminRouter = Router();

function firstZodMessage(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? 'البيانات المدخلة غير صالحة.';
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function logAudit(actor: string, action: string, entity: string, entityId: string) {
  await AuditLog.create({ actor, action, entity, entityId });
}

// --- Auth ---

adminRouter.post('/auth/login', loginLimiter, async (req: Request, res: Response) => {
  const rawBody = (req.body ?? {}) as Record<string, unknown>;
  const parsed = loginSchema.safeParse({
    identifier: rawBody.identifier ?? rawBody.username,
    password: rawBody.password,
  });
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const username = parsed.data.identifier.toLowerCase();
  const user = await AdminUser.findOne({ username, active: true }).lean();
  if (!user) {
    res.status(401).json({
      error: 'INVALID_CREDENTIALS',
      message: 'بيانات الدخول غير صحيحة.',
    });
    return;
  }

  const valid = await argon2.verify(user.passwordHash, parsed.data.password);
  if (!valid) {
    res.status(401).json({
      error: 'INVALID_CREDENTIALS',
      message: 'بيانات الدخول غير صحيحة.',
    });
    return;
  }

  const token = signSessionToken({
    sub: String(user._id),
    accountType: 'admin',
    username: user.username,
    name: user.name,
    role: user.role,
  });

  const csrfToken = setAuthCookies(res, token, 'admin');
  await logAudit(user.username, 'admin_login', 'AdminUser', String(user._id));

  res.json({
    role: 'admin',
    admin: {
      id: String(user._id),
      username: user.username,
      name: user.name,
      role: user.role,
    },
    csrfToken,
  });
});

adminRouter.post('/auth/logout', requireCsrf, (_req: Request, res: Response) => {
  clearAuthCookies(res);
  res.json({ ok: true, message: 'تم تسجيل الخروج بنجاح.' });
});

adminRouter.get('/auth/me', requireAdmin, (req: AuthedRequest, res: Response) => {
  let csrfToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  if (!csrfToken) {
    const token =
      (req.cookies?.[SESSION_COOKIE_NAME] as string | undefined) ??
      (req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined);
    if (token) {
      csrfToken = setAuthCookies(res, token, 'admin');
    }
  }
  res.json({ admin: req.admin, csrfToken });
});

// Protect all remaining admin endpoints with JWT cookie + CSRF for mutations
adminRouter.use(requireAdmin);
adminRouter.use(requireCsrf);

// --- Orders ---

adminRouter.get('/orders', async (req: AuthedRequest, res: Response) => {
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';

  const filter: Record<string, unknown> = {};
  if (status && status in ORDER_STATUS_LABELS) {
    filter.status = status;
  }
  if (q) {
    const safe = escapeRegex(q);
    filter.$or = [
      { orderCode: { $regex: safe, $options: 'i' } },
      { customerName: { $regex: safe, $options: 'i' } },
      { mobile: { $regex: safe, $options: 'i' } },
    ];
  }

  const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  res.json({
    orders: orders.map((o) => ({
      ...o,
      statusLabel: ORDER_STATUS_LABELS[o.status],
    })),
  });
});

adminRouter.get('/orders/:id', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف الطلب غير صالح.' });
    return;
  }

  const order = await Order.findById(idCheck.data).lean();
  if (!order) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'الطلب غير موجود.' });
    return;
  }

  const payments = await PaymentRecord.find({ order: order._id }).sort({ createdAt: -1 }).lean();
  const refundInfo = calculateCancellationRefund({
    depositPaid: order.depositPaid,
    productionStartedAt: order.productionStartedAt,
  });

  res.json({
    order: {
      ...order,
      statusLabel: ORDER_STATUS_LABELS[order.status],
    },
    payments,
    cancellationPolicy: refundInfo,
  });
});

adminRouter.post('/orders/:id/status', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف الطلب غير صالح.' });
    return;
  }

  const parsed = transitionOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const order = await Order.findById(idCheck.data);
  if (!order) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'الطلب غير موجود.' });
    return;
  }

  const check = checkOrderTransition({
    from: order.status,
    to: parsed.data.status,
    depositPaid: order.depositPaid,
    depositDue: order.depositDue,
    productionStartedAt: order.productionStartedAt,
  });

  if (!check.allowed) {
    res.status(409).json({
      error: 'INVALID_TRANSITION',
      message: check.reason ?? 'لا يمكن تغيير حالة الطلب لهذه الحالة.',
    });
    return;
  }

  const now = new Date();
  order.status = parsed.data.status;

  if (check.setsProductionStartedAt && !order.productionStartedAt) {
    order.productionStartedAt = now;
  }

  if (parsed.data.status === 'cancelled') {
    const refund = calculateCancellationRefund({
      depositPaid: order.depositPaid,
      productionStartedAt: order.productionStartedAt,
    });
    order.cancellationRefundNote = refund.note;
  }

  order.statusHistory.push({
    status: parsed.data.status,
    at: now,
    by: req.admin!.username,
    note: parsed.data.note,
  });

  await order.save();
  await logAudit(req.admin!.username, `status:${parsed.data.status}`, 'Order', String(order._id));
  await notifyCustomer(order.customerId, {
    type: 'order_status',
    title: 'تحديث حالة الطلب',
    message:
      order.status === 'awaiting_deposit'
        ? `طلبك ${order.orderCode} بانتظار العربون علشان نبدأ نشتغل عليه. ابعت العربون على إنستاباي وابعت صورة التحويل على واتساب، وأول ما يوصل هنبدأ التنفيذ على طول.`
        : `طلبك ${order.orderCode} أصبح الآن: ${ORDER_STATUS_LABELS[order.status]}.`,
    link: '/account',
    entityType: 'order',
    entityId: String(order._id),
  });

  res.json({
    order: {
      ...order.toObject(),
      statusLabel: ORDER_STATUS_LABELS[order.status],
    },
  });
});

adminRouter.post('/orders/:id/payments', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف الطلب غير صالح.' });
    return;
  }

  const parsed = recordPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const order = await Order.findById(idCheck.data);
  if (!order) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'الطلب غير موجود.' });
    return;
  }

  if (parsed.data.type === 'refund' && order.productionStartedAt !== null) {
    res.status(409).json({
      error: 'DEPOSIT_NON_REFUNDABLE',
      message: 'لا يمكن تسجيل استرداد عربون بعد بدء التنفيذ وفق السياسة المعتمدة.',
    });
    return;
  }

  const record = await PaymentRecord.create({
    order: order._id,
    amount: parsed.data.amount,
    type: parsed.data.type,
    method: parsed.data.method,
    referenceNote: parsed.data.referenceNote,
    recordedBy: req.admin!.username,
  });

  const depositWasConfirmed = order.depositPaid >= order.depositDue;
  if (parsed.data.type === 'deposit') {
    order.depositPaid += parsed.data.amount;
    order.remainder = Math.max(0, order.total - order.depositPaid);

    // Advance order cleanly through valid statuses when full deposit is recorded
    if (order.depositPaid >= order.depositDue) {
      const now = new Date();
      if (order.status === 'pending_confirmation') {
        order.status = 'awaiting_deposit';
        order.statusHistory.push({
          status: 'awaiting_deposit',
          at: now,
          by: req.admin!.username,
          note: 'تأكيد تلقائي عند تسجيل العربون.',
        });
      }
      if (order.status === 'awaiting_deposit') {
        order.status = 'deposit_confirmed';
        order.statusHistory.push({
          status: 'deposit_confirmed',
          at: now,
          by: req.admin!.username,
          note: 'تم تأكيد استلام العربون.',
        });
      }
    }
  } else if (parsed.data.type === 'remainder') {
    order.remainder = Math.max(0, order.remainder - parsed.data.amount);
  } else if (parsed.data.type === 'refund') {
    order.depositPaid = Math.max(0, order.depositPaid - parsed.data.amount);
    order.remainder = Math.max(0, order.total - order.depositPaid);
  }

  await order.save();
  await logAudit(req.admin!.username, `payment:${parsed.data.type}`, 'Order', String(order._id));
  if (
    parsed.data.type === 'deposit' &&
    !depositWasConfirmed &&
    order.depositPaid >= order.depositDue
  ) {
    await notifyCustomer(order.customerId, {
      type: 'deposit_confirmed',
      title: 'تم تأكيد العربون',
      message: `تم تأكيد عربون طلبك ${order.orderCode} وسيبدأ التنفيذ.`,
      link: '/account',
      entityType: 'order',
      entityId: String(order._id),
    });
  }

  res.status(201).json({
    payment: record,
    order: {
      ...order.toObject(),
      statusLabel: ORDER_STATUS_LABELS[order.status],
    },
  });
});

// --- Categories & Products ---

function makeSlugCandidate(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (ascii.length >= 2) return ascii;
  return `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

adminRouter.get('/categories', async (_req: AuthedRequest, res: Response) => {
  const [categories, counts] = await Promise.all([
    Category.find().sort({ sortOrder: 1, name: 1 }).lean(),
    Product.aggregate<{ _id: unknown; count: number }>([
      { $match: { deletedAt: null } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  const enriched = categories.map((cat) => ({
    ...cat,
    productCount: countMap.get(String(cat._id)) ?? 0,
  }));

  res.json({ categories: enriched });
});

adminRouter.post('/categories', async (req: AuthedRequest, res: Response) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const nameDuplicate = await Category.exists({
    name: { $regex: `^${escapeRegex(parsed.data.name)}$`, $options: 'i' },
  });
  if (nameDuplicate) {
    res.status(409).json({
      error: 'CATEGORY_DUPLICATE',
      message: 'يوجد فئة أخرى بنفس الاسم.',
    });
    return;
  }

  let slug = parsed.data.slug?.trim() || '';
  if (slug) {
    const slugDuplicate = await Category.exists({ slug });
    if (slugDuplicate) {
      res.status(409).json({
        error: 'SLUG_TAKEN',
        message: 'يوجد فئة أخرى بنفس الرابط المختصر.',
      });
      return;
    }
  } else {
    slug = makeSlugCandidate(parsed.data.name);
    while (await Category.exists({ slug })) {
      slug = `${makeSlugCandidate(parsed.data.name).slice(0, 40)}-${Math.random().toString(36).slice(2, 6)}`;
    }
  }

  const category = await Category.create({
    name: parsed.data.name,
    slug,
    line: parsed.data.line,
    description: parsed.data.description,
    active: parsed.data.active,
    sortOrder: parsed.data.sortOrder,
  });

  await logAudit(req.admin!.username, 'create', 'Category', String(category._id));
  res.status(201).json({ category: { ...category.toObject(), productCount: 0 } });
});

adminRouter.patch('/categories/:id', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف الفئة غير صالح.' });
    return;
  }

  const parsed = categorySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  if (parsed.data.name) {
    const nameDuplicate = await Category.exists({
      _id: { $ne: idCheck.data },
      name: { $regex: `^${escapeRegex(parsed.data.name)}$`, $options: 'i' },
    });
    if (nameDuplicate) {
      res.status(409).json({
        error: 'CATEGORY_DUPLICATE',
        message: 'يوجد فئة أخرى بنفس الاسم.',
      });
      return;
    }
  }

  const updates: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.slug === '') {
    delete updates.slug;
  } else if (parsed.data.slug) {
    const slugDuplicate = await Category.exists({
      _id: { $ne: idCheck.data },
      slug: parsed.data.slug,
    });
    if (slugDuplicate) {
      res.status(409).json({
        error: 'SLUG_TAKEN',
        message: 'يوجد فئة أخرى بنفس الرابط المختصر.',
      });
      return;
    }
  }

  const category = await Category.findByIdAndUpdate(
    idCheck.data,
    { $set: updates },
    { returnDocument: 'after', runValidators: true },
  );
  if (!category) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'الفئة غير موجودة.' });
    return;
  }

  const productCount = await Product.countDocuments({ category: category._id, deletedAt: null });
  await logAudit(req.admin!.username, 'update', 'Category', String(category._id));
  res.json({ category: { ...category.toObject(), productCount } });
});

adminRouter.delete('/categories/:id', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف الفئة غير صالح.' });
    return;
  }

  const category = await Category.findById(idCheck.data);
  if (!category) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'الفئة غير موجودة.' });
    return;
  }

  const hasProducts = await Product.exists({ category: category._id, deletedAt: null });
  if (hasProducts) {
    res.status(409).json({
      error: 'CATEGORY_HAS_PRODUCTS',
      message:
        'لا يمكن حذف هذه الفئة لوجود منتجات مرتبطة بها. يرجى نقل المنتجات أو حذفها أولا، أو تعطيل الفئة مؤقتا.',
    });
    return;
  }

  const categoryName = category.name;
  const categoryId = String(category._id);
  await Category.deleteOne({ _id: category._id });
  await logAudit(req.admin!.username, `delete:${categoryName}`.slice(0, 80), 'Category', categoryId);

  res.json({
    ok: true,
    message: `تم حذف الفئة «${categoryName}» بنجاح.`,
  });
});

adminRouter.get('/products', async (_req: AuthedRequest, res: Response) => {
  const products = await Product.find({ deletedAt: null })
    .populate('category', 'name slug line')
    .sort({ sortOrder: 1, createdAt: -1 })
    .lean();
  res.json({ products });
});

adminRouter.post('/products', async (req: AuthedRequest, res: Response) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const exists = await Product.exists({ slug: parsed.data.slug });
  if (exists) {
    res.status(409).json({
      error: 'SLUG_TAKEN',
      message: 'يوجد منتج آخر بنفس الرابط المختصر.',
    });
    return;
  }

  const product = await Product.create(parsed.data);
  await logAudit(req.admin!.username, 'create', 'Product', String(product._id));
  res.status(201).json({ product });
});

adminRouter.patch('/products/:id', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف المنتج غير صالح.' });
    return;
  }

  const parsed = productSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const product = await Product.findByIdAndUpdate(
    idCheck.data,
    { $set: parsed.data },
    { returnDocument: 'after', runValidators: true },
  );
  if (!product) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'المنتج غير موجود.' });
    return;
  }

  await logAudit(req.admin!.username, 'update', 'Product', String(product._id));
  res.json({ product });
});

adminRouter.delete('/products/:id', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف المنتج غير صالح.' });
    return;
  }

  const product = await Product.findById(idCheck.data);
  if (!product || product.deletedAt) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'المنتج غير موجود.' });
    return;
  }

  const hasOrders = await Order.exists({ 'items.productId': product._id });

  if (hasOrders) {
    // Archive / soft-delete to preserve order history & snapshots
    product.active = false;
    product.deletedAt = new Date();
    await product.save();

    await logAudit(
      req.admin!.username,
      `archive:${product.name}`.slice(0, 80),
      'Product',
      String(product._id),
    );

    res.json({
      ok: true,
      mode: 'archived',
      message: `تم حذف «${product.name}» من المتجر مع الإبقاء على سجل الطلبات السابقة.`,
    });
    return;
  }

  const publicIds = product.images.map((img) => img.publicId);
  const productName = product.name;
  const productId = String(product._id);

  await Product.deleteOne({ _id: product._id });

  // Best-effort Cloudinary cleanup; never fail the delete if Cloudinary fails
  const cloudinaryResult = await deleteCloudinaryImages(publicIds);

  await logAudit(
    req.admin!.username,
    `delete:${productName}`.slice(0, 80),
    'Product',
    productId,
  );

  res.json({
    ok: true,
    mode: 'deleted',
    cloudinaryFailedCount: cloudinaryResult.failed.length,
    message:
      cloudinaryResult.failed.length > 0
        ? `تم حذف «${productName}» نهائيا، مع تعذر إزالة بعض الصور من خدمة التخزين.`
        : `تم حذف «${productName}» نهائيا بنجاح.`,
  });
});

// --- Delivery Zones ---

adminRouter.get('/delivery-zones', async (_req: AuthedRequest, res: Response) => {
  const zones = await DeliveryZone.find().sort({ sortOrder: 1, name: 1 }).lean();
  res.json({ zones });
});

adminRouter.post('/delivery-zones', async (req: AuthedRequest, res: Response) => {
  const parsed = zoneSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const zone = await DeliveryZone.create(parsed.data);
  await logAudit(req.admin!.username, 'create', 'DeliveryZone', String(zone._id));
  res.status(201).json({ zone });
});

adminRouter.patch('/delivery-zones/:id', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف المنطقة غير صالح.' });
    return;
  }

  const parsed = zoneSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const zone = await DeliveryZone.findByIdAndUpdate(
    idCheck.data,
    { $set: parsed.data },
    { returnDocument: 'after', runValidators: true },
  );
  if (!zone) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'المنطقة غير موجودة.' });
    return;
  }

  await logAudit(req.admin!.username, 'update', 'DeliveryZone', String(zone._id));
  res.json({ zone });
});

adminRouter.delete('/delivery-zones/:id', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف المنطقة غير صالح.' });
    return;
  }

  const zone = await DeliveryZone.findByIdAndUpdate(
    idCheck.data,
    { $set: { active: false } },
    { returnDocument: 'after' },
  );
  if (!zone) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'المنطقة غير موجودة.' });
    return;
  }

  await logAudit(req.admin!.username, 'disable', 'DeliveryZone', String(zone._id));
  res.json({ ok: true, zone });
});

// --- Settings ---

adminRouter.get('/settings', async (_req: AuthedRequest, res: Response) => {
  let settings = await Settings.findOne({ key: 'default' }).lean();
  if (!settings) {
    settings = await Settings.create({ key: 'default' });
  }
  res.json({ settings });
});

adminRouter.patch('/settings', async (req: AuthedRequest, res: Response) => {
  const parsed = updateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const settings = await Settings.findOneAndUpdate(
    { key: 'default' },
    { $set: parsed.data },
    { returnDocument: 'after', upsert: true, runValidators: true },
  );

  await logAudit(req.admin!.username, 'update', 'Settings', 'default');
  res.json({ settings });
});

// --- Custom Requests ---

adminRouter.get('/custom-requests', async (req: AuthedRequest, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const filter: Record<string, unknown> = {};
  if (q) {
    const safe = escapeRegex(q);
    filter.$or = [
      { requestCode: { $regex: safe, $options: 'i' } },
      { customerName: { $regex: safe, $options: 'i' } },
      { mobile: { $regex: safe, $options: 'i' } },
    ];
  }

  const requests = await CustomRequest.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  const canSign = isCloudinaryConfigured();

  res.json({
    requests: requests.map((r) => ({
      ...r,
      referenceImageUrls: canSign
        ? r.referenceImageIds.map((id) => getSignedPrivateImageUrl(id))
        : [],
    })),
  });
});

adminRouter.patch('/custom-requests/:id', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف الطلب الخاص غير صالح.' });
    return;
  }

  const parsed = quoteCustomRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const existing = await CustomRequest.findById(idCheck.data);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'طلب التصميم الخاص غير موجود.' });
    return;
  }

  // نفس دورة حياة الطلب العادي: تسعير، موافقة الزبون، عربون، تنفيذ، توصيل، تسليم.
  const ALLOWED: Record<string, string[]> = {
    new: ['quoted', 'rejected'],
    quoted: ['quoted', 'rejected'],
    accepted: ['deposit_confirmed', 'cancelled'],
    deposit_confirmed: ['in_production', 'cancelled'],
    in_production: ['ready', 'cancelled'],
    ready: ['out_for_delivery', 'cancelled'],
    out_for_delivery: ['delivered', 'ready'],
    delivered: [],
    rejected: [],
    cancelled: [],
  };
  if (!ALLOWED[existing.status]?.includes(parsed.data.status)) {
    res.status(409).json({
      error: 'INVALID_TRANSITION',
      message: 'لا يمكن نقل طلب التصميم الخاص إلى هذه الحالة من حالته الحالية.',
    });
    return;
  }

  const update: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.status === 'deposit_confirmed') {
    update.depositPaid = existing.quotedDeposit ?? 0;
  }

  const updated = await CustomRequest.findByIdAndUpdate(
    idCheck.data,
    { $set: update },
    { returnDocument: 'after', runValidators: true },
  );
  if (!updated) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'طلب التصميم الخاص غير موجود.' });
    return;
  }

  await logAudit(req.admin!.username, `custom_${updated.status}`, 'CustomRequest', String(updated._id));

  const codeLabel = updated.requestCode ? ` (${updated.requestCode})` : '';
  const CUSTOM_NOTIFICATIONS: Record<string, { title: string; message: string }> = {
    quoted: {
      title: `وصل السعر المقترح لطلبك الخاص${codeLabel}`,
      message: `السعر المقترح ${updated.quotedPrice} ج.م. والعربون ${updated.quotedDeposit} ج.م. ومدة التنفيذ ${updated.quotedLeadTime}. افتح حسابك للموافقة أو الرفض.`,
    },
    rejected: {
      title: `تعذر تنفيذ طلب التصميم الخاص${codeLabel}`,
      message: 'بعد مراجعة طلب التصميم الخاص تعذر تنفيذه حاليا. يمكنك التواصل عبر واتساب لبحث بديل.',
    },
    deposit_confirmed: {
      title: `تم تأكيد عربون طلبك الخاص${codeLabel}`,
      message: 'وصل العربون وتم تأكيده. الخطوة التالية بدء التنفيذ.',
    },
    in_production: {
      title: `بدأ تنفيذ طلبك الخاص${codeLabel}`,
      message: 'طلب التصميم الخاص قيد التنفيذ الآن.',
    },
    ready: {
      title: `طلبك الخاص جاهز للتوصيل${codeLabel}`,
      message: 'تم تجهيز طلب التصميم الخاص وهو جاهز للتوصيل.',
    },
    out_for_delivery: {
      title: `طلبك الخاص خرج للتوصيل${codeLabel}`,
      message: 'طلب التصميم الخاص في الطريق إليك، والمتبقي يدفع عند الاستلام.',
    },
    delivered: {
      title: `تم تسليم طلبك الخاص${codeLabel}`,
      message: 'تم تسليم طلب التصميم الخاص بنجاح. شكرا لطلبك من Petal.',
    },
    cancelled: {
      title: `تم إلغاء طلبك الخاص${codeLabel}`,
      message: 'تم إلغاء طلب التصميم الخاص. للاستفسار تواصل عبر واتساب.',
    },
  };
  const notice = CUSTOM_NOTIFICATIONS[updated.status];
  if (notice) {
    await notifyCustomer(updated.customerId, {
      type: updated.status === 'quoted' ? 'custom_quote' : 'order_status',
      title: notice.title,
      message: notice.message,
      link: '/account?tab=custom',
      entityType: 'custom_request',
      entityId: String(updated._id),
    });
  }
  res.json({ request: updated });
});

// --- Notifications ---

adminRouter.get('/notifications', async (_req: AuthedRequest, res: Response) => {
  const notifications = await Notification.find({ audience: 'admin' })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  const unreadCount = await Notification.countDocuments({ audience: 'admin', readAt: null });
  res.json({
    notifications: notifications.map((n) => ({ ...n, id: String(n._id) })),
    unreadCount,
  });
});

adminRouter.patch('/notifications/:id/read', async (req: AuthedRequest, res: Response) => {
  const idCheck = objectIdSchema.safeParse(req.params.id);
  if (!idCheck.success) {
    res.status(400).json({ error: 'INVALID_ID', message: 'معرف الإشعار غير صالح.' });
    return;
  }
  await Notification.updateOne(
    { _id: idCheck.data, audience: 'admin', readAt: null },
    { $set: { readAt: new Date() } },
  );
  res.json({ ok: true });
});

adminRouter.post('/notifications/read-all', async (_req: AuthedRequest, res: Response) => {
  await Notification.updateMany(
    { audience: 'admin', readAt: null },
    { $set: { readAt: new Date() } },
  );
  res.json({ ok: true });
});

// --- Reports ---

adminRouter.get('/reports/summary', async (_req: AuthedRequest, res: Response) => {
  const [totalOrders, paidOrders, cancelledOrders, aggregates] = await Promise.all([
    Order.countDocuments(),
    Order.countDocuments({ depositPaid: { $gt: 0 }, status: { $ne: 'cancelled' } }),
    Order.countDocuments({ status: 'cancelled' }),
    Order.aggregate<{
      depositsCollected: number;
      remaindersDue: number;
      totalSales: number;
    }>([
      { $match: { status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: null,
          depositsCollected: { $sum: '$depositPaid' },
          remaindersDue: { $sum: '$remainder' },
          totalSales: { $sum: '$total' },
        },
      },
    ]),
  ]);

  const summary = aggregates[0] ?? {
    depositsCollected: 0,
    remaindersDue: 0,
    totalSales: 0,
  };

  res.json({
    report: {
      totalOrders,
      paidOrders,
      cancelledOrders,
      depositsCollected: summary.depositsCollected,
      remaindersDue: summary.remaindersDue,
      totalSales: summary.totalSales,
    },
  });
});

// --- Cloudinary Signed Upload Authorization ---

adminRouter.post('/uploads/sign', (req: AuthedRequest, res: Response) => {
  if (!isCloudinaryConfigured()) {
    res.status(503).json({
      error: 'UPLOAD_NOT_CONFIGURED',
      message: 'إعدادات Cloudinary غير مكتملة في ملف البيئة.',
    });
    return;
  }

  const parsed = signUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const metaCheck = validateUploadMeta(parsed.data);
  if (!metaCheck.ok) {
    res.status(400).json({ error: 'INVALID_UPLOAD', message: metaCheck.message });
    return;
  }

  const upload = createSignedUploadParams(parsed.data.purpose);
  res.json({ upload });
});
