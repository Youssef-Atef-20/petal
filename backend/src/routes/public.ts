import mongoose from 'mongoose';
import { Router, type Request, type Response } from 'express';
import {
  buildWhatsappSummaryUrl,
  calculateOrderMoney,
  generateCustomRequestCode,
  generateOrderCode,
  normalizeEgyptianPhone,
  ORDER_STATUS_LABELS,
} from '../domain/orders.js';
import { requireCsrf, requireCustomer, orderCreateLimiter, trackLimiter, type AuthedRequest } from '../middleware/auth.js';
import { Category, DeliveryZone, Product, Settings } from '../models/catalog.js';
import { notifyAdmin } from '../models/notification.js';
import { CustomRequest, Order } from '../models/orders.js';
import {
  createSignedUploadParams,
  isCloudinaryConfigured,
  validateUploadMeta,
} from '../services/cloudinary.js';
import {
  createCustomRequestSchema,
  createOrderSchema,
  signUploadSchema,
  trackOrderSchema,
} from '../validation/schemas.js';

export const publicRouter = Router();

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function firstZodMessage(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? 'البيانات المدخلة غير صالحة.';
}

async function getOrCreateSettings() {
  let settings = await Settings.findOne({ key: 'default' }).lean();
  if (!settings) {
    settings = await Settings.create({ key: 'default' });
  }
  return settings;
}

publicRouter.get('/categories', async (_req: Request, res: Response) => {
  const categories = await Category.find({ active: true })
    .sort({ sortOrder: 1, name: 1 })
    .select('name slug description sortOrder')
    .lean();
  res.json({ categories });
});

publicRouter.get('/products', async (req: Request, res: Response) => {
  const categoryParam = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const sortParam = typeof req.query.sort === 'string' ? req.query.sort : 'sort';

  const productMatch: Record<string, unknown> = {
    active: true,
    deletedAt: null,
  };

  if (q) {
    const safe = escapeRegex(q);
    productMatch.$or = [
      { name: { $regex: safe, $options: 'i' } },
      { shortDescription: { $regex: safe, $options: 'i' } },
      { description: { $regex: safe, $options: 'i' } },
    ];
  }

  let sort: Record<string, 1 | -1> = { sortOrder: 1, createdAt: -1 };
  if (sortParam === 'price_asc') sort = { basePrice: 1 };
  if (sortParam === 'price_desc') sort = { basePrice: -1 };
  if (sortParam === 'newest') sort = { createdAt: -1 };

  const pipeline: mongoose.PipelineStage[] = [
    { $match: productMatch },
    {
      $lookup: {
        from: Category.collection.name,
        localField: 'category',
        foreignField: '_id',
        as: 'categoryDoc',
      },
    },
    { $unwind: '$categoryDoc' },
    { $match: { 'categoryDoc.active': true } },
  ];

  if (categoryParam && categoryParam !== 'all') {
    const categoryOr: Record<string, unknown>[] = [{ 'categoryDoc.slug': categoryParam }];
    if (mongoose.Types.ObjectId.isValid(categoryParam)) {
      categoryOr.push({ 'categoryDoc._id': new mongoose.Types.ObjectId(categoryParam) });
    }
    if (categoryParam === 'accessory' || categoryParam === 'mug') {
      // Legacy links from before independent categories
      categoryOr.push({ line: categoryParam });
    }
    pipeline.push({ $match: { $or: categoryOr } });
  }

  pipeline.push(
    { $sort: sort },
    {
      $project: {
        name: 1,
        slug: 1,
        shortDescription: 1,
        basePrice: 1,
        badge: 1,
        images: 1,
        leadTimeDaysMin: 1,
        leadTimeDaysMax: 1,
        sortOrder: 1,
        category: {
          _id: '$categoryDoc._id',
          name: '$categoryDoc.name',
          slug: '$categoryDoc.slug',
        },
      },
    },
  );

  const products = await Product.aggregate(pipeline);

  res.json({ products });
});

publicRouter.get('/products/:slug', async (req: Request, res: Response) => {
  const slug = String(req.params.slug ?? '').trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(slug)) {
    res.status(400).json({ error: 'INVALID_SLUG', message: 'رابط المنتج غير صالح.' });
    return;
  }

  const product = await Product.findOne({ slug, active: true, deletedAt: null })
    .populate('category', 'name slug active')
    .lean();

  const categoryObj = product?.category as { active?: boolean } | null | undefined;
  if (!product || categoryObj?.active === false) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'المنتج غير موجود أو غير متاح حاليا.' });
    return;
  }

  res.json({ product });
});

