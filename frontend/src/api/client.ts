// في الإنتاج الطلبات تمر عبر نفس دومين الموقع (rewrite في vercel.json)
// حتى تكون كوكيز الجلسة first-party ولا يحجبها متصفح الموبايل.
const API_BASE = import.meta.env.DEV ? (import.meta.env.VITE_API_BASE_URL ?? '') : '';

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

function getCsrfCookie(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)petal_csrf=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export class ApiError extends Error {
  status: number;
  code: string;
  fieldErrors?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = inMemoryCsrfToken ?? getCsrfCookie();
    if (csrf && !headers.has('X-CSRF-Token')) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت وحاول مرة أخرى.',
    );
  }

  const payload = (await response.json().catch(() => null)) as
    | {
        error?: string;
        message?: string;
        fieldErrors?: Record<string, string>;
        csrfToken?: string;
      }
    | null;

  if (payload && typeof payload.csrfToken === 'string') {
    inMemoryCsrfToken = payload.csrfToken;
  }

  if (!response.ok) {
    const fallbackCode = response.status >= 500 ? 'SERVER_ERROR' : 'REQUEST_FAILED';
    throw new ApiError(
      response.status,
      payload?.error ?? fallbackCode,
      payload?.message ?? 'تعذر إتمام الطلب الآن، حاول مرة أخرى.',
      payload?.fieldErrors,
    );
  }

  return payload as T;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface ApiCategory {
  _id: string;
  name: string;
  slug: string;
  line?: 'accessory' | 'mug';
  description: string;
  active?: boolean;
  sortOrder?: number;
  productCount?: number;
}

export interface ApiProductSummary {
  _id: string;
  name: string;
  slug: string;
  line?: 'accessory' | 'mug';
  shortDescription: string;
  basePrice: number;
  badge?: string;
  images: Array<{ publicId: string; url: string; alt: string }>;
  leadTimeDaysMin: number;
  leadTimeDaysMax: number;
  sortOrder?: number;
  category?: { _id: string; name: string; slug: string; line?: 'accessory' | 'mug' } | string;
}

export interface ApiProduct extends ApiProductSummary {
  description: string;
  modifications: Array<{
    id: string;
    name: string;
    type: 'select' | 'text';
    required: boolean;
    maxLength?: number;
    placeholder?: string;
    choices: Array<{ id: string; label: string; priceDelta: number }>;
  }>;
  active: boolean;
}

export interface ApiZone {
  _id: string;
  name: string;
  fee: number;
  active?: boolean;
  sortOrder?: number;
}

export interface ApiPublicSettings {
  storeOpen: boolean;
  giftWrappingFee: number;
  whatsappNumber: string;
  facebookUrl: string;
  announcementText: string;
  policyVersion: string;
  instapayDetails?: string;
  hasInstapayDetails: boolean;
}

export interface AdminOrder {
  _id: string;
  orderCode: string;
  customerName: string;
  mobile: string;
  zoneSnapshot: { name: string; fee: number };
  address: string;
  notes?: string;
  items: Array<{
    productName: string;
    quantity: number;
    unitPrice: number;
    modifications: Array<{ groupName: string; valueLabel: string; priceDelta: number }>;
  }>;
  giftWrapping: boolean;
  giftWrapFee: number;
  giftMessage?: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  depositDue: number;
  depositPaid: number;
  remainder: number;
  status: string;
  statusLabel: string;
  productionStartedAt: string | null;
  cancellationRefundNote?: string;
  createdAt: string;
  statusHistory: Array<{ status: string; at: string; by: string; note?: string }>;
}

export interface ApiCustomRequest {
  _id: string;
  requestCode?: string | null;
  customerId?: string | null;
  customerName: string;
  mobile: string;
  description: string;
  referenceImageIds: string[];
  referenceImageUrls: string[];
  status: 'new' | 'quoted' | 'accepted' | 'rejected' | 'deposit_confirmed' | 'in_production' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  quotedPrice?: number;
  quotedLeadTime?: string;
  quotedDeposit?: number;
  quoteNote?: string;
  depositPaid?: number;
  customerDecisionAt?: string | null;
  createdAt: string;
}

export interface ApiNotification {
  _id: string;
  type: string;
  title: string;
  message: string;
  link: string;
  readAt: string | null;
  createdAt: string;
}

export interface ApiMyCustomRequest {
  id: string;
  requestCode?: string | null;
  description: string;
  referenceImageUrls?: string[];
  status: 'new' | 'quoted' | 'accepted' | 'rejected' | 'deposit_confirmed' | 'in_production' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  quotedPrice: number | null;
  quotedLeadTime: string | null;
  quotedDeposit: number | null;
  depositPaid: number;
  quoteNote: string;
  customerDecisionAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SignedUploadParams {
  cloudName: string;
  apiKey: string;
  uploadUrl: string;
  timestamp: number;
  folder: string;
  type: 'upload' | 'authenticated';
  allowedFormats: string;
  signature: string;
  maxBytes: number;
}

/**
 * Uploads an image directly from the browser to Cloudinary using short-lived signed params.
 */
export async function uploadToCloudinarySigned(
  file: File,
  signEndpoint: '/api/admin/uploads/sign' | '/api/uploads/custom-reference',
  purpose: 'product' | 'custom_reference',
): Promise<{ publicId: string; url: string }> {
  const { upload } = await apiFetch<{ upload: SignedUploadParams }>(signEndpoint, {
    method: 'POST',
    body: JSON.stringify({
      purpose,
      contentType: file.type,
      sizeBytes: file.size,
    }),
  });

  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', upload.apiKey);
  formData.append('timestamp', String(upload.timestamp));
  formData.append('signature', upload.signature);
  formData.append('folder', upload.folder);
  formData.append('type', upload.type);
  formData.append('allowed_formats', upload.allowedFormats);

  const cloudRes = await fetch(upload.uploadUrl, {
    method: 'POST',
    body: formData,
  });

  if (!cloudRes.ok) {
    throw new Error('تعذر رفع الصورة إلى خدمة الصور، حاول مرة أخرى.');
  }

  const data = (await cloudRes.json()) as { public_id: string; secure_url: string };
  return {
    publicId: data.public_id,
    url: data.secure_url,
  };
}