interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

interface ApiCategory {
  _id: string;
  name: string;
  slug: string;
  description?: string;
}

interface ApiProductSummary {
  name: string;
  slug: string;
  images?: Array<{ url: string; alt?: string }>;
}

interface ApiProductDetail {
  name: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  basePrice: number;
  images?: Array<{ url: string; alt?: string }>;
  category?: { name?: string; slug?: string } | null;
}

interface ApiSettings {
  whatsappNumber?: string;
  facebookUrl?: string;
}

interface RouteSeo {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  ogType: string;
  ogImage: string;
  ogImageAlt: string;
  isDefaultOgImage: boolean;
  jsonLd: unknown[];
}

const CANONICAL_ORIGIN = 'https://petal.handmadeegypt.workers.dev';
const BACKEND_ORIGIN = 'https://petal-ecru.vercel.app';
const DEFAULT_OG_IMAGE = `${CANONICAL_ORIGIN}/og-petal.png`;
const LOGO_512_URL = `${CANONICAL_ORIGIN}/logo-petal-512.png`;
const DEFAULT_TITLE = 'Petal — قطع يدوية وهدايا مصنوعة عند الطلب في المنصورة';
const DEFAULT_DESC =
  'قطع يدوية وهدايا مصنوعة عند الطلب في المنصورة، مع تغليف هدايا وبطاقة إهداء مجانية وعربون ٥٠٪ عبر إنستاباي وتأكيد الطلب عبر واتساب.';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function resolveAbsoluteImageUrl(rawUrl?: string): string {
  if (!rawUrl) return DEFAULT_OG_IMAGE;
  let url = rawUrl.trim();
  if (!url) return DEFAULT_OG_IMAGE;
  if (url.startsWith('/images/') && url.endsWith('.jpg')) {
    url = url.replace(/\.jpg$/, '.webp');
  }
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  if (url.startsWith('/')) {
    return `${CANONICAL_ORIGIN}${url}`;
  }
  return `${CANONICAL_ORIGIN}/${url}`;
}

