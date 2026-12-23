export type ProductLine = 'accessory' | 'mug';

export interface ProductOptionChoice {
  id: string;
  label: string;
  priceDelta: number;
}

export interface ProductOptionGroup {
  id: string;
  name: string;
  required: boolean;
  type: 'select' | 'text';
  maxLength?: number;
  placeholder?: string;
  choices?: ProductOptionChoice[];
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  line: ProductLine;
  categoryName: string;
  basePrice: number;
  productionWindow: string;
  images: string[];
  badge?: string;
  isFeatured?: boolean;
  options: ProductOptionGroup[];
}

export interface DeliveryZone {
  id: string;
  name: string;
  fee: number;
  active: boolean;
}

export type OrderStatus =
  | 'new'
  | 'awaiting_deposit'
  | 'in_production'
  | 'ready_for_delivery'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger' }
> = {
  new: { label: 'طلب جديد', tone: 'info' },
  awaiting_deposit: { label: 'بانتظار العربون', tone: 'warning' },
  in_production: { label: 'قيد التنفيذ', tone: 'info' },
  ready_for_delivery: { label: 'جاهز للتوصيل', tone: 'success' },
  out_for_delivery: { label: 'خرج للتوصيل', tone: 'warning' },
  delivered: { label: 'تم التسليم', tone: 'success' },
  cancelled: { label: 'ملغي', tone: 'danger' },
};

/**
 * Storefront configuration placeholders.
 * Per BRD/SRS v0.3: prices, zones, fees, capacity, and lead times are configurable
 * later from Admin and MUST NOT be treated as final approved business figures.
 */
export const STORE_CONFIG = {
  brandName: 'Petal',
  city: 'المنصورة فقط',
  giftWrappingFee: 35,
  acceptingOrders: true,
  weeklyCapacityLabel: 'متاح لاستقبال طلبات هذا الأسبوع (قيمة تجريبية قابلة للتعديل)',
  defaultProductionWindow: '٣ إلى ٥ أيام عمل بعد تأكيد العربون',
  whatsappNumber: '201000000000',
  facebookUrl: 'https://www.facebook.com/',
  policyVersion: 'v0.3-draft',
  seedNotice:
    'تنبيه: الأسعار ومناطق التوصيل ورسومها ومدد التنفيذ المعروضة هي بيانات تجريبية قابلة للتعديل لاحقًا من لوحة الإدارة وليست نهائية.',
};

export const DELIVERY_ZONES: DeliveryZone[] = [
  { id: 'z-gamia', name: 'الجامعة وجيهان', fee: 35, active: true },
  { id: 'z-mashaya', name: 'المشاية السفلية والعلوية', fee: 40, active: true },
  { id: 'z-torel', name: 'توريل الجديدة والقديمة', fee: 40, active: true },
  { id: 'z-qanat', name: 'قناة السويس والمختلط', fee: 45, active: true },
  { id: 'z-gomhoria', name: 'شارع الجمهورية ووسط البلد', fee: 35, active: true },
  { id: 'z-sandob', name: 'سندوب وعزبة عقل', fee: 50, active: false },
];

