const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/**
 * Converts ASCII digits to Arabic-Indic numerals for display.
 * Example: 185 -> "١٨٥"
 */
export function toArabicIndic(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => ARABIC_INDIC_DIGITS[Number(digit)] ?? digit);
}

/**
 * Formats an EGP amount using Arabic-Indic numerals with "ج.م." suffix.
 * Example: 240 -> "٢٤٠ ج.م."
 */
export function formatEGP(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = new Intl.NumberFormat('ar-EG', {
    maximumFractionDigits: 0,
  }).format(rounded);
  return `${formatted} ج.م.`;
}

/**
 * Calculates order totals including deposit rule (50% rounded up to nearest EGP).
 * NOTE: Whether delivery fee is included in the 50% deposit is a configurable business rule
 * (currently: deposit = 50% of total including delivery, clearly stated in UI copy).
 */
export function calculateOrderTotals(params: {
  subtotal: number;
  giftWrappingSelected: boolean;
  giftWrappingFee: number;
  deliveryFee: number;
}) {
  const giftWrap = params.giftWrappingSelected ? params.giftWrappingFee : 0;
  const total = params.subtotal + giftWrap + params.deliveryFee;
  const deposit = Math.ceil(total * 0.5);
  const remainder = total - deposit;
  return {
    subtotal: params.subtotal,
    giftWrap,
    deliveryFee: params.deliveryFee,
    total,
    deposit,
    remainder,
  };
}

/**
 * Normalizes Egyptian mobile numbers for validation (accepts spaces, dashes, +20 prefix).
 */
export function normalizeEgyptianPhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.startsWith('20') && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function isValidEgyptianMobile(input: string): boolean {
  const normalized = normalizeEgyptianPhone(input);
  return /^01[0125]\d{8}$/.test(normalized);
}

export function fieldInputClass(hasError?: boolean): string {
  return `w-full min-h-12 rounded-[16px] border bg-surface px-4 py-2.5 text-base text-ink placeholder:text-muted/75 transition-colors focus:border-maroon focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-warm disabled:opacity-70 ${
    hasError ? 'border-danger bg-danger-bg/30' : 'border-border-strong'
  }`;
}

export function formatLeadTime(minDays: number, maxDays: number): string {
  if (minDays === maxDays) {
    return `${toArabicIndic(minDays)} أيام عمل`;
  }
  return `${toArabicIndic(minDays)} إلى ${toArabicIndic(maxDays)} أيام عمل`;
}

export function isMongoObjectId(id: string): boolean {
  return /^[a-f\d]{24}$/i.test(id);
}

const LOCAL_400W_IMAGES = new Set([
  '/images/accessory-bracelet.webp',
  '/images/accessory-hairclip.webp',
  '/images/accessory-necklace.webp',
  '/images/gift-wrapping.webp',
  '/images/rhinestone-mug.webp',
]);

/**
 * Optimizes Cloudinary image URLs with f_auto,q_auto,w_<width>,c_limit
 * and maps local /images/*.jpg assets to their compressed .webp equivalents.
 */
export function optimizeImageUrl(url: string, width = 600): string {
  if (!url) return '/images/hero-petal-480.webp';
  if (url.includes('res.cloudinary.com') && url.includes('/image/upload/')) {
    const marker = '/image/upload/';
    const idx = url.indexOf(marker);
    const after = url.slice(idx + marker.length);
    if (after.startsWith('f_auto') || after.startsWith('q_auto')) {
      return url;
    }
    return `${url.slice(0, idx + marker.length)}f_auto,q_auto,w_${width},c_limit/${after}`;
  }
  if (url.startsWith('/images/') && url.endsWith('.jpg')) {
    return url.replace(/\.jpg$/, '.webp');
  }
  return url;
}

/**
 * Returns a responsive srcSet string for product/category images when available.
 */
export function buildImageSrcSet(url: string): string | undefined {
  if (!url) return undefined;
  if (url.includes('res.cloudinary.com') && url.includes('/image/upload/')) {
    return `${optimizeImageUrl(url, 400)} 400w, ${optimizeImageUrl(url, 600)} 600w`;
  }
  const webpUrl = optimizeImageUrl(url, 600);
  if (LOCAL_400W_IMAGES.has(webpUrl)) {
    const smallUrl = webpUrl.replace(/\.webp$/, '-400.webp');
    return `${smallUrl} 400w, ${webpUrl} 600w`;
  }
  return undefined;
}
