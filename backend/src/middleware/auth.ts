import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { getEnv } from '../config/env.js';

export const ADMIN_COOKIE_NAME = 'petal_admin_token';
export const CSRF_COOKIE_NAME = 'petal_csrf';

export interface AdminJwtPayload {
  sub: string;
  username: string;
  name: string;
  role: 'operator' | 'owner';
}

export interface AuthedRequest extends Request {
  admin?: AdminJwtPayload;
}

export function signAdminToken(payload: AdminJwtPayload): string {
  const env = getEnv();
  if (!env.jwtAccessSecret || env.jwtAccessSecret.length < 16) {
    throw new Error('JWT_ACCESS_SECRET is missing or too short');
  }
  const options: SignOptions = {
    expiresIn: env.jwtAccessExpiresIn as SignOptions['expiresIn'],
    algorithm: 'HS256',
  };
  return jwt.sign(payload, env.jwtAccessSecret, options);
}

export function verifyAdminToken(token: string): AdminJwtPayload | null {
  const env = getEnv();
  if (!env.jwtAccessSecret || env.jwtAccessSecret.length < 16) {
    return null;
  }
  try {
    const decoded = jwt.verify(token, env.jwtAccessSecret, { algorithms: ['HS256'] });
    if (
      typeof decoded === 'object' &&
      decoded !== null &&
      typeof decoded.sub === 'string' &&
      typeof decoded.username === 'string' &&
      typeof decoded.name === 'string' &&
      (decoded.role === 'operator' || decoded.role === 'owner')
    ) {
      return {
        sub: decoded.sub,
        username: decoded.username,
        name: decoded.name,
        role: decoded.role,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function setAuthCookies(res: Response, token: string): string {
  const env = getEnv();
  const csrfToken = randomBytes(24).toString('hex');

  res.cookie(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/api',
    maxAge: 15 * 60 * 1000, // 15 minutes
  });

  // Readable by frontend JS strictly for double-submit CSRF header
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
    maxAge: 15 * 60 * 1000,
  });

  return csrfToken;
}

export function clearAuthCookies(res: Response): void {
  const env = getEnv();
  res.clearCookie(ADMIN_COOKIE_NAME, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/api',
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
  });
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined;
  if (!token) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'يلزم تسجيل الدخول للوصول إلى لوحة الإدارة.',
    });
    return;
  }

  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({
      error: 'INVALID_SESSION',
      message: 'انتهت جلسة الدخول، من فضلك سجلي الدخول مرة أخرى.',
    });
    return;
  }

  req.admin = payload;
  next();
}

/**
 * Double-submit CSRF verification for cookie-authenticated state-changing requests.
 */
export function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const headerToken = req.header('X-CSRF-Token');

  if (!cookieToken || !headerToken) {
    res.status(403).json({
      error: 'CSRF_MISSING',
      message: 'فشل التحقق الأمني للطلب، حدّثي الصفحة وحاولي مرة أخرى.',
    });
    return;
  }

  const a = Buffer.from(cookieToken);
  const b = Buffer.from(headerToken);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    res.status(403).json({
      error: 'CSRF_INVALID',
      message: 'فشل التحقق الأمني للطلب، حدّثي الصفحة وحاولي مرة أخرى.',
    });
    return;
  }

  next();
}

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'LOGIN_RATE_LIMITED',
    message: 'محاولات دخول كثيرة، من فضلك انتظري قليلًا ثم حاولي مرة أخرى.',
  },
});

export const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'TRACK_RATE_LIMITED',
    message: 'عدد محاولات التتبع مرتفع الآن، حاولي بعد قليل.',
  },
});

export const orderCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'ORDER_RATE_LIMITED',
    message: 'تم إرسال طلبات كثيرة خلال وقت قصير، انتظري قليلًا ثم حاولي مرة أخرى.',
  },
});