export const SEED_PRODUCTS: Product[] = [
  {
    id: 'p-pearl-bracelet',
    slug: 'pearl-blush-bracelet',
    name: 'إسورة لؤلؤ وكريستال وردي',
    shortDescription: 'تصميم رقيق مشغول يدويًا بحبات اللؤلؤ ولمسات كريستال هادئة.',
    description:
      'إسورة يدوية خفيفة تناسب الاستخدام اليومي والمناسبات الرقيقة. تُصنع كل قطعة عند الطلب بعناية، وقد تظهر فروق طفيفة طبيعية تميّز العمل اليدوي.',
    line: 'accessory',
    categoryName: 'اكسسوارات يدوية',
    basePrice: 185,
    productionWindow: '٣ إلى ٤ أيام عمل',
    images: ['/images/accessory-bracelet.jpg', '/images/gift-wrapping.jpg'],
    badge: 'صنع عند الطلب',
    isFeatured: true,
    options: [
      {
        id: 'opt-color',
        name: 'لون الكريستال',
        required: true,
        type: 'select',
        choices: [
          { id: 'blush', label: 'وردي هادئ', priceDelta: 0 },
          { id: 'pearl', label: 'أبيض لؤلؤي', priceDelta: 0 },
          { id: 'maroon', label: 'عنّابي داكن', priceDelta: 15 },
        ],
      },
      {
        id: 'opt-size',
        name: 'المقاس',
        required: true,
        type: 'select',
        choices: [
          { id: 's', label: 'صغير (١٥ سم)', priceDelta: 0 },
          { id: 'm', label: 'متوسط (١٧ سم)', priceDelta: 0 },
          { id: 'l', label: 'كبير (١٩ سم)', priceDelta: 10 },
        ],
      },
    ],
  },
  {
    id: 'p-velvet-clips',
    slug: 'maroon-velvet-pearl-clips',
    name: 'مشابك شعر مخمل ولؤلؤ',
    shortDescription: 'طقم من قطعتين بمخمل عنّابي وحبات لؤلؤ مثبتة يدويًا.',
    description:
      'مشابك شعر أنيقة تضيف لمسة ناعمة لإطلالتك أو كهدية لصديقتك. تُجهز بعد تأكيد الطلب وتُلف داخل علبة أنيقة.',
    line: 'accessory',
    categoryName: 'اكسسوارات يدوية',
    basePrice: 145,
    productionWindow: '٢ إلى ٤ أيام عمل',
    images: ['/images/accessory-hairclip.jpg', '/images/gift-wrapping.jpg'],
    badge: 'طقم قطعتين',
    isFeatured: true,
    options: [
      {
        id: 'opt-ribbon',
        name: 'لون الشريط',
        required: true,
        type: 'select',
        choices: [
          { id: 'maroon', label: 'عنّابي Petal', priceDelta: 0 },
          { id: 'cream', label: 'كريمي دافئ', priceDelta: 0 },
          { id: 'dusty', label: 'وردي مطفي', priceDelta: 0 },
        ],
      },
    ],
  },
  {
    id: 'p-pearl-necklace',
    slug: 'freshwater-pearl-necklace',
    name: 'عقد لؤلؤ بدلاية ناعمة',
    shortDescription: 'سلسلة رقيقة مطلية بطابع ذهبي دافئ مع حبة لؤلؤ.',
    description:
      'عقد بسيط يليق بالتنسيق مع الإكسسوارات الأخرى أو كهدية عيد ميلاد وتخرج. قابل لإضافة حرف صغير عند الرغبة.',
    line: 'accessory',
    categoryName: 'اكسسوارات يدوية',
    basePrice: 260,
    productionWindow: '٣ إلى ٥ أيام عمل',
    images: ['/images/accessory-necklace.jpg', '/images/accessory-bracelet.jpg'],
    badge: 'صنع عند الطلب',
    isFeatured: true,
    options: [
      {
        id: 'opt-length',
        name: 'طول السلسلة',
        required: true,
        type: 'select',
        choices: [
          { id: '40', label: '٤٠ سم (قصيرة)', priceDelta: 0 },
          { id: '45', label: '٤٥ سم (قياسية)', priceDelta: 0 },
          { id: '50', label: '٥٠ سم (طويلة)', priceDelta: 20 },
        ],
      },
      {
        id: 'opt-initial',
        name: 'حرف أو اسم صغير (اختياري)',
        required: false,
        type: 'text',
        maxLength: 10,
        placeholder: 'مثال: سارة أو S',
      },
    ],
  },
  {
    id: 'p-rhinestone-mug-blush',
    slug: 'blush-rhinestone-mug',
    name: 'مج استراس وردي وشامبين',
    shortDescription: 'مج سيراميك مزين يدويًا بفصوص استراس لامعة مناسبة للهدايا.',
    description:
      'مج قهوة مزين يدويًا بفصوص استراس بدرجات الوردي والشامبين. خط إضافي مناسب مع اكسسواراتك لتكوين هدية مميزة داخل تغليف محكم.',
    line: 'mug',
    categoryName: 'مجات استراس',
    basePrice: 320,
    productionWindow: '٤ إلى ٦ أيام عمل',
    images: ['/images/rhinestone-mug.jpg', '/images/gift-wrapping.jpg'],
    badge: 'خط الهدايا',
    isFeatured: true,
    options: [
      {
        id: 'opt-crystals',
        name: 'درجة الاستراس',
        required: true,
        type: 'select',
        choices: [
          { id: 'blush-champagne', label: 'وردي وشامبين', priceDelta: 0 },
          { id: 'silver', label: 'فضي كلاسيكي', priceDelta: 0 },
          { id: 'maroon-mix', label: 'عنّابي ووردي', priceDelta: 25 },
        ],
      },
      {
        id: 'opt-name',
        name: 'كتابة اسم على المج (اختياري)',
        required: false,
        type: 'text',
        maxLength: 12,
        placeholder: 'مثال: منى',
      },
    ],
  },
  {
    id: 'p-charm-bracelet-set',
    slug: 'duo-pearl-gift-set',
    name: 'طقم إسورة ومشبك هدية',
    shortDescription: 'تنسيق هادئ يجمع إسورة لؤلؤ مع مشبك مخمل في طلب واحد.',
    description:
      'اختيار جاهز كفكرة هدية بسيطة ومتكاملة من خط الاكسسوارات اليدوية، يمكنك إضافة تغليف الهدية وبطاقة إهداء مجانية في السلة.',
    line: 'accessory',
    categoryName: 'اكسسوارات يدوية',
    basePrice: 295,
    productionWindow: '٣ إلى ٥ أيام عمل',
    images: ['/images/gift-wrapping.jpg', '/images/accessory-hairclip.jpg'],
    badge: 'فكرة هدية',
    options: [
      {
        id: 'opt-palette',
        name: 'تنسيق الألوان',
        required: true,
        type: 'select',
        choices: [
          { id: 'classic', label: 'عنّابي ولؤلؤي', priceDelta: 0 },
          { id: 'soft', label: 'وردي وكريمي', priceDelta: 0 },
        ],
      },
    ],
  },
  {
    id: 'p-mug-classic',
    slug: 'pearl-rhinestone-mug',
    name: 'مج استراس بتفاصيل لؤلؤية',
    shortDescription: 'مج سيراميك بلمسة استراس هادئة وتفاصيل مناسبة للاستخدام اللطيف.',
    description:
      'يُنفذ يدويًا بعد تأكيد الطلب، ويُنصح بغسله يدويًا برفق للحفاظ على لمعان الفصوص. يُغلّف بحماية إضافية للتوصيل داخل المنصورة.',
    line: 'mug',
    categoryName: 'مجات استراس',
    basePrice: 340,
    productionWindow: '٤ إلى ٦ أيام عمل',
    images: ['/images/rhinestone-mug.jpg', '/images/hero-petal.jpg'],
    badge: 'خط الهدايا',
    options: [
      {
        id: 'opt-color',
        name: 'لون الفصوص',
        required: true,
        type: 'select',
        choices: [
          { id: 'champagne', label: 'شامبين دافئ', priceDelta: 0 },
          { id: 'clear', label: 'شفاف لامع', priceDelta: 0 },
        ],
      },
    ],
  },
];

