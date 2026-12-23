import mongoose from 'mongoose';
import { connectToDatabase } from '../db/mongo.js';
import { AdminUser, AuthIdentity } from '../models/admin.js';
import { Customer } from '../models/customer.js';
import { Order } from '../models/orders.js';

/**
 * Inspects and optionally removes duplicate Customer accounts whose mobile matches
 * an AdminUser username or mobile.
 *
 * Usage:
 *   npm run cleanup:duplicates           -> dry-run report only (no deletes)
 *   npm run cleanup:duplicates -- --confirm -> deletes duplicate customers with 0 orders
 */
async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('Missing MONGODB_URI in environment.');
    process.exit(1);
  }

  const confirm = process.argv.includes('--confirm');
  await connectToDatabase(uri);

  const admins = await AdminUser.find().select('username mobile name').lean();
  const adminIdentifiers = new Set<string>();
  for (const a of admins) {
    if (a.username) adminIdentifiers.add(a.username.toLowerCase());
    if (a.mobile) adminIdentifiers.add(a.mobile);
  }

  const duplicates = await Customer.find({
    mobile: { $in: Array.from(adminIdentifiers) },
  })
    .select('_id name mobile createdAt')
    .lean();

  if (duplicates.length === 0) {
    console.log('No duplicate customer accounts colliding with Admin identifiers were found.');
    await mongoose.disconnect();
    return;
  }

  console.log(`Found ${duplicates.length} duplicate customer account(s):`);
  for (const cust of duplicates) {
    const orderCount = await Order.countDocuments({ customerId: cust._id });
    console.log(
      `- Customer id=${cust._id} name="${cust.name}" mobile=${cust.mobile} orders=${orderCount}`,
    );

    if (confirm) {
      if (orderCount > 0) {
        console.log(
          `  SKIPPED deletion for ${cust._id}: has ${orderCount} linked order(s). Unlink or review manually.`,
        );
      } else {
        await Customer.deleteOne({ _id: cust._id });
        await AuthIdentity.deleteMany({ kind: 'customer', refId: cust._id });
        console.log(`  DELETED duplicate test customer ${cust._id} (0 orders).`);
      }
    }
  }

  if (!confirm) {
    console.log('\nDry-run complete. Re-run with --confirm to delete 0-order duplicates.');
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Cleanup failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
