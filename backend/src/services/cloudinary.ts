import { v2 as cloudinary } from 'cloudinary';
import { getEnv } from '../config/env.js';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB max for Cloudinary Free safety

export type UploadPurpose = 'product' | 'custom_reference';

export function isCloudinaryConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret);
}

function configureCloudinary() {
  const env = getEnv();
  if (!isCloudinaryConfigured()) {
    throw new Error('Cloudinary is not configured in environment variables');
  }
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  });
}

export function validateUploadMeta(params: {
  purpose: UploadPurpose;
  contentType: string;
  sizeBytes: number;
}): { ok: boolean; message?: string } {
  if (!ALLOWED_IMAGE_TYPES.has(params.contentType)) {
    return {
      ok: false,
      message: 'نوع الصورة غير مدعوم. المسموح فقط: JPG أو PNG أو WebP.',
    };
  }
  if (params.sizeBytes <= 0 || params.sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      message: 'حجم الصورة يجب أن يكون أقل من ٥ ميجابايت.',
    };
  }
  return { ok: true };
}

/**
 * Generates short-lived signed parameters for direct browser upload to Cloudinary Free.
 * Product images are public; custom reference images are stored as authenticated/private.
 */
export function createSignedUploadParams(purpose: UploadPurpose) {
  configureCloudinary();
  const env = getEnv();
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = purpose === 'product' ? 'petal/products' : 'petal/custom-references';
  const type = purpose === 'product' ? 'upload' : 'authenticated';

  // Controlled eager/delivery format: WebP only, reasonable max dimensions to protect free credits
  const paramsToSign: Record<string, string | number> = {
    folder,
    timestamp,
    type,
    allowed_formats: 'jpg,jpeg,png,webp',
  };

  const signature = cloudinary.utils.api_sign_request(paramsToSign, env.cloudinaryApiSecret);

  return {
    cloudName: env.cloudinaryCloudName,
    apiKey: env.cloudinaryApiKey,
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.cloudinaryCloudName}/image/upload`,
    timestamp,
    folder,
    type,
    allowedFormats: 'jpg,jpeg,png,webp',
    signature,
    maxBytes: MAX_UPLOAD_BYTES,
  };
}

/**
 * Builds a controlled public WebP delivery URL (no arbitrary caller transforms allowed).
 */
export function getPublicProductImageUrl(publicId: string): string {
  configureCloudinary();
  return cloudinary.url(publicId, {
    secure: true,
    format: 'webp',
    quality: 'auto',
    width: 900,
    crop: 'limit',
  });
}

/**
 * Builds a short-lived signed delivery URL for private custom-request reference images (Admin only).
 */
export function getSignedPrivateImageUrl(publicId: string): string {
  configureCloudinary();
  return cloudinary.url(publicId, {
    secure: true,
    type: 'authenticated',
    sign_url: true,
    format: 'webp',
    quality: 'auto',
    width: 1000,
    crop: 'limit',
  });
}

/**
 * Best-effort deletion of Cloudinary product images by public_id.
 * Never throws; returns list of any publicIds that failed to delete.
 */
export async function deleteCloudinaryImages(
  publicIds: string[],
): Promise<{ failed: string[] }> {
  const realIds = publicIds.filter((id) => id && !id.startsWith('seed/'));
  if (realIds.length === 0 || !isCloudinaryConfigured()) {
    return { failed: [] };
  }

  configureCloudinary();
  const failed: string[] = [];

  for (const publicId of realIds) {
    try {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
        invalidate: true,
      });
    } catch (err) {
      console.error(
        `[cloudinary] Failed to delete asset ${publicId}:`,
        err instanceof Error ? err.message : 'Unknown error',
      );
      failed.push(publicId);
    }
  }

  return { failed };
}
