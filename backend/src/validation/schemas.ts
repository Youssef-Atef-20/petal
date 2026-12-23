import { z } from 'zod';
import { isValidEgyptianMobile, ORDER_STATUSES } from '../domain/orders.js';

const objectIdRegex = /^[a-f\d]{24}$/i;
export const objectIdSchema = z
  .string()
  .regex(objectIdRegex, 'معرّف غير صالح.');

export const egyptianPhoneSchema = z
  .string()
  .trim()
  .refine(isValidEgyptianMobile, 'أدخلي رقم موبايل مصري صحيح (مثال: 01012345678).');

export const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'أدخلي اسم المستخدم أو رقم الموبايل.').max(60),
  password: z.string().min(6, 'كلمة المرور مطلوبة.').max(200),
});

export const signupSchema = z
  .object({
    name: z.string().trim().min(2, 'من فضلك اكتبي اسمك بالكامل.').max(100),
    mobile: egyptianPhoneSchema,
    password: z
      .string()
      .min(8, 'كلمة المرور يجب أن تكون ٨ أحرف على الأقل.')
      .max(200, 'كلمة المرور طويلة جدًا.'),
    confirmPassword: z.string().min(1, 'تأكيد كلمة المرور مطلوب.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'كلمتا المرور غير متطابقتين.',
    path: ['confirmPassword'],
  });

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'من فضلك اكتبي اسمك بالكامل.').max(100),
  mobile: egyptianPhoneSchema,
  defaultZoneId: objectIdSchema.nullable().optional(),
  defaultAddress: z.string().trim().max(400).optional(),
  currentPassword: z.string().max(200).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'كلمة المرور الحالية مطلوبة.').max(200),
    newPassword: z
      .string()
      .min(8, 'كلمة المرور الجديدة يجب أن تكون ٨ أحرف على الأقل.')
      .max(200),
    confirmPassword: z.string().min(1, 'تأكيد كلمة المرور الجديدة مطلوب.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'كلمتا المرور الجديدتان غير متطابقتين.',
    path: ['confirmPassword'],
  });

export const createOrderSchema = z.object({
  customerName: z.string().trim().min(2, 'من فضلك اكتبي اسمك بالكامل.').max(100),
  mobile: egyptianPhoneSchema,
  zoneId: objectIdSchema,
  address: z.string().trim().min(8, 'اكتبي العنوان بالتفصيل.').max(400),
  notes: z.string().trim().max(400).optional(),
  giftWrapping: z.boolean().default(false),
  giftMessage: z.string().trim().max(200, 'رسالة الإهداء يجب ألا تتجاوز ٢٠٠ حرف.').optional(),
  acceptedPolicy: z.literal(true, {
    message: 'يجب الموافقة على سياسات العربون والإلغاء والعيوب قبل إرسال الطلب.',
  }),
  items: z
    .array(
      z.object({
        productId: objectIdSchema,
        quantity: z
          .number()
          .int('الكمية يجب أن تكون رقمًا صحيحًا.')
          .min(1, 'الكمية لا تقل عن ١.')
          .max(10, 'أقصى كمية للقطعة الواحدة هي ١٠.'),
        selectedChoices: z.record(z.string().max(60), z.string().max(60)).default({}),
        textInputs: z.record(z.string().max(60), z.string().trim().max(40)).default({}),
      }),
    )
    .min(1, 'أضيفي منتجًا واحدًا على الأقل إلى السلة.')
    .max(20, 'عدد البنود في الطلب الواحد مرتفع جدًا.'),
});

export const trackOrderSchema = z.object({
  orderCode: z.string().trim().min(4, 'أدخلي رقم الطلب.').max(30),
  mobile: egyptianPhoneSchema,
});

export const createCustomRequestSchema = z.object({
  customerName: z.string().trim().min(2, 'اكتبي اسمك من فضلك.').max(100),
  mobile: egyptianPhoneSchema,
  description: z.string().trim().min(15, 'وضّحي الفكرة المطلوبة (١٥ حرفًا على الأقل).').max(1000),
  referenceImageIds: z.array(z.string().trim().min(1).max(200)).max(3).default([]),
});

export const transitionOrderSchema = z.object({
  status: z.enum(ORDER_STATUSES, { message: 'حالة الطلب غير صالحة.' }),
  note: z.string().trim().max(300).optional(),
});

export const recordPaymentSchema = z.object({
  amount: z.number().int().min(1, 'المبلغ يجب أن يكون أكبر من صفر.').max(50000),
  type: z.enum(['deposit', 'remainder', 'refund']).default('deposit'),
  method: z.enum(['instapay', 'cash']).default('instapay'),
  referenceNote: z.string().trim().max(160).optional(),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, 'اسم المنتج مطلوب.').max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'الرابط المختصر يجب أن يحتوي على حروف إنجليزية صغيرة وأرقام وشرطة فقط.')
    .max(120),
  category: objectIdSchema,
  line: z.enum(['accessory', 'mug']),
  shortDescription: z.string().trim().max(220).default(''),
  description: z.string().trim().max(1200).default(''),
  basePrice: z.number().min(0, 'السعر لا يمكن أن يكون سالبًا.').max(50000),
  badge: z.string().trim().max(40).optional(),
  images: z
    .array(
      z.object({
        publicId: z.string().trim().min(1).max(200),
        url: z.string().trim().min(1).max(500),
        alt: z.string().trim().max(160).default(''),
      }),
    )
    .max(8)
    .default([]),
  modifications: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(60),
        name: z.string().trim().min(1).max(60),
        type: z.enum(['select', 'text']),
        required: z.boolean().default(false),
        maxLength: z.number().int().min(1).max(60).optional(),
        placeholder: z.string().max(80).optional(),
        choices: z
          .array(
            z.object({
              id: z.string().trim().min(1).max(60),
              label: z.string().trim().min(1).max(60),
              priceDelta: z.number().min(0).max(5000).default(0),
            }),
          )
          .default([]),
      }),
    )
    .max(10)
    .default([]),
  leadTimeDaysMin: z.number().int().min(1).max(60).default(3),
  leadTimeDaysMax: z.number().int().min(1).max(90).default(5),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});

export const zoneSchema = z.object({
  name: z.string().trim().min(2, 'اسم المنطقة مطلوب.').max(80),
  fee: z.number().min(0, 'رسوم التوصيل لا يمكن أن تكون سالبة.').max(1000),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});

export const updateSettingsSchema = z.object({
  storeOpen: z.boolean().optional(),
  weeklyCapacity: z.number().int().min(0).max(500).optional(),
  giftWrappingFee: z.number().min(0).max(1000).optional(),
  whatsappNumber: z.string().trim().max(25).optional(),
  instapayDetails: z.string().trim().max(200).optional(),
  facebookUrl: z.string().trim().max(250).optional(),
  announcementText: z.string().trim().max(200).optional(),
});

export const quoteCustomRequestSchema = z.object({
  status: z.enum(['quoted', 'accepted', 'rejected']),
  quotedPrice: z.number().min(0).max(50000).optional(),
  quotedLeadTime: z.string().trim().max(80).optional(),
  quotedDeposit: z.number().min(0).max(50000).optional(),
});

export const signUploadSchema = z.object({
  purpose: z.enum(['product', 'custom_reference']),
  contentType: z.string().trim(),
  sizeBytes: z.number().int().positive(),
});
