import mongoose from 'mongoose';
import { connectToDatabase } from '../db/mongo.js';
import { Category, Product, Settings } from '../models/catalog.js';

/**
 * Strips Arabic diacritics and replaces known seeded feminine phrases with neutral Arabic.
 * Dry-run by default; pass --confirm to write changes to MongoDB.
 */
function neutralizeArabic(text: string): string {
  let out = text.replace(/[\u064B-\u065F\u0670]/g, '');
  const pairs: Array<[string, string]> = [
    ['لإطلالتك أو كهدية لصديقتك.', 'لإطلالة مميزة أو كهدية أنيقة.'],
    ['تصنع كل قطعة عند الطلب بعناية، وقد تظهر فروق طفيفة طبيعية تميز العمل اليدوي.', 'تصنع كل قطعة عند الطلب بعناية، وقد تظهر فروق طفيفة طبيعية تميز العمل اليدوي.'],
  ];
  for (const [from, to] of pairs) {
    out = out.split(from).join(to);
  }
  return out;
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('Missing MONGODB_URI in environment.');
    process.exit(1);
  }
  const confirm = process.argv.includes('--confirm');
  await connectToDatabase(uri);

  let changes = 0;

  const settings = await Settings.findOne({ key: 'default' });
  if (settings) {
    const nextAnn = neutralizeArabic(settings.announcementText);
    if (nextAnn !== settings.announcementText) {
      changes++;
      console.log('[Settings] announcementText:', settings.announcementText, '->', nextAnn);
      if (confirm) {
        settings.announcementText = nextAnn;
        await settings.save();
      }
    }
  }

  const categories = await Category.find();
  for (const cat of categories) {
    const nextDesc = neutralizeArabic(cat.description);
    if (nextDesc !== cat.description) {
      changes++;
      console.log(`[Category ${cat.slug}] description changed`);
      if (confirm) {
        cat.description = nextDesc;
        await cat.save();
      }
    }
  }

  const products = await Product.find();
  for (const prod of products) {
    const nextShort = neutralizeArabic(prod.shortDescription);
    const nextDesc = neutralizeArabic(prod.description);
    if (nextShort !== prod.shortDescription || nextDesc !== prod.description) {
      changes++;
      console.log(`[Product ${prod.slug}] copy normalized`);
      if (confirm) {
        prod.shortDescription = nextShort;
        prod.description = nextDesc;
        await prod.save();
      }
    }
  }

  console.log(
    changes === 0
      ? 'No MongoDB copy changes needed.'
      : confirm
        ? `Updated ${changes} document(s).`
        : `Dry-run: ${changes} document(s) would be updated. Re-run with --confirm to apply.`,
  );

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