async function fetchBackendJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${BACKEND_ORIGIN}${path}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function handleSitemap(): Promise<Response> {
  const [catData, prodData] = await Promise.all([
    fetchBackendJson<{ categories?: ApiCategory[] }>('/api/categories'),
    fetchBackendJson<{ products?: ApiProductSummary[] }>('/api/products'),
  ]);

  const categories = catData?.categories ?? [];
  const products = prodData?.products ?? [];

  const urls: string[] = [];

  urls.push(
    `  <url>\n` +
      `    <loc>${CANONICAL_ORIGIN}/</loc>\n` +
      `    <changefreq>weekly</changefreq>\n` +
      `    <priority>1.0</priority>\n` +
      `    <image:image>\n` +
      `      <image:loc>${escapeXml(DEFAULT_OG_IMAGE)}</image:loc>\n` +
      `      <image:title>${escapeXml(DEFAULT_TITLE)}</image:title>\n` +
      `    </image:image>\n` +
      `  </url>`,
  );

  for (const staticRoute of [
    { path: '/shop', freq: 'daily', priority: '0.9' },
    { path: '/custom-design', freq: 'monthly', priority: '0.8' },
    { path: '/policies', freq: 'monthly', priority: '0.6' },
  ]) {
    urls.push(
      `  <url>\n` +
        `    <loc>${CANONICAL_ORIGIN}${staticRoute.path}</loc>\n` +
        `    <changefreq>${staticRoute.freq}</changefreq>\n` +
        `    <priority>${staticRoute.priority}</priority>\n` +
        `  </url>`,
    );
  }

  for (const cat of categories) {
    if (!cat.slug) continue;
    urls.push(
      `  <url>\n` +
        `    <loc>${escapeXml(`${CANONICAL_ORIGIN}/shop?category=${encodeURIComponent(cat.slug)}`)}</loc>\n` +
        `    <changefreq>weekly</changefreq>\n` +
        `    <priority>0.8</priority>\n` +
        `  </url>`,
    );
  }

  for (const prod of products) {
    if (!prod.slug) continue;
    const imgUrl = resolveAbsoluteImageUrl(prod.images?.[0]?.url);
    const imgTitle = prod.name || 'Petal';
    urls.push(
      `  <url>\n` +
        `    <loc>${escapeXml(`${CANONICAL_ORIGIN}/product/${encodeURIComponent(prod.slug)}`)}</loc>\n` +
        `    <changefreq>weekly</changefreq>\n` +
        `    <priority>0.8</priority>\n` +
        `    <image:image>\n` +
        `      <image:loc>${escapeXml(imgUrl)}</image:loc>\n` +
        `      <image:title>${escapeXml(imgTitle)}</image:title>\n` +
        `    </image:image>\n` +
        `  </url>`,
    );
  }

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
    `${urls.join('\n')}\n` +
    `</urlset>\n`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

async function resolveRouteSeo(url: URL): Promise<RouteSeo | null> {
  const path = url.pathname;

  if (path === '/') {
    const settingsData = await fetchBackendJson<{ settings?: ApiSettings }>('/api/settings');
    const settings = settingsData?.settings;
    const rawPhone = (settings?.whatsappNumber || '201220959259').replace(/\D/g, '');
    const telephone = rawPhone ? `+${rawPhone}` : '+201220959259';
    const fbUrl = settings?.facebookUrl?.trim() || 'https://facebook.com/share/1QKgPxpRPH';
    const sameAs = fbUrl ? [fbUrl] : [];

    const onlineStoreLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'OnlineStore',
      name: 'Petal Handmade',
      url: `${CANONICAL_ORIGIN}/`,
      logo: {
        '@type': 'ImageObject',
        url: LOGO_512_URL,
        width: 512,
        height: 512,
      },
      image: DEFAULT_OG_IMAGE,
      description: DEFAULT_DESC,
      areaServed: {
        '@type': 'City',
        name: 'المنصورة، مصر',
      },
      contactPoint: {
        '@type': 'ContactPoint',
        telephone,
        contactType: 'customer service',
        availableLanguage: 'ar',
      },
    };
    if (sameAs.length > 0) {
      onlineStoreLd.sameAs = sameAs;
    }

    const websiteLd = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Petal Handmade',
      alternateName: [
        'Petal',
        'بيتال — هدايا وقطع يدوية في المنصورة',
        'petal.handmadeegypt.workers.dev',
      ],
      url: `${CANONICAL_ORIGIN}/`,
    };

    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESC,
      canonical: `${CANONICAL_ORIGIN}/`,
      robots: 'index,follow',
      ogType: 'website',
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: 'شعار متجر Petal للقطع اليدوية والهدايا في المنصورة',
      isDefaultOgImage: true,
      jsonLd: [onlineStoreLd, websiteLd],
    };
  }

  if (path === '/shop') {
    const catSlug = url.searchParams.get('category')?.trim() ?? '';
    const hasSearch = Boolean(url.searchParams.get('q')?.trim());
    let title = 'المتجر — جميع المنتجات | Petal';
    let description =
      'تصفح جميع القطع اليدوية والهدايا المصنوعة عند الطلب في المنصورة من متجر Petal.';
    let canonical = `${CANONICAL_ORIGIN}/shop`;

    if (catSlug && catSlug !== 'all') {
      const catData = await fetchBackendJson<{ categories?: ApiCategory[] }>('/api/categories');
      const matched = catData?.categories?.find((c) => c.slug === catSlug);
      if (matched) {
        title = `${matched.name} | Petal`;
        description =
          matched.description?.trim() ||
          `تصفح ${matched.name} المصنوعة عند الطلب في المنصورة من متجر Petal.`;
        canonical = `${CANONICAL_ORIGIN}/shop?category=${encodeURIComponent(matched.slug)}`;
      }
    }

    return {
      title,
      description,
      canonical,
      robots: hasSearch ? 'noindex,follow' : 'index,follow',
      ogType: 'website',
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: 'شعار متجر Petal للقطع اليدوية والهدايا في المنصورة',
      isDefaultOgImage: true,
      jsonLd: [],
    };
  }

  if (path.startsWith('/product/')) {
    const slug = decodeURIComponent(path.slice('/product/'.length)).trim().toLowerCase();
    if (!slug) return null;
    const prodData = await fetchBackendJson<{ product?: ApiProductDetail }>(
      `/api/products/${encodeURIComponent(slug)}`,
    );
    const product = prodData?.product;
    if (!product) {
      return {
        title: 'المنتج غير متاح | Petal',
        description: 'هذا المنتج غير موجود أو غير متاح حاليا في متجر Petal.',
        canonical: `${CANONICAL_ORIGIN}/shop`,
        robots: 'noindex,follow',
        ogType: 'website',
        ogImage: DEFAULT_OG_IMAGE,
        ogImageAlt: 'شعار متجر Petal',
        isDefaultOgImage: true,
        jsonLd: [],
      };
    }

    const canonical = `${CANONICAL_ORIGIN}/product/${encodeURIComponent(product.slug)}`;
    const desc =
      product.shortDescription?.trim() ||
      product.description?.trim() ||
      `${product.name} — قطعة مصنوعة عند الطلب في المنصورة من متجر Petal.`;
    const images = (product.images ?? [])
      .map((img) => resolveAbsoluteImageUrl(img.url))
      .filter(Boolean);
    const mainImage = images[0] || DEFAULT_OG_IMAGE;
    const mainAlt = product.images?.[0]?.alt?.trim() || product.name;

    const productLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      description: product.description?.trim() || desc,
      image: images.length > 0 ? images : [DEFAULT_OG_IMAGE],
      offers: {
        '@type': 'Offer',
        price: product.basePrice,
        priceCurrency: 'EGP',
        availability: 'https://schema.org/PreOrder',
        url: canonical,
        seller: {
          '@type': 'Organization',
          name: 'Petal Handmade',
        },
      },
    };
    if (product.category?.name) {
      productLd.category = product.category.name;
    }

    const breadcrumbItems: Array<Record<string, unknown>> = [
      { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${CANONICAL_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: 'المتجر', item: `${CANONICAL_ORIGIN}/shop` },
    ];
    if (product.category?.name && product.category?.slug) {
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: 3,
        name: product.category.name,
        item: `${CANONICAL_ORIGIN}/shop?category=${encodeURIComponent(product.category.slug)}`,
      });
    }
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: product.name,
      item: canonical,
    });

    const breadcrumbLd = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems,
    };

    return {
      title: `${product.name} | Petal`,
      description: desc,
      canonical,
      robots: 'index,follow',
      ogType: 'product',
      ogImage: mainImage,
      ogImageAlt: mainAlt,
      isDefaultOgImage: mainImage === DEFAULT_OG_IMAGE,
      jsonLd: [productLd, breadcrumbLd],
    };
  }

  if (path === '/custom-design') {
    return {
      title: 'طلب تصميم خاص | Petal',
      description:
        'أرسل فكرة تصميم خاص مع صورة مرجعية لمراجعتها وتحديد السعر ومدة التنفيذ في المنصورة عبر Petal.',
      canonical: `${CANONICAL_ORIGIN}/custom-design`,
      robots: 'index,follow',
      ogType: 'website',
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: 'طلب تصميم خاص من متجر Petal',
      isDefaultOgImage: true,
      jsonLd: [],
    };
  }

  if (path === '/policies') {
    return {
      title: 'السياسات وطريقة الطلب | Petal',
      description:
        'تفاصيل الصنع عند الطلب في المنصورة، عربون ٥٠٪ عبر إنستاباي، سياسة الإلغاء، الاستبدال، والتوصيل المنزلي.',
      canonical: `${CANONICAL_ORIGIN}/policies`,
      robots: 'index,follow',
      ogType: 'website',
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: 'سياسات متجر Petal',
      isDefaultOgImage: true,
      jsonLd: [],
    };
  }

  if (path === '/track') {
    return {
      title: 'تتبع الطلب | Petal',
      description: 'متابعة حالة طلبك في متجر Petal باستخدام رقم الطلب ورقم الموبايل.',
      canonical: `${CANONICAL_ORIGIN}/track`,
      robots: 'noindex,nofollow',
      ogType: 'website',
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: 'تتبع الطلب في متجر Petal',
      isDefaultOgImage: true,
      jsonLd: [],
    };
  }

  if (
    path === '/cart' ||
    path === '/checkout' ||
    path === '/login' ||
    path === '/account' ||
    path === '/admin' ||
    path.startsWith('/admin/') ||
    path.startsWith('/order-confirmation')
  ) {
    return {
      title: 'Petal — متجر القطع اليدوية والهدايا',
      description: DEFAULT_DESC,
      canonical: `${CANONICAL_ORIGIN}${path}`,
      robots: 'noindex,nofollow',
      ogType: 'website',
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: 'متجر Petal',
      isDefaultOgImage: true,
      jsonLd: [],
    };
  }

  return null;
}

