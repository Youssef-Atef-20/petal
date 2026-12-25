import mongoose from 'mongoose';
import { getEnv } from '../config/env.js';
import { connectToDatabase } from '../db/mongo.js';
import { generateCustomRequestCode } from '../domain/orders.js';
import { CustomRequest } from '../models/orders.js';

/**
 * Idempotent backfill: assigns PTL-C-XXXXXX codes to existing CustomRequest
 * documents that do not have a requestCode yet. Leaves existing codes untouched.
 *
 * Usage:
 *   npm run backfill:custom-codes -- --dry-run
 *   npm run backfill:custom-codes
 */
export async function backfillCustomRequestCodes(options: { dryRun?: boolean } = {}) {
  const dryRun = Boolean(options.dryRun);
  const missingFilter = {
    $or: [{ requestCode: { $exists: false } }, { requestCode: null }, { requestCode: '' }],
  };

  const missing = await CustomRequest.find(missingFilter).select('_id createdAt').lean();
  let updated = 0;

  for (const doc of missing) {
    if (dryRun) {
      updated++;
      continue;
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateCustomRequestCode();
      try {
        const res = await CustomRequest.updateOne(
          { _id: doc._id, ...missingFilter },
          { $set: { requestCode: candidate } },
        );
        if (res.modifiedCount > 0) updated++;
        break;
      } catch (err) {
        const isDup =
          typeof err === 'object' &&
          err !== null &&
          'code' in err &&
          (err as { code?: number }).code === 11000;
        if (!isDup || attempt === 4) throw err;
      }
    }
  }

  return { found: missing.length, updated, dryRun };
}

const isCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('backfillCustomRequestCodes');

if (isCli) {
  const dryRun = process.argv.includes('--dry-run');
  const env = getEnv();
  connectToDatabase(env.mongoUri)
    .then(() => backfillCustomRequestCodes({ dryRun }))
    .then((result) => {
      console.log(
        JSON.stringify(
          {
            ...result,
            note: dryRun ? 'Dry run complete. No documents modified.' : 'Backfill complete.',
          },
          null,
          2,
        ),
      );
      return mongoose.disconnect();
    })
    .catch((err: unknown) => {
      console.error('Backfill failed:', err);
      process.exit(1);
    });
}