publicRouter.get('/delivery-zones', async (_req: Request, res: Response) => {
  const zones = await DeliveryZone.find({ active: true })
    .sort({ sortOrder: 1, name: 1 })
    .select('name fee')
    .lean();
  res.json({ zones });
});

publicRouter.get('/settings', async (_req: Request, res: Response) => {
  const settings = await getOrCreateSettings();
  res.json({
    settings: {
      storeOpen: settings.storeOpen,
      giftWrappingFee: settings.giftWrappingFee,
      whatsappNumber: settings.whatsappNumber || '201220959259',
      facebookUrl: settings.facebookUrl || 'https://facebook.com/share/1QKgPxpRPH',
      announcementText: settings.announcementText,
      policyVersion: settings.policyVersion,
      instapayDetails: settings.instapayDetails,
      hasInstapayDetails: Boolean(settings.instapayDetails),
    },
  });
});

publicRouter.post('/orders', orderCreateLimiter, requireCustomer, requireCsrf, async (req: AuthedRequest, res: Response) => {
  const idempotencyKey = req.header('Idempotency-Key')?.trim();
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 120) {
    res.status(400).json({
      error: 'IDEMPOTENCY_KEY_REQUIRED',
      message: 'مفتاح منع التكرار مطلوب لإرسال الطلب.',
    });
    return;
  }

  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: firstZodMessage(parsed.error),
    });
    return;
  }

  const data = parsed.data;

  // Return existing order cleanly on retry (idempotent),
  // only when the retry belongs to the same customer and mobile number
  const existing = await Order.findOne({ idempotencyKey }).lean();
  if (existing) {
    if (
      !existing.customerId ||
      String(existing.customerId) !== req.customer!.sub ||
      existing.mobile !== normalizeEgyptianPhone(data.mobile)
    ) {
      res.status(409).json({
        error: 'IDEMPOTENCY_CONFLICT',
        message: 'تعذر إتمام الطلب الآن، يرجى المحاولة مرة أخرى.',
      });
      return;
    }
    const settings = await getOrCreateSettings();
    res.status(200).json({
      reused: true,
      order: {
        orderCode: existing.orderCode,
        status: existing.status,
        statusLabel: ORDER_STATUS_LABELS[existing.status],
        zoneName: existing.zoneSnapshot.name,
        subtotal: existing.subtotal,
        giftWrapFee: existing.giftWrapFee,
        deliveryFee: existing.deliveryFee,
        total: existing.total,
        depositDue: existing.depositDue,
        remainder: existing.remainder,
        instapayDetails: settings.instapayDetails,
      },
      whatsappUrl: buildWhatsappSummaryUrl({
        whatsappNumber: settings.whatsappNumber || '201220959259',
        orderCode: existing.orderCode,
        zoneName: existing.zoneSnapshot.name,
        total: existing.total,
        depositDue: existing.depositDue,
      }),
    });
    return;
  }

  // Weekly capacity: only orders still being worked on count
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [settings, activeOrdersCount] = await Promise.all([
    getOrCreateSettings(),
    Order.countDocuments({
      status: {
        $in: [
          'pending_confirmation',
          'awaiting_deposit',
          'deposit_confirmed',
          'in_production',
          'ready',
          'out_for_delivery',
        ],
      },
      createdAt: { $gte: sevenDaysAgo },
    }),
  ]);

  if (!settings.storeOpen) {
    res.status(409).json({
      error: 'STORE_PAUSED',
      message: 'استقبال الطلبات الجديدة متوقف مؤقتا الآن. يمكن التواصل عبر واتساب للاستفسار.',
    });
    return;
  }

  if (settings.weeklyCapacity > 0 && activeOrdersCount >= settings.weeklyCapacity) {
    res.status(409).json({
      error: 'CAPACITY_FULL',
      message: 'وصلنا للحد الأقصى للطلبات هذا الأسبوع حفاظا على الجودة. من فضلك حاول لاحقا أو تواصل معنا على واتساب.',
    });
    return;
  }

  const productIds = data.items.map((item) => item.productId);
  const [zone, dbProducts] = await Promise.all([
    DeliveryZone.findOne({ _id: data.zoneId, active: true }).lean(),
    Product.find({
      _id: { $in: productIds },
      active: true,
      deletedAt: null,
    }).lean(),
  ]);

  if (!zone) {
    res.status(400).json({
      error: 'ZONE_UNAVAILABLE',
      message: 'منطقة التوصيل غير مفعلة حاليا داخل المنصورة.',
    });
    return;
  }

  const productMap = new Map(dbProducts.map((p) => [String(p._id), p]));

  const itemSnapshots = [];
  for (const reqItem of data.items) {
    const product = productMap.get(reqItem.productId);
    if (!product) {
      res.status(400).json({
        error: 'PRODUCT_UNAVAILABLE',
        message: 'أحد المنتجات في السلة غير متاح حاليا، يرجى تحديث السلة.',
      });
      return;
    }

    let deltaTotal = 0;
    const selectedMods = [];

    for (const mod of product.modifications) {
      if (mod.type === 'select') {
        const chosenId = reqItem.selectedChoices[mod.id];
        const choice = mod.choices.find((c) => c.id === chosenId);
        if (!choice) {
          if (mod.required) {
            res.status(400).json({
              error: 'MODIFICATION_REQUIRED',
              message: `يرجى اختيار "${mod.name}" للمنتج "${product.name}".`,
            });
            return;
          }
          continue;
        }
        deltaTotal += choice.priceDelta;
        selectedMods.push({
          groupId: mod.id,
          groupName: mod.name,
          valueLabel: choice.label,
          priceDelta: choice.priceDelta,
        });
      } else if (mod.type === 'text') {
        const textValue = (reqItem.textInputs[mod.id] ?? '').trim();
        if (mod.required && !textValue) {
          res.status(400).json({
            error: 'MODIFICATION_REQUIRED',
            message: `يرجى إدخال "${mod.name}" للمنتج "${product.name}".`,
          });
          return;
        }
        if (textValue) {
          const maxLen = mod.maxLength ?? 40;
          if (textValue.length > maxLen) {
            res.status(400).json({
              error: 'MODIFICATION_TOO_LONG',
              message: `النص في "${mod.name}" طويل جدا للمنتج "${product.name}".`,
            });
            return;
          }
          selectedMods.push({
            groupId: mod.id,
            groupName: mod.name,
            valueLabel: textValue,
            priceDelta: 0,
          });
        }
      }
    }

    const unitPrice = product.basePrice + deltaTotal;
    itemSnapshots.push({
      productId: product._id,
      productName: product.name,
      productSlug: product.slug,
      image: product.images[0]?.url ?? '',
      quantity: reqItem.quantity,
      baseUnitPrice: product.basePrice,
      unitPrice,
      modifications: selectedMods,
    });
  }

  const money = calculateOrderMoney({
    items: itemSnapshots.map((i) => ({ unitPrice: i.unitPrice, quantity: i.quantity })),
    giftWrapping: data.giftWrapping,
    giftWrappingFee: settings.giftWrappingFee,
    deliveryFee: zone.fee,
  });

  const normalizedMobile = normalizeEgyptianPhone(data.mobile);
  const now = new Date();
  let orderCode = generateOrderCode();
  for (let i = 0; i < 3; i++) {
    const taken = await Order.exists({ orderCode });
    if (!taken) break;
    orderCode = generateOrderCode();
  }

  const created = await Order.create({
    orderCode,
    idempotencyKey,
    customerId: req.customer!.sub,
    customerName: data.customerName,
    mobile: normalizedMobile,
    zoneSnapshot: {
      zoneId: zone._id,
      name: zone.name,
      fee: zone.fee,
    },
    address: data.address,
    notes: data.notes,
    items: itemSnapshots,
    giftWrapping: data.giftWrapping,
    giftWrapFee: money.giftWrapFee,
    giftMessage: data.giftMessage,
    subtotal: money.subtotal,
    deliveryFee: money.deliveryFee,
    total: money.total,
    depositDue: money.depositDue,
    depositPaid: 0,
    remainder: money.total,
    status: 'pending_confirmation',
    productionStartedAt: null,
    policyVersion: settings.policyVersion,
    policyAcceptedAt: now,
    statusHistory: [
      {
        status: 'pending_confirmation',
        at: now,
        by: 'customer',
        note: 'تم تسجيل الطلب من المتجر.',
      },
    ],
  });

  await notifyAdmin({
    type: 'order_created',
    title: 'طلب جديد',
    message: `طلب جديد رقم ${created.orderCode} من ${created.customerName} بإجمالي ${created.total} ج.م.`,
    link: `/admin/orders/${created._id}`,
    entityType: 'order',
    entityId: String(created._id),
  });

  res.status(201).json({
    reused: false,
    order: {
      orderCode: created.orderCode,
      status: created.status,
      statusLabel: ORDER_STATUS_LABELS[created.status],
      zoneName: created.zoneSnapshot.name,
      subtotal: created.subtotal,
      giftWrapFee: created.giftWrapFee,
      deliveryFee: created.deliveryFee,
      total: created.total,
      depositDue: created.depositDue,
      remainder: created.remainder,
      instapayDetails: settings.instapayDetails,
    },
    whatsappUrl: buildWhatsappSummaryUrl({
      whatsappNumber: settings.whatsappNumber || '201220959259',
      orderCode: created.orderCode,
      zoneName: created.zoneSnapshot.name,
      total: created.total,
      depositDue: created.depositDue,
    }),
  });
});