function applySeoToHtml(htmlResponse: Response, seo: RouteSeo): Response {
  const rewriter = new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(seo.title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', seo.description);
      },
    })
    .on('meta[name="robots"]', {
      element(el) {
        el.setAttribute('content', seo.robots);
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', seo.canonical);
      },
    })
    .on('meta[property="og:type"]', {
      element(el) {
        el.setAttribute('content', seo.ogType);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', seo.canonical);
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', seo.title);
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', seo.description);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute('content', seo.ogImage);
      },
    })
    .on('meta[property="og:image:width"], meta[property="og:image:height"]', {
      element(el) {
        if (!seo.isDefaultOgImage) el.remove();
      },
    })
    .on('meta[property="og:image:alt"]', {
      element(el) {
        el.setAttribute('content', seo.ogImageAlt);
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute('content', seo.title);
      },
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute('content', seo.description);
      },
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute('content', seo.ogImage);
      },
    });

  if (seo.jsonLd.length > 0) {
    rewriter.on('head', {
      element(el) {
        for (const item of seo.jsonLd) {
          el.append(`<script type="application/ld+json">${safeJsonLd(item)}</script>`, {
            html: true,
          });
        }
      },
    });
  }

  return rewriter.transform(htmlResponse);
}

// بروكسي لطلبات الـ API إلى الباك إند، وخدمة خريطة الموقع وترويسات SEO الديناميكية على الحافة.
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      const target = `${BACKEND_ORIGIN}${url.pathname}${url.search}`;

      const headers = new Headers(request.headers);
      headers.delete('host');
      headers.delete('origin');
      headers.delete('referer');

      const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
      const response = await fetch(target, {
        method: request.method,
        headers,
        body: hasBody ? await request.arrayBuffer() : undefined,
        redirect: 'manual',
      });

      const responseHeaders = new Headers(response.headers);
      responseHeaders.delete('content-encoding');
      responseHeaders.delete('content-length');
      responseHeaders.delete('transfer-encoding');

      return new Response(response.body, {
        status: response.status,
        headers: responseHeaders,
      });
    }

    if (url.pathname === '/sitemap.xml' && (request.method === 'GET' || request.method === 'HEAD')) {
      return handleSitemap();
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const contentType = assetResponse.headers.get('content-type') ?? '';

    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      contentType.includes('text/html')
    ) {
      try {
        const seo = await resolveRouteSeo(url);
        if (seo) {
          return applySeoToHtml(assetResponse, seo);
        }
      } catch {
        // Fallback: serve the original shell unchanged on edge SEO error
      }
    }

    return assetResponse;
  },
};