export interface SeedAdminOrder {
  orderNumber: string;
  customerName: string;
  phone: string;
  zoneName: string;
  status: OrderStatus;
  createdAt: string;
  total: number;
  deposit: number;
  remainder: number;
  depositConfirmed: boolean;
  itemsSummary: string;
  giftWrap: boolean;
  giftMessage?: string;
}

/** Placeholder orders for Admin UI shell preview only (not real customer data). */
export const SEED_ADMIN_ORDERS: SeedAdminOrder[] = [
  {
    orderNumber: 'PTL-4821',
    customerName: 'سارة محمد (بيانات تجريبية)',
    phone: '01012345678',
    zoneName: 'الجامعة وجيهان',
    status: 'new',
    createdAt: '٢٣ ديسمبر ٢٠٢٦',
    total: 420,
    deposit: 210,
    remainder: 210,
    depositConfirmed: false,
    itemsSummary: 'إسورة لؤلؤ وكريستال وردي + مشابك شعر مخمل ولؤلؤ',
    giftWrap: true,
    giftMessage: 'كل سنة وإنتي طيبة يا أغلى صديقة',
  },
  {
    orderNumber: 'PTL-4793',
    customerName: 'نورhan أحمد (بيانات تجريبية)'.replace('نورhan', 'نورهان'),
    phone: '01198765432',
    zoneName: 'توريل الجديدة والقديمة',
    status: 'awaiting_deposit',
    createdAt: '٢٢ ديسمبر ٢٠٢٦',
    total: 360,
    deposit: 180,
    remainder: 180,
    depositConfirmed: false,
    itemsSummary: 'مج استراس وردي وشامبين',
    giftWrap: false,
  },
  {
    orderNumber: 'PTL-4750',
    customerName: 'منة الله علي (بيانات تجريبية)',
    phone: '01234567890',
    zoneName: 'المشاية السفلية والعلوية',
    status: 'in_production',
    createdAt: '٢٠ ديسمبر ٢٠٢٦',
    total: 335,
    deposit: 168,
    remainder: 167,
    depositConfirmed: true,
    itemsSummary: 'عقد لؤلؤ بدلاية ناعمة',
    giftWrap: true,
    giftMessage: 'مبروك التخرج!',
  },
  {
    orderNumber: 'PTL-4712',
    customerName: 'ريم خالد (بيانات تجريبية)',
    phone: '01511223344',
    zoneName: 'شارع الجمهورية ووسط البلد',
    status: 'delivered',
    createdAt: '١٦ ديسمبر ٢٠٢٦',
    total: 220,
    deposit: 110,
    remainder: 0,
    depositConfirmed: true,
    itemsSummary: 'إسورة لؤلؤ وكريستال وردي',
    giftWrap: false,
  },
];
