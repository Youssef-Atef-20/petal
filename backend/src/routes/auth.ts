import argon2 from 'argon2';
import { Router, type Request, type Response } from 'express';
import { isValidEgyptianMobile, normalizeEgyptianPhone } from '../domain/orders.js';
import {
  ADMIN_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  clearAuthCookies,
  loginLimiter,
  requireCsrf,
  setAuthCookies,
  signSessionToken,
  signupLimiter,
  verifySessionToken,
} from '../middleware/auth.js';
import { AdminUser, AuditLog } from '../models/admin.js';
import { Customer } from '../models/customer.js';
import { loginSchema, signupSchema } from '../validation/schemas.js';

export const authRouter = Router();

function firstZodMessage(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? 'البيانات المدخلة غير صالحة.';
}

authRouter.post('/signup', signupLimiter, async (req: Request, res: Response) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const normalizedMobile = normalizeEgyptianPhone(parsed.data.mobile);
  const existing = await Customer.exists({ mobile: normalizedMobile });
  if (existing) {
    // Generic message so registration status of a mobile number is not explicitly leaked
    res.status(409).json({
      error: 'SIGNUP_CONFLICT',
      message: 'تعذّر إنشاء الحساب بهذه البيانات، تحققي من رقم الموبايل أو سجلي الدخول.',
    });
    return;
  }

  const passwordHash = await argon2.hash(parsed.data.password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const customer = await Customer.create({
    name: parsed.data.name,
    mobile: normalizedMobile,
    passwordHash,
    active: true,
  });

  await AuditLog.create({
    actor: `customer:${String(customer._id)}`,
    action: 'customer_signup',
    entity: 'Customer',
    entityId: String(customer._id),
  });

  const token = signSessionToken({
    sub: String(customer._id),
    accountType: 'customer',
    mobile: customer.mobile,
    name: customer.name,
    role: 'customer',
  });

  const csrfToken = setAuthCookies(res, token, 'customer');

  res.status(201).json({
    role: 'customer',
    user: {
      id: String(customer._id),
      name: customer.name,
      mobile: customer.mobile,
      defaultZoneId: customer.defaultZoneId ? String(customer.defaultZoneId) : null,
      defaultAddress: customer.defaultAddress ?? '',
    },
    csrfToken,
  });
});

authRouter.post('/login', loginLimiter, async (req: Request, res: Response) => {
  const rawBody = (req.body ?? {}) as Record<string, unknown>;
  const normalizedBody = {
    identifier: rawBody.identifier ?? rawBody.username,
    password: rawBody.password,
  };

  const parsed = loginSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: firstZodMessage(parsed.error) });
    return;
  }

  const { identifier, password } = parsed.data;

  // 1. Check AdminUser first
  const admin = await AdminUser.findOne({
    username: identifier.trim().toLowerCase(),
    active: true,
  }).lean();

  if (admin) {
    const valid = await argon2.verify(admin.passwordHash, password);
    if (!valid) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'بيانات الدخول غير صحيحة.' });
      return;
    }

    const token = signSessionToken({
      sub: String(admin._id),
      accountType: 'admin',
      username: admin.username,
      name: admin.name,
      role: admin.role,
    });

    const csrfToken = setAuthCookies(res, token, 'admin');
    await AuditLog.create({
      actor: admin.username,
      action: 'admin_login',
      entity: 'AdminUser',
      entityId: String(admin._id),
    });

    res.json({
      role: 'admin',
      user: {
        id: String(admin._id),
        username: admin.username,
        name: admin.name,
        adminRole: admin.role,
      },
      csrfToken,
    });
    return;
  }

  // 2. Check Customer by normalized Egyptian mobile
  if (isValidEgyptianMobile(identifier)) {
    const mobile = normalizeEgyptianPhone(identifier);
    const customer = await Customer.findOne({ mobile, active: true }).lean();
    if (customer) {
      const valid = await argon2.verify(customer.passwordHash, password);
      if (valid) {
        const token = signSessionToken({
          sub: String(customer._id),
          accountType: 'customer',
          mobile: customer.mobile,
          name: customer.name,
          role: 'customer',
        });

        const csrfToken = setAuthCookies(res, token, 'customer');

        res.json({
          role: 'customer',
          user: {
            id: String(customer._id),
            name: customer.name,
            mobile: customer.mobile,
            defaultZoneId: customer.defaultZoneId ? String(customer.defaultZoneId) : null,
            defaultAddress: customer.defaultAddress ?? '',
          },
          csrfToken,
        });
        return;
      }
    }
  }

  res.status(401).json({
    error: 'INVALID_CREDENTIALS',
    message: 'بيانات الدخول غير صحيحة.',
  });
});

authRouter.post('/logout', requireCsrf, (_req: Request, res: Response) => {
  clearAuthCookies(res);
  res.json({ ok: true, message: 'تم تسجيل الخروج بنجاح.' });
});

authRouter.get('/me', async (req: Request, res: Response) => {
  const token =
    (req.cookies?.[SESSION_COOKIE_NAME] as string | undefined) ??
    (req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined);

  if (!token) {
    res.status(200).json({ authenticated: false, role: null, user: null });
    return;
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(200).json({ authenticated: false, role: null, user: null });
    return;
  }

  let csrfToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  if (!csrfToken) {
    csrfToken = setAuthCookies(res, token, payload.accountType);
  }

  if (payload.accountType === 'admin') {
    res.json({
      authenticated: true,
      role: 'admin',
      user: {
        id: payload.sub,
        username: payload.username,
        name: payload.name,
        adminRole: payload.role,
      },
      csrfToken,
    });
    return;
  }

  const customer = await Customer.findById(payload.sub)
    .select('name mobile defaultZoneId defaultAddress active')
    .lean();

  if (!customer || !customer.active) {
    res.status(200).json({ authenticated: false, role: null, user: null });
    return;
  }

  res.json({
    authenticated: true,
    role: 'customer',
    user: {
      id: String(customer._id),
      name: customer.name,
      mobile: customer.mobile,
      defaultZoneId: customer.defaultZoneId ? String(customer.defaultZoneId) : null,
      defaultAddress: customer.defaultAddress ?? '',
    },
    csrfToken,
  });
});
