import { Link } from 'react-router-dom';
import type { ApiProduct } from '../api/client';
import { buildImageSrcSet, formatLeadTime, optimizeImageUrl } from '../utils/format';
import { Price } from './Price';

interface ProductCardProps {
  product: ApiProduct;
}

/**
 * Product card designed per BRD/SRS v0.3:
 * No fake reviews, no star ratings, no fake discounts or strikethrough prices.
 */
export function ProductCard({ product }: ProductCardProps) {
  const categoryLabel =
    typeof product.category === 'object' && product.category
      ? product.category.name
      : product.line === 'mug'
        ? 'مجات استراس'
        : 'اكسسوارات يدوية';

  const rawUrl = product.images[0]?.url || '/images/hero-petal.jpg';
  const imageUrl = optimizeImageUrl(rawUrl, 600);
  const imageSrcSet = buildImageSrcSet(rawUrl);
  const imageAlt = product.images[0]?.alt || product.name;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[18px] border border-border bg-surface shadow-[var(--shadow-card)] transition-transform duration-200 hover:-translate-y-0.5">
      <Link
        to={`/product/${product.slug}`}
        className="flex flex-1 flex-col focus-visible:rounded-[18px]"
      >
        <div className="relative aspect-square w-full overflow-hidden bg-surface-warm">
          <img
            src={imageUrl}
            srcSet={imageSrcSet}
            sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw"
            alt={imageAlt}
            width={600}
            height={600}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {product.badge && (
            <span className="absolute start-2.5 top-2.5 rounded-full border border-border/70 bg-cream/95 px-2.5 py-1 text-xs font-semibold text-maroon backdrop-blur-xs">
              {product.badge}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
          <p className="text-xs font-medium text-muted">{categoryLabel}</p>
          <h3 className="text-base font-bold leading-snug text-ink">{product.name}</h3>
          <p className="hidden text-sm leading-relaxed text-muted sm:line-clamp-2">
            {product.shortDescription}
          </p>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
            <Price amount={product.basePrice} className="text-base text-maroon sm:text-lg" />
            <span className="text-xs font-medium text-muted">
              {formatLeadTime(product.leadTimeDaysMin, product.leadTimeDaysMax)}
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
