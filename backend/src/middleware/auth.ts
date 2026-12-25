import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { getEnv } from '../config/env.js';

export const SESSION_COOKIE_NAME = 'petal_session';
export const ADMIN_COOKIE_NAME = 'petal_admin_token';
export const CSRF_COOKIE_NAME = 'petal_csrf';

export interface SessionJwtPayload {
  sub: string;
  accountType: 'admin' | 'customer';
  username?: string;
  mobile?: string;
  name: string;
  role: 'operator' | 'owner' | 'customer';
}

export interface AuthedRequest extends Request {
  sessionUser?: SessionJwtPayload;
  admin?: {
    sub: string;
    username: string;
    name: string;
    role: 'operator' | 'owner';
  };
  customer?: {
    sub: string;
    mobile: string;
    name: string;
  };
}

export function signSessionToken(payload: SessionJwtPayload): string {
  const env = getEnv();
  if (!env.jwtAccessSecret || env.jwtAccessSecret.length < 16) {
    throw new Error('JWT_ACCESS_SECRET is missing or too short');
  }
  const options: SignOptions = {
    expiresIn: (payload.accountType === 'customer' ? '7d' : env.jwtAccessExpiresIn) as SignOptions['expiresIn'],
    algorithm: 'HS256',
  };
  return jwt.sign(payload, env.jwtAccessSecret, options);
}

export function verifySessionToken(token: string): SessionJwtPayload | null {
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
      typeof decoded.name === 'string'
    ) {
      if (
        (decoded.accountType === 'admin' || (!decoded.accountType && (decoded.role === 'operator' || decoded.role === 'owner'))) &&
        typeof decoded.username === 'string' &&
        (decoded.role === 'operator' || decoded.role === 'owner')
      ) {
        return {
          sub: decoded.sub,
          accountType: 'admin',
          username: decoded.username,
          name: decoded.name,
          role: decoded.role,
        };
      }
      if (decoded.accountType === 'customer' && typeof decoded.mobile === 'string') {
        return {
          sub: decoded.sub,
          accountType: 'customer',
          mobile: decoded.mobile,
          name: decoded.name,
          role: 'customer',
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function setAuthCookies(
  res: Response,
  token: string,
  accountType: 'admin' | 'customer' = 'admin',
): string {
  const env = getEnv();
  const csrfToken = randomBytes(24).toString('hex');
const maxAge =
  accountType === 'customer' ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
  
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/api',
    maxAge,
  });

  // Readable by frontend JS on same-origin; also returned in JSON for cross-site SPAs
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
    maxAge,
  });

  return csrfToken;
}

export function clearAuthCookies(res: Response): void {
  const env = getEnv();
  const opts = {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/api',
  };
  res.clearCookie(SESSION_COOKIE_NAME, opts);
  res.clearCookie(ADMIN_COOKIE_NAME, opts);
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
  });
}

function extractSessionFromRequest(req: Request): SessionJwtPayload | null {
  const token =
    (req.cookies?.[SESSION_COOKIE_NAME] as string | undefined) ??
    (req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined);
  if (!token) return null;
  return verifySessionToken(token);
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const payload = extractSessionFromRequest(req);
  if (!payload || payload.accountType !== 'admin' || !payload.username) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'يلزم تسجيل الدخول بحساب الإدارة للوصول إلى هذه الصفحة.',
    });
    return;
  }

  req.sessionUser = payload;
  req.admin = {
    sub: payload.sub,
    username: payload.username,
    name: payload.name,
    role: payload.role as 'operator' | 'owner',
  };
  next();
}

export function requireCustomer(req: AuthedRequest, res: Response, next: NextFunction): void {
  const payload = extractSessionFromRequest(req);
  if (!payload || payload.accountType !== 'customer' || !payload.mobile) {
    res.status(401).json({
      error: 'AUTH_REQUIRED',
      message: 'يلزم تسجيل الدخول بحساب عميل لإتمام هذا الإجراء.',
    });
    return;
  }

  req.sessionUser = payload;
  req.customer = {
    sub: payload.sub,
    mobile: payload.mobile,
    name: payload.name,
  };
  next();
}

/**
 * Attaches req.customer if a valid customer session cookie is present,
 * without blocking guest checkout.
 */
export function optionalCustomer(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const payload = extractSessionFromRequest(req);
  if (payload && payload.accountType === 'customer' && payload.mobile) {
    req.customer = {
      sub: payload.sub,
      mobile: payload.mobile,
      name: payload.name,
    };
  }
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
      message: 'فشل التحقق الأمني للطلب، يرجى تحديث الصفحة والمحاولة مرة أخرى.',
    });
    return;
  }

  const a = Buffer.from(cookieToken);
  const b = Buffer.from(headerToken);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    res.status(403).json({
      error: 'CSRF_INVALID',
      message: 'فشل التحقق الأمني للطلب، يرجى تحديث الصفحة والمحاولة مرة أخرى.',
    });
    return;
  }

  next();
}

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'LOGIN_RATE_LIMITED',
    message: 'محاولات دخول كثيرة، يرجى الانتظار قليلا ثم المحاولة مرة أخرى.',
  },
});

export const signupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'SIGNUP_RATE_LIMITED',
    message: 'محاولات إنشاء حساب كثيرة، يرجى الانتظار قليلا ثم المحاولة مرة أخرى.',
  },
});

export const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'TRACK_RATE_LIMITED',
    message: 'عدد محاولات التتبع مرتفع الآن، حاول بعد قليل.',
  },
});

export const orderCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'ORDER_RATE_LIMITED',
    message: 'تم إرسال طلبات كثيرة خلال وقت قصير، يرجى الانتظار قليلا ثم المحاولة مرة أخرى.',
  },
});
