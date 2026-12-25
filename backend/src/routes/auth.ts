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
import { AdminUser, AuditLog, AuthIdentity } from '../models/admin.js';
import { Customer } from '../models/customer.js';
import { loginSchema, signupSchema } from '../validation/schemas.js';

export const authRouter = Router();

const ACCOUNT_EXISTS_MESSAGE =
  'يوجد حساب مسجل برقم الموبايل ده بالفعل. سجل الدخول أو استخدم رقم موبايل تاني.';

function buildValidationPayload(error: {
  issues: Array<{ path: PropertyKey[]; message: string }>;
}): { error: string; message: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = typeof issue.path[0] === 'string' ? issue.path[0] : '';
    if (key && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }

  const firstIssue = error.issues[0];
  const firstField = typeof firstIssue?.path[0] === 'string' ? firstIssue.path[0] : '';
  let code = 'VALIDATION_ERROR';
  if (firstField === 'name') code = 'INVALID_NAME';
  else if (firstField === 'mobile') code = 'INVALID_MOBILE';
  else if (firstField === 'password') code = 'WEAK_PASSWORD';
  else if (firstField === 'confirmPassword') code = 'PASSWORD_MISMATCH';
  else if (firstField === 'identifier') code = 'INVALID_IDENTIFIER';

  return {
    error: code,
    message: firstIssue?.message ?? 'البيانات المدخلة غير صالحة.',
    fieldErrors,
  };
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: number }).code === 11000
  );
}

authRouter.post('/signup', signupLimiter, async (req: Request, res: Response) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(buildValidationPayload(parsed.error));
    return;
  }

  const rawMobileLower = parsed.data.mobile.trim().toLowerCase();
  const normalizedMobile = normalizeEgyptianPhone(parsed.data.mobile);

  // Reject any identifier belonging to an Admin account or an existing Customer
  const [adminConflict, customerConflict, identityConflict] = await Promise.all([
    AdminUser.exists({
      $or: [
        { username: normalizedMobile },
        { username: rawMobileLower },
        { mobile: normalizedMobile },
      ],
    }),
    Customer.exists({ mobile: normalizedMobile }),
    AuthIdentity.exists({ identifier: normalizedMobile }),
  ]);

  if (adminConflict || customerConflict || identityConflict) {
    res.status(409).json({
      error: 'ACCOUNT_ALREADY_EXISTS',
      message: ACCOUNT_EXISTS_MESSAGE,
    });
    return;
  }

  const passwordHash = await argon2.hash(parsed.data.password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  let customer;
  try {
    customer = await Customer.create({
      name: parsed.data.name,
      mobile: normalizedMobile,
      passwordHash,
      active: true,
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      res.status(409).json({
        error: 'ACCOUNT_ALREADY_EXISTS',
        message: ACCOUNT_EXISTS_MESSAGE,
      });
      return;
    }
    throw err;
  }

  try {
    await AuthIdentity.create({
      identifier: normalizedMobile,
      kind: 'customer',
      refId: customer._id,
    });
  } catch (err) {
    // Roll back customer if concurrent signup raced on the unique AuthIdentity index
    await Customer.deleteOne({ _id: customer._id });
    if (isDuplicateKeyError(err)) {
      res.status(409).json({
        error: 'ACCOUNT_ALREADY_EXISTS',
        message: ACCOUNT_EXISTS_MESSAGE,
      });
      return;
    }
    throw err;
  }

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
    res.status(400).json(buildValidationPayload(parsed.error));
    return;
  }

  const rawIdentifier = parsed.data.identifier.trim();
  const identifierLower = rawIdentifier.toLowerCase();
  const maybeMobile = isValidEgyptianMobile(rawIdentifier)
    ? normalizeEgyptianPhone(rawIdentifier)
    : null;

  // 1. Check AdminUser first (matches username or optional admin mobile)
  const admin = await AdminUser.findOne({
    active: true,
    $or: [
      { username: identifierLower },
      ...(maybeMobile ? [{ username: maybeMobile }, { mobile: maybeMobile }] : []),
    ],
  }).lean();

  if (admin) {
    if (maybeMobile) {
      const legacyDup = await Customer.exists({ mobile: maybeMobile });
      if (legacyDup) {
        console.warn(
          '[auth] Legacy duplicate customer account detected matching Admin identifier; Admin takes precedence.',
        );
      }
    }

    const valid = await argon2.verify(admin.passwordHash, passwordOrEmpty(parsed.data.password));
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
  if (maybeMobile) {
    const customer = await Customer.findOne({ mobile: maybeMobile, active: true }).lean();
    if (customer) {
      // Defense in depth: block customer login if any AdminUser shares this identifier
      const adminCollision = await AdminUser.exists({
        $or: [{ username: maybeMobile }, { mobile: maybeMobile }],
      });
      if (adminCollision) {
        console.warn(
          '[auth] Blocked duplicate customer login colliding with Admin identifier.',
        );
        res.status(401).json({
          error: 'INVALID_CREDENTIALS',
          message: 'بيانات الدخول غير صحيحة.',
        });
        return;
      }

      const valid = await argon2.verify(customer.passwordHash, parsed.data.password);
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

function passwordOrEmpty(value: string): string {
  return value;
}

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
