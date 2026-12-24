export function getEnv() {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const isProduction = nodeEnv === 'production';

  const sameSiteEnv = process.env.COOKIE_SAME_SITE?.toLowerCase();
  const cookieSameSite: 'lax' | 'strict' | 'none' =
    sameSiteEnv === 'strict' || sameSiteEnv === 'none' || sameSiteEnv === 'lax'
      ? sameSiteEnv
      : isProduction
        ? 'none'
        : 'lax';

  const cookieSecure =
    isProduction ||
    cookieSameSite === 'none' ||
    (process.env.COOKIE_SECURE ?? 'false').toLowerCase() === 'true';

  return {
    nodeEnv,
    isProduction,
    port: Number(process.env.PORT ?? 4000),
    corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    mongoUri: process.env.MONGODB_URI ?? '',
    jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? '',
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '12h',
    cookieSecure,
    cookieSameSite,
    cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME ?? '',
    cloudinaryApiKey: process.env.CLOUDINARY_API_KEY ?? '',
    cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET ?? '',
  };
}
