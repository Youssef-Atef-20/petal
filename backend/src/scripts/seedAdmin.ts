import argon2 from 'argon2';
import mongoose from 'mongoose';
import { connectToDatabase } from '../db/mongo.js';
import { AdminUser } from '../models/admin.js';

async function main() {
  const uri = process.env.MONGODB_URI;
  const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || 'المشغّلة';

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

  const existing = await AdminUser.findOne({ username }).lean();
  if (existing) {
    console.log(`Admin user "${username}" already exists. Nothing changed.`);
    await mongoose.disconnect();
    return;
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await AdminUser.create({
    username,
    name,
    passwordHash,
    role: 'owner',
    active: true,
  });

  console.log(`Created first admin user "${username}".`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Seed admin failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