publicRouter.post('/orders/track', trackLimiter, async (req: Request, res: Response) => {
  const parsed = trackOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: firstZodMessage(parsed.error),
    });
    return;
  }

  const normalizedCode = parsed.data.orderCode.trim().toUpperCase();
  const normalizedMobile = normalizeEgyptianPhone(parsed.data.mobile);

  const order = await Order.findOne({ orderCode: normalizedCode, mobile: normalizedMobile })
    .select(
      'orderCode status zoneSnapshot.name subtotal giftWrapFee deliveryFee total depositDue depositPaid remainder productionStartedAt statusHistory items.productName items.quantity createdAt',
    )
    .lean();

  if (!order) {
    res.status(404).json({
      error: 'ORDER_NOT_FOUND',
      message: 'لم يتم العثور على طلب مطابق للبيانات المدخلة. يرجى التأكد من رقم الطلب ورقم الموبايل.',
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

publicRouter.post('/custom-requests', orderCreateLimiter, requireCustomer, requireCsrf, async (req: AuthedRequest, res: Response) => {
  const parsed = createCustomRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    const missingImage = parsed.error.issues.some((i) => i.path[0] === 'referenceImageIds');
    res.status(400).json({
      error: missingImage ? 'REFERENCE_IMAGE_REQUIRED' : 'VALIDATION_ERROR',
      message: firstZodMessage(parsed.error),
    });
    return;
  }

  let created = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      created = await CustomRequest.create({
        requestCode: generateCustomRequestCode(),
        customerId: req.customer!.sub,
        customerName: parsed.data.customerName,
        mobile: normalizeEgyptianPhone(parsed.data.mobile),
        description: parsed.data.description,
        referenceImageIds: parsed.data.referenceImageIds,
        status: 'new',
      });
      break;
    } catch (err) {
      const isDup =
        typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000;
      if (!isDup || attempt === 4) {
        throw err;
      }
    }
  }

  if (!created) {
    res.status(500).json({ error: 'CREATE_FAILED', message: 'تعذر حفظ الطلب الآن.' });
    return;
  }

  const codeLabel = created.requestCode ? ` رقم ${created.requestCode}` : '';
  await notifyAdmin({
    type: 'custom_request_created',
    title: 'طلب تصميم خاص جديد',
    message: `طلب تصميم خاص جديد${codeLabel} من ${created.customerName}: ${created.description.slice(0, 120)}`,
    link: '/admin/custom-requests',
    entityType: 'custom_request',
    entityId: String(created._id),
  });

  res.status(201).json({
    request: {
      id: String(created._id),
      requestCode: created.requestCode,
      status: created.status,
      linkedToAccount: true,
      message:
        'تم استلام طلب التصميم الخاص بنجاح. سيظهر السعر المقترح في حسابك وفي الإشعارات بعد مراجعته.',
    },
  });
});

publicRouter.post('/uploads/custom-reference', orderCreateLimiter, requireCustomer, requireCsrf, (req: Request, res: Response) => {
  if (!isCloudinaryConfigured()) {
    res.status(503).json({
      error: 'UPLOAD_NOT_CONFIGURED',
      message: 'خدمة رفع الصور غير مفعلة حاليا. يمكن وصف الفكرة أو إرسال الصورة عبر واتساب.',
    });
    return;
  }

  const parsed = signUploadSchema.safeParse({
    ...req.body,
    purpose: 'custom_reference',
  });
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const metaCheck = validateUploadMeta(parsed.data);
  if (!metaCheck.ok) {
    res.status(400).json({ error: 'INVALID_UPLOAD', message: metaCheck.message });
    return;
  }

  const signed = createSignedUploadParams('custom_reference');
  res.json({ upload: signed });
});