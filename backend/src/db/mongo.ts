import mongoose from 'mongoose';

const MAX_POOL_SIZE = 5;
const MIN_POOL_SIZE = 0;

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  // Reuse connection across serverless warm invocations
  var __petalMongooseCache: MongooseCache | undefined;
}

const cache: MongooseCache = globalThis.__petalMongooseCache ?? {
  conn: null,
  promise: null,
};

globalThis.__petalMongooseCache = cache;

/**
 * Serverless-safe MongoDB connection helper with small pool limits
 * tailored for MongoDB Atlas M0 Free tier.
 */
export async function connectToDatabase(uri: string): Promise<typeof mongoose> {
  if (!uri || uri.trim().length === 0) {
    throw new Error('MONGODB_URI is not configured');
  }

  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  if (!cache.promise) {
    mongoose.set('strictQuery', true);
    cache.promise = mongoose.connect(uri, {
      maxPoolSize: MAX_POOL_SIZE,
      minPoolSize: MIN_POOL_SIZE,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 20000,
      bufferCommands: false,
    });
  }

  try {
    cache.conn = await cache.promise;
    return cache.conn;
  } catch (error) {
    cache.promise = null;
    throw error;
  }
}

export function getDatabaseStatus(): 'connected' | 'connecting' | 'disconnected' {
  switch (mongoose.connection.readyState) {
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    default:
      return 'disconnected';
  }
}
