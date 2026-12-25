var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker/index.ts
var CANONICAL_ORIGIN = "https://petal.handmadeegypt.workers.dev";
var BACKEND_ORIGIN = "https://petal-ecru.vercel.app";
var DEFAULT_OG_IMAGE = `${CANONICAL_ORIGIN}/og-petal.png`;
var LOGO_512_URL = `${CANONICAL_ORIGIN}/logo-petal-512.png`;
var DEFAULT_TITLE = "Petal \u2014 \u0642\u0637\u0639 \u064A\u062F\u0648\u064A\u0629 \u0648\u0647\u062F\u0627\u064A\u0627 \u0645\u0635\u0646\u0648\u0639\u0629 \u0639\u0646\u062F \u0627\u0644\u0637\u0644\u0628 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629";
var DEFAULT_DESC = "\u0642\u0637\u0639 \u064A\u062F\u0648\u064A\u0629 \u0648\u0647\u062F\u0627\u064A\u0627 \u0645\u0635\u0646\u0648\u0639\u0629 \u0639\u0646\u062F \u0627\u0644\u0637\u0644\u0628 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629\u060C \u0645\u0639 \u062A\u063A\u0644\u064A\u0641 \u0647\u062F\u0627\u064A\u0627 \u0648\u0628\u0637\u0627\u0642\u0629 \u0625\u0647\u062F\u0627\u0621 \u0645\u062C\u0627\u0646\u064A\u0629 \u0648\u0639\u0631\u0628\u0648\u0646 \u0665\u0660\u066A \u0639\u0628\u0631 \u0625\u0646\u0633\u062A\u0627\u0628\u0627\u064A \u0648\u062A\u0623\u0643\u064A\u062F \u0627\u0644\u0637\u0644\u0628 \u0639\u0628\u0631 \u0648\u0627\u062A\u0633\u0627\u0628.";
function escapeXml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
__name(escapeXml, "escapeXml");
function safeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
__name(safeJsonLd, "safeJsonLd");
function resolveAbsoluteImageUrl(rawUrl) {
  if (!rawUrl) return DEFAULT_OG_IMAGE;
  let url = rawUrl.trim();
  if (!url) return DEFAULT_OG_IMAGE;
  if (url.startsWith("/images/") && url.endsWith(".jpg")) {
    url = url.replace(/\.jpg$/, ".webp");
  }
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }
  if (url.startsWith("/")) {
    return `${CANONICAL_ORIGIN}${url}`;
  }
  return `${CANONICAL_ORIGIN}/${url}`;
}
__name(resolveAbsoluteImageUrl, "resolveAbsoluteImageUrl");
async function fetchBackendJson(path) {
  try {
    const res = await fetch(`${BACKEND_ORIGIN}${path}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4e3)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
__name(fetchBackendJson, "fetchBackendJson");
async function handleSitemap() {
  const [catData, prodData] = await Promise.all([
    fetchBackendJson("/api/categories"),
    fetchBackendJson("/api/products")
  ]);
  const categories = catData?.categories ?? [];
  const products = prodData?.products ?? [];
  const urls = [];
  urls.push(
    `  <url>
    <loc>${CANONICAL_ORIGIN}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
    <image:image>
      <image:loc>${escapeXml(DEFAULT_OG_IMAGE)}</image:loc>
      <image:title>${escapeXml(DEFAULT_TITLE)}</image:title>
    </image:image>
  </url>`
  );
  for (const staticRoute of [
    { path: "/shop", freq: "daily", priority: "0.9" },
    { path: "/custom-design", freq: "monthly", priority: "0.8" },
    { path: "/policies", freq: "monthly", priority: "0.6" }
  ]) {
    urls.push(
      `  <url>
    <loc>${CANONICAL_ORIGIN}${staticRoute.path}</loc>
    <changefreq>${staticRoute.freq}</changefreq>
    <priority>${staticRoute.priority}</priority>
  </url>`
    );
  }
  for (const cat of categories) {
    if (!cat.slug) continue;
    urls.push(
      `  <url>
    <loc>${escapeXml(`${CANONICAL_ORIGIN}/shop?category=${encodeURIComponent(cat.slug)}`)}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`
    );
  }
  for (const prod of products) {
    if (!prod.slug) continue;
    const imgUrl = resolveAbsoluteImageUrl(prod.images?.[0]?.url);
    const imgTitle = prod.name || "Petal";
    urls.push(
      `  <url>
    <loc>${escapeXml(`${CANONICAL_ORIGIN}/product/${encodeURIComponent(prod.slug)}`)}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
    <image:image>
      <image:loc>${escapeXml(imgUrl)}</image:loc>
      <image:title>${escapeXml(imgTitle)}</image:title>
    </image:image>
  </url>`
    );
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.join("\n")}
</urlset>
`;
  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600"
    }
  });
}
__name(handleSitemap, "handleSitemap");
async function resolveRouteSeo(url) {
  const path = url.pathname;
  if (path === "/") {
    const settingsData = await fetchBackendJson("/api/settings");
    const settings = settingsData?.settings;
    const rawPhone = (settings?.whatsappNumber || "201220959259").replace(/\D/g, "");
    const telephone = rawPhone ? `+${rawPhone}` : "+201220959259";
    const fbUrl = settings?.facebookUrl?.trim() || "https://facebook.com/share/1QKgPxpRPH";
    const sameAs = fbUrl ? [fbUrl] : [];
    const onlineStoreLd = {
      "@context": "https://schema.org",
      "@type": "OnlineStore",
      name: "Petal",
      url: `${CANONICAL_ORIGIN}/`,
      logo: {
        "@type": "ImageObject",
        url: LOGO_512_URL,
        width: 512,
        height: 512
      },
      image: DEFAULT_OG_IMAGE,
      description: DEFAULT_DESC,
      areaServed: {
        "@type": "City",
        name: "\u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629\u060C \u0645\u0635\u0631"
      },
      contactPoint: {
        "@type": "ContactPoint",
        telephone,
        contactType: "customer service",
        availableLanguage: "ar"
      }
    };
    if (sameAs.length > 0) {
      onlineStoreLd.sameAs = sameAs;
    }
    const websiteLd = {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Petal",
      alternateName: "\u0628\u064A\u062A\u0627\u0644 \u2014 \u0647\u062F\u0627\u064A\u0627 \u0648\u0642\u0637\u0639 \u064A\u062F\u0648\u064A\u0629 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629",
      url: `${CANONICAL_ORIGIN}/`
    };
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESC,
      canonical: `${CANONICAL_ORIGIN}/`,
      robots: "index,follow",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: "\u0634\u0639\u0627\u0631 \u0645\u062A\u062C\u0631 Petal \u0644\u0644\u0642\u0637\u0639 \u0627\u0644\u064A\u062F\u0648\u064A\u0629 \u0648\u0627\u0644\u0647\u062F\u0627\u064A\u0627 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629",
      isDefaultOgImage: true,
      jsonLd: [onlineStoreLd, websiteLd]
    };
  }
  if (path === "/shop") {
    const catSlug = url.searchParams.get("category")?.trim() ?? "";
    const hasSearch = Boolean(url.searchParams.get("q")?.trim());
    let title = "\u0627\u0644\u0645\u062A\u062C\u0631 \u2014 \u062C\u0645\u064A\u0639 \u0627\u0644\u0645\u0646\u062A\u062C\u0627\u062A | Petal";
    let description = "\u062A\u0635\u0641\u062D \u062C\u0645\u064A\u0639 \u0627\u0644\u0642\u0637\u0639 \u0627\u0644\u064A\u062F\u0648\u064A\u0629 \u0648\u0627\u0644\u0647\u062F\u0627\u064A\u0627 \u0627\u0644\u0645\u0635\u0646\u0648\u0639\u0629 \u0639\u0646\u062F \u0627\u0644\u0637\u0644\u0628 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629 \u0645\u0646 \u0645\u062A\u062C\u0631 Petal.";
    let canonical = `${CANONICAL_ORIGIN}/shop`;
    if (catSlug && catSlug !== "all") {
      const catData = await fetchBackendJson("/api/categories");
      const matched = catData?.categories?.find((c) => c.slug === catSlug);
      if (matched) {
        title = `${matched.name} | Petal`;
        description = matched.description?.trim() || `\u062A\u0635\u0641\u062D ${matched.name} \u0627\u0644\u0645\u0635\u0646\u0648\u0639\u0629 \u0639\u0646\u062F \u0627\u0644\u0637\u0644\u0628 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629 \u0645\u0646 \u0645\u062A\u062C\u0631 Petal.`;
        canonical = `${CANONICAL_ORIGIN}/shop?category=${encodeURIComponent(matched.slug)}`;
      }
    }
    return {
      title,
      description,
      canonical,
      robots: hasSearch ? "noindex,follow" : "index,follow",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: "\u0634\u0639\u0627\u0631 \u0645\u062A\u062C\u0631 Petal \u0644\u0644\u0642\u0637\u0639 \u0627\u0644\u064A\u062F\u0648\u064A\u0629 \u0648\u0627\u0644\u0647\u062F\u0627\u064A\u0627 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629",
      isDefaultOgImage: true,
      jsonLd: []
    };
  }
  if (path.startsWith("/product/")) {
    const slug = decodeURIComponent(path.slice("/product/".length)).trim().toLowerCase();
    if (!slug) return null;
    const prodData = await fetchBackendJson(
      `/api/products/${encodeURIComponent(slug)}`
    );
    const product = prodData?.product;
    if (!product) {
      return {
        title: "\u0627\u0644\u0645\u0646\u062A\u062C \u063A\u064A\u0631 \u0645\u062A\u0627\u062D | Petal",
        description: "\u0647\u0630\u0627 \u0627\u0644\u0645\u0646\u062A\u062C \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0623\u0648 \u063A\u064A\u0631 \u0645\u062A\u0627\u062D \u062D\u0627\u0644\u064A\u0627 \u0641\u064A \u0645\u062A\u062C\u0631 Petal.",
        canonical: `${CANONICAL_ORIGIN}/shop`,
        robots: "noindex,follow",
        ogType: "website",
        ogImage: DEFAULT_OG_IMAGE,
        ogImageAlt: "\u0634\u0639\u0627\u0631 \u0645\u062A\u062C\u0631 Petal",
        isDefaultOgImage: true,
        jsonLd: []
      };
    }
    const canonical = `${CANONICAL_ORIGIN}/product/${encodeURIComponent(product.slug)}`;
    const desc = product.shortDescription?.trim() || product.description?.trim() || `${product.name} \u2014 \u0642\u0637\u0639\u0629 \u0645\u0635\u0646\u0648\u0639\u0629 \u0639\u0646\u062F \u0627\u0644\u0637\u0644\u0628 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629 \u0645\u0646 \u0645\u062A\u062C\u0631 Petal.`;
    const images = (product.images ?? []).map((img) => resolveAbsoluteImageUrl(img.url)).filter(Boolean);
    const mainImage = images[0] || DEFAULT_OG_IMAGE;
    const mainAlt = product.images?.[0]?.alt?.trim() || product.name;
    const productLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      description: product.description?.trim() || desc,
      image: images.length > 0 ? images : [DEFAULT_OG_IMAGE],
      offers: {
        "@type": "Offer",
        price: product.basePrice,
        priceCurrency: "EGP",
        availability: "https://schema.org/PreOrder",
        url: canonical,
        seller: {
          "@type": "Organization",
          name: "Petal"
        }
      }
    };
    if (product.category?.name) {
      productLd.category = product.category.name;
    }
    const breadcrumbItems = [
      { "@type": "ListItem", position: 1, name: "\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629", item: `${CANONICAL_ORIGIN}/` },
      { "@type": "ListItem", position: 2, name: "\u0627\u0644\u0645\u062A\u062C\u0631", item: `${CANONICAL_ORIGIN}/shop` }
    ];
    if (product.category?.name && product.category?.slug) {
      breadcrumbItems.push({
        "@type": "ListItem",
        position: 3,
        name: product.category.name,
        item: `${CANONICAL_ORIGIN}/shop?category=${encodeURIComponent(product.category.slug)}`
      });
    }
    breadcrumbItems.push({
      "@type": "ListItem",
      position: breadcrumbItems.length + 1,
      name: product.name,
      item: canonical
    });
    const breadcrumbLd = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbItems
    };
    return {
      title: `${product.name} | Petal`,
      description: desc,
      canonical,
      robots: "index,follow",
      ogType: "product",
      ogImage: mainImage,
      ogImageAlt: mainAlt,
      isDefaultOgImage: mainImage === DEFAULT_OG_IMAGE,
      jsonLd: [productLd, breadcrumbLd]
    };
  }
  if (path === "/custom-design") {
    return {
      title: "\u0637\u0644\u0628 \u062A\u0635\u0645\u064A\u0645 \u062E\u0627\u0635 | Petal",
      description: "\u0623\u0631\u0633\u0644 \u0641\u0643\u0631\u0629 \u062A\u0635\u0645\u064A\u0645 \u062E\u0627\u0635 \u0645\u0639 \u0635\u0648\u0631\u0629 \u0645\u0631\u062C\u0639\u064A\u0629 \u0644\u0645\u0631\u0627\u062C\u0639\u062A\u0647\u0627 \u0648\u062A\u062D\u062F\u064A\u062F \u0627\u0644\u0633\u0639\u0631 \u0648\u0645\u062F\u0629 \u0627\u0644\u062A\u0646\u0641\u064A\u0630 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629 \u0639\u0628\u0631 Petal.",
      canonical: `${CANONICAL_ORIGIN}/custom-design`,
      robots: "index,follow",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: "\u0637\u0644\u0628 \u062A\u0635\u0645\u064A\u0645 \u062E\u0627\u0635 \u0645\u0646 \u0645\u062A\u062C\u0631 Petal",
      isDefaultOgImage: true,
      jsonLd: []
    };
  }
  if (path === "/policies") {
    return {
      title: "\u0627\u0644\u0633\u064A\u0627\u0633\u0627\u062A \u0648\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u0637\u0644\u0628 | Petal",
      description: "\u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0644\u0635\u0646\u0639 \u0639\u0646\u062F \u0627\u0644\u0637\u0644\u0628 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0648\u0631\u0629\u060C \u0639\u0631\u0628\u0648\u0646 \u0665\u0660\u066A \u0639\u0628\u0631 \u0625\u0646\u0633\u062A\u0627\u0628\u0627\u064A\u060C \u0633\u064A\u0627\u0633\u0629 \u0627\u0644\u0625\u0644\u063A\u0627\u0621\u060C \u0627\u0644\u0627\u0633\u062A\u0628\u062F\u0627\u0644\u060C \u0648\u0627\u0644\u062A\u0648\u0635\u064A\u0644 \u0627\u0644\u0645\u0646\u0632\u0644\u064A.",
      canonical: `${CANONICAL_ORIGIN}/policies`,
      robots: "index,follow",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: "\u0633\u064A\u0627\u0633\u0627\u062A \u0645\u062A\u062C\u0631 Petal",
      isDefaultOgImage: true,
      jsonLd: []
    };
  }
  if (path === "/track") {
    return {
      title: "\u062A\u062A\u0628\u0639 \u0627\u0644\u0637\u0644\u0628 | Petal",
      description: "\u0645\u062A\u0627\u0628\u0639\u0629 \u062D\u0627\u0644\u0629 \u0637\u0644\u0628\u0643 \u0641\u064A \u0645\u062A\u062C\u0631 Petal \u0628\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0631\u0642\u0645 \u0627\u0644\u0637\u0644\u0628 \u0648\u0631\u0642\u0645 \u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644.",
      canonical: `${CANONICAL_ORIGIN}/track`,
      robots: "noindex,nofollow",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: "\u062A\u062A\u0628\u0639 \u0627\u0644\u0637\u0644\u0628 \u0641\u064A \u0645\u062A\u062C\u0631 Petal",
      isDefaultOgImage: true,
      jsonLd: []
    };
  }
  if (path === "/cart" || path === "/checkout" || path === "/login" || path === "/account" || path === "/admin" || path.startsWith("/admin/") || path.startsWith("/order-confirmation")) {
    return {
      title: "Petal \u2014 \u0645\u062A\u062C\u0631 \u0627\u0644\u0642\u0637\u0639 \u0627\u0644\u064A\u062F\u0648\u064A\u0629 \u0648\u0627\u0644\u0647\u062F\u0627\u064A\u0627",
      description: DEFAULT_DESC,
      canonical: `${CANONICAL_ORIGIN}${path}`,
      robots: "noindex,nofollow",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: "\u0645\u062A\u062C\u0631 Petal",
      isDefaultOgImage: true,
      jsonLd: []
    };
  }
  return null;
}
__name(resolveRouteSeo, "resolveRouteSeo");
function applySeoToHtml(htmlResponse, seo) {
  const rewriter = new HTMLRewriter().on("title", {
    element(el) {
      el.setInnerContent(seo.title);
    }
  }).on('meta[name="description"]', {
    element(el) {
      el.setAttribute("content", seo.description);
    }
  }).on('meta[name="robots"]', {
    element(el) {
      el.setAttribute("content", seo.robots);
    }
  }).on('link[rel="canonical"]', {
    element(el) {
      el.setAttribute("href", seo.canonical);
    }
  }).on('meta[property="og:type"]', {
    element(el) {
      el.setAttribute("content", seo.ogType);
    }
  }).on('meta[property="og:url"]', {
    element(el) {
      el.setAttribute("content", seo.canonical);
    }
  }).on('meta[property="og:title"]', {
    element(el) {
      el.setAttribute("content", seo.title);
    }
  }).on('meta[property="og:description"]', {
    element(el) {
      el.setAttribute("content", seo.description);
    }
  }).on('meta[property="og:image"]', {
    element(el) {
      el.setAttribute("content", seo.ogImage);
    }
  }).on('meta[property="og:image:width"], meta[property="og:image:height"]', {
    element(el) {
      if (!seo.isDefaultOgImage) el.remove();
    }
  }).on('meta[property="og:image:alt"]', {
    element(el) {
      el.setAttribute("content", seo.ogImageAlt);
    }
  }).on('meta[name="twitter:title"]', {
    element(el) {
      el.setAttribute("content", seo.title);
    }
  }).on('meta[name="twitter:description"]', {
    element(el) {
      el.setAttribute("content", seo.description);
    }
  }).on('meta[name="twitter:image"]', {
    element(el) {
      el.setAttribute("content", seo.ogImage);
    }
  });
  if (seo.jsonLd.length > 0) {
    rewriter.on("head", {
      element(el) {
        for (const item of seo.jsonLd) {
          el.append(`<script type="application/ld+json">${safeJsonLd(item)}<\/script>`, {
            html: true
          });
        }
      }
    });
  }
  return rewriter.transform(htmlResponse);
}
__name(applySeoToHtml, "applySeoToHtml");
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      const target = `${BACKEND_ORIGIN}${url.pathname}${url.search}`;
      const headers = new Headers(request.headers);
      headers.delete("host");
      headers.delete("origin");
      headers.delete("referer");
      const hasBody = request.method !== "GET" && request.method !== "HEAD";
      const response = await fetch(target, {
        method: request.method,
        headers,
        body: hasBody ? await request.arrayBuffer() : void 0,
        redirect: "manual"
      });
      const responseHeaders = new Headers(response.headers);
      responseHeaders.delete("content-encoding");
      responseHeaders.delete("content-length");
      responseHeaders.delete("transfer-encoding");
      return new Response(response.body, {
        status: response.status,
        headers: responseHeaders
      });
    }
    if (url.pathname === "/sitemap.xml" && (request.method === "GET" || request.method === "HEAD")) {
      return handleSitemap();
    }
    const assetResponse = await env.ASSETS.fetch(request);
    const contentType = assetResponse.headers.get("content-type") ?? "";
    if ((request.method === "GET" || request.method === "HEAD") && contentType.includes("text/html")) {
      try {
        const seo = await resolveRouteSeo(url);
        if (seo) {
          return applySeoToHtml(assetResponse, seo);
        }
      } catch {
      }
    }
    return assetResponse;
  }
};

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-3WnIbj/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-3WnIbj/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
