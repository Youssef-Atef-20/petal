import { pathToFileURL } from 'node:url';
import cookieParser from 'cookie-parser';
import cors, { type CorsOptions } from 'cors';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { getEnv } from './config/env.js';
import { connectToDatabase, getDatabaseStatus } from './db/mongo.js';
import { accountRouter } from './routes/account.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { publicRouter } from './routes/public.js';

const env = getEnv();

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    if (!origin) {
      callback(null, true);
      return;
    }
    if (env.corsOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'Idempotency-Key'],
  maxAge: 600,
};

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 180,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'RATE_LIMITED',
    message: 'عدد الطلبات مرتفع الآن، من فضلك حاولي بعد قليل.',
  },
});

export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: env.isProduction
      ? {
          directives: {
            defaultSrc: ["'self'"],
            imgSrc: ["'self'", 'data:', 'https://res.cloudinary.com'],
            objectSrc: ["'none'"],
            frameAncestors: ["'none'"],
          },
        }
      : false,
  }),
);

app.use(cors(corsOptions));
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use('/api', apiLimiter);

app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    service: 'petal-api',
    environment: env.nodeEnv,
    database: getDatabaseStatus(),
    timestamp: new Date().toISOString(),
  });
});

// Lazy serverless-safe DB connection for API routes (skip /api/health)
app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/health') {
    next();
    return;
  }
  if (!env.mongoUri) {
    res.status(503).json({
      error: 'DB_NOT_CONFIGURED',
      message: 'قاعدة البيانات غير متصلة حاليًا. من فضلك أضيفي إعدادات الاتصال في الخادم.',
    });
    return;
  }
  try {
    await connectToDatabase(env.mongoUri);
    next();
  } catch {
    res.status(503).json({
      error: 'DB_UNAVAILABLE',
      message: 'تعذّر الاتصال بقاعدة البيانات حاليًا، حاولي مرة أخرى بعد قليل.',
    });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/account', accountRouter);
app.use('/api', publicRouter);
app.use('/api/admin', adminRouter);

// Express 5 safe 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: 'المسار المطلوب غير موجود.',
  });
});

// Centralized error handler (Express 5 catches async rejections automatically)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  const isCorsError = err.message === 'Origin not allowed by CORS';
  const status = isCorsError ? 403 : 500;

  if (!env.isProduction) {
    console.error('[petal-api]', err.message);
  }

  res.status(status).json({
    error: isCorsError ? 'CORS_FORBIDDEN' : 'INTERNAL_ERROR',
    message: isCorsError
      ? 'غير مسموح بالوصول من هذا النطاق.'
      : 'حدث خطأ غير متوقع، حاولي مرة أخرى لاحقًا.',
  });
});

const isDirectRun =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  app.listen(env.port, () => {
    console.log(`Petal API listening on http://localhost:${env.port}`);
  });
}

export default app;
