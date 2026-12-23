import mongoose from 'mongoose';
import { connectToDatabase } from '../db/mongo.js';
import { Category, DeliveryZone, Product, Settings } from '../models/catalog.js';

/**
 * Idempotent catalog & settings seed with placeholder prices/zones/fees.
 * Operator should update all real values from Admin before going live.
 */
async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('Missing MONGODB_URI in environment.');
    process.exit(1);
  }

  await connectToDatabase(uri);

  await Settings.updateOne(
    { key: 'default' },
    {
      $setOnInsert: {
        key: 'default',
        storeOpen: true,
        weeklyCapacity: 15,
        giftWrappingFee: 35,
        whatsappNumber: process.env.DEFAULT_WHATSAPP_NUMBER ?? '',
        instapayDetails: process.env.DEFAULT_INSTAPAY_DETAILS ?? '',
        facebookUrl: '',
        announcementText: 'صنع عند الطلب داخل المنصورة فقط • عربون ٥٠٪ عبر إنستاباي والباقي عند الاستلام',
        policyVersion: 'v0.3-draft',
      },
    },
    { upsert: true },
  );

  const accCat = await Category.findOneAndUpdate(
    { slug: 'accessories' },
    {
      $setOnInsert: {
        name: 'اكسسوارات يدوية',
        slug: 'accessories',
        line: 'accessory',
        description: 'الخط الأساسي: أساور، مشابك شعر، وعقود تُصنع عند الطلب.',
        active: true,
        sortOrder: 1,
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  const mugCat = await Category.findOneAndUpdate(
    { slug: 'rhinestone-mugs' },
    {
      $setOnInsert: {
        name: 'مجات استراس',
        slug: 'rhinestone-mugs',
        line: 'mug',
        description: 'خط الهدايا الإضافي: مجات سيراميك مزينة بالاستراس يدويًا.',
        active: true,
        sortOrder: 2,
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  const zones = [
    { name: 'الجامعة وجيهان', fee: 35, active: true, sortOrder: 1 },
    { name: 'شارع الجمهورية ووسط البلد', fee: 35, active: true, sortOrder: 2 },
    { name: 'المشاية السفلية والعلوية', fee: 40, active: true, sortOrder: 3 },
    { name: 'توريل الجديدة والقديمة', fee: 40, active: true, sortOrder: 4 },
    { name: 'قناة السويس والمختلط', fee: 45, active: true, sortOrder: 5 },
    { name: 'سندوب وعزبة عقل', fee: 50, active: false, sortOrder: 6 },
  ];

  for (const z of zones) {
    await DeliveryZone.updateOne({ name: z.name }, { $setOnInsert: z }, { upsert: true });
  }

  const products = [
    {
      name: 'إسورة لؤلؤ وكريستال وردي',
      slug: 'pearl-blush-bracelet',
      category: accCat._id,
      line: 'accessory',
      shortDescription: 'تصميم رقيق مشغول يدويًا بحبات اللؤلؤ ولمسات كريستال هادئة.',
      description:
        'إسورة يدوية خفيفة تناسب الاستخدام اليومي والمناسبات الرقيقة. تُصنع كل قطعة عند الطلب بعناية، وقد تظهر فروق طفيفة طبيعية تميّز العمل اليدوي.',
      basePrice: 185,
      badge: 'صنع عند الطلب',
      images: [
        { publicId: 'seed/accessory-bracelet', url: '/images/accessory-bracelet.jpg', alt: 'إسورة لؤلؤ وكريستال وردي' },
      ],
      modifications: [
        {
          id: 'opt-color',
          name: 'لون الكريستال',
          type: 'select',
          required: true,
          choices: [
            { id: 'blush', label: 'وردي هادئ', priceDelta: 0 },
            { id: 'pearl', label: 'أبيض لؤلؤي', priceDelta: 0 },
            { id: 'maroon', label: 'عنّابي داكن', priceDelta: 15 },
          ],
        },
        {
          id: 'opt-size',
          name: 'المقاس',
          type: 'select',
          required: true,
          choices: [
            { id: 's', label: 'صغير ١٥ سم', priceDelta: 0 },
            { id: 'm', label: 'متوسط ١٧ سم', priceDelta: 0 },
            { id: 'l', label: 'كبير ١٩ سم', priceDelta: 10 },
          ],
        },
      ],
      leadTimeDaysMin: 3,
      leadTimeDaysMax: 4,
      active: true,
      sortOrder: 1,
    },
    {
      name: 'مشابك شعر مخمل ولؤلؤ',
      slug: 'maroon-velvet-pearl-clips',
      category: accCat._id,
      line: 'accessory',
      shortDescription: 'طقم من قطعتين بمخمل عنّابي وحبات لؤلؤ مثبتة يدويًا.',
      description: 'مشابك شعر أنيقة تضيف لمسة ناعمة لإطلالتك أو كهدية لصديقتك.',
      basePrice: 145,
      badge: 'طقم قطعتين',
      images: [
        { publicId: 'seed/accessory-hairclip', url: '/images/accessory-hairclip.jpg', alt: 'مشابك شعر مخمل ولؤلؤ' },
      ],
      modifications: [
        {
          id: 'opt-ribbon',
          name: 'لون الشريط',
          type: 'select',
          required: true,
          choices: [
            { id: 'maroon', label: 'عنّابي Petal', priceDelta: 0 },
            { id: 'cream', label: 'كريمي دافئ', priceDelta: 0 },
            { id: 'dusty', label: 'وردي مطفي', priceDelta: 0 },
          ],
        },
      ],
      leadTimeDaysMin: 2,
      leadTimeDaysMax: 4,
      active: true,
      sortOrder: 2,
    },
    {
      name: 'عقد لؤلؤ بدلاية ناعمة',
      slug: 'freshwater-pearl-necklace',
      category: accCat._id,
      line: 'accessory',
      shortDescription: 'سلسلة رقيقة مطلية بطابع ذهبي دافئ مع حبة لؤلؤ.',
      description: 'عقد بسيط يليق بالتنسيق مع الإكسسوارات الأخرى أو كهدية عيد ميلاد وتخرج.',
      basePrice: 260,
      badge: 'صنع عند الطلب',
      images: [
        { publicId: 'seed/accessory-necklace', url: '/images/accessory-necklace.jpg', alt: 'عقد لؤلؤ بدلاية ناعمة' },
      ],
      modifications: [
        {
          id: 'opt-length',
          name: 'طول السلسلة',
          type: 'select',
          required: true,
          choices: [
            { id: '40', label: '٤٠ سم قصيرة', priceDelta: 0 },
            { id: '45', label: '٤٥ سم قياسية', priceDelta: 0 },
            { id: '50', label: '٥٠ سم طويلة', priceDelta: 20 },
          ],
        },
        {
          id: 'opt-initial',
          name: 'حرف أو اسم صغير',
          type: 'text',
          required: false,
          maxLength: 10,
          placeholder: 'مثال: سارة',
          choices: [],
        },
      ],
      leadTimeDaysMin: 3,
      leadTimeDaysMax: 5,
      active: true,
      sortOrder: 3,
    },
    {
      name: 'مج استراس وردي وشامبين',
      slug: 'blush-rhinestone-mug',
      category: mugCat._id,
      line: 'mug',
      shortDescription: 'مج سيراميك مزين يدويًا بفصوص استراس لامعة مناسبة للهدايا.',
      description: 'مج قهوة مزين يدويًا بفصوص استراس بدرجات الوردي والشامبين.',
      basePrice: 320,
      badge: 'خط الهدايا',
      images: [
        { publicId: 'seed/rhinestone-mug', url: '/images/rhinestone-mug.jpg', alt: 'مج استراس وردي وشامبين' },
      ],
      modifications: [
        {
          id: 'opt-crystals',
          name: 'درجة الاستراس',
          type: 'select',
          required: true,
          choices: [
            { id: 'blush-champagne', label: 'وردي وشامبين', priceDelta: 0 },
            { id: 'silver', label: 'فضي كلاسيكي', priceDelta: 0 },
            { id: 'maroon-mix', label: 'عنّابي ووردي', priceDelta: 25 },
          ],
        },
        {
          id: 'opt-name',
          name: 'كتابة اسم على المج',
          type: 'text',
          required: false,
          maxLength: 12,
          placeholder: 'مثال: منى',
          choices: [],
        },
      ],
      leadTimeDaysMin: 4,
      leadTimeDaysMax: 6,
      active: true,
      sortOrder: 4,
    },
  ];

  for (const p of products) {
    await Product.updateOne({ slug: p.slug }, { $setOnInsert: p }, { upsert: true });
  }

  console.log('Seed catalog completed (placeholder data only).');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Seed catalog failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
