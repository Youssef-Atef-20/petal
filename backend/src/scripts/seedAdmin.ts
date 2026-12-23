import argon2 from 'argon2';
import mongoose from 'mongoose';
import { connectToDatabase } from '../db/mongo.js';
import { isValidEgyptianMobile, normalizeEgyptianPhone } from '../domain/orders.js';
import { AdminUser, AuthIdentity } from '../models/admin.js';

async function main() {
  const uri = process.env.MONGODB_URI;
  const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || 'المشغّلة';
  const rawMobile = process.env.ADMIN_MOBILE?.trim();
  const mobile = rawMobile && isValidEgyptianMobile(rawMobile)
    ? normalizeEgyptianPhone(rawMobile)
    : undefined;

  if (!uri) {
    console.error('Missing MONGODB_URI in environment.');
    process.exit(1);
  }
  if (!username || !password) {
    console.error('Missing ADMIN_USERNAME or ADMIN_PASSWORD in environment.');
    process.exit(1);
  }
  if (password.length < 10) {
    console.error('ADMIN_PASSWORD must be at least 10 characters long.');
    process.exit(1);
  }

  await connectToDatabase(uri);

  let admin = await AdminUser.findOne({ username });
  if (!admin) {
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    admin = await AdminUser.create({
      username,
      mobile,
      name,
      passwordHash,
      role: 'owner',
      active: true,
    });
    console.log(`Created first admin user "${username}".`);
  } else {
    console.log(`Admin user "${username}" already exists.`);
  }

  await AuthIdentity.updateOne(
    { identifier: username },
    { $setOnInsert: { identifier: username, kind: 'admin', refId: admin._id } },
    { upsert: true },
  );

  if (mobile) {
    await AuthIdentity.updateOne(
      { identifier: mobile },
      { $setOnInsert: { identifier: mobile, kind: 'admin', refId: admin._id } },
      { upsert: true },
    );
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Seed admin failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
