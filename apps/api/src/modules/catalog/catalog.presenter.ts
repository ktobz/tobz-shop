import { Product, Variant } from '../../database/entities';

export interface VariantView {
  id: string;
  sku: string;
  title: string;
  color: string | null;
  colorHex: string | null;
  size: string | null;
  priceCents: number;
  compareAtPriceCents: number | null;
  available: number;
  lowStockThreshold: number;
  inStock: boolean;
  isActive: boolean;
}

export interface ProductCardView {
  id: string;
  slug: string;
  title: string;
  brand: string | null;
  category: { id: string; name: string; slug: string } | null;
  priceCents: number;
  compareAtPriceCents: number | null;
  currency: string;
  ratingAvg: number;
  ratingCount: number;
  soldCount: number;
  isFeatured: boolean;
  images: Array<{ url: string; alt: string | null }>;
  colors: Array<{ name: string; hex: string | null }>;
  sizes: string[];
  available: number;
  inStock: boolean;
  lowStock: boolean;
  onSale: boolean;
  badges: string[];
  variants: Array<{
    id: string;
    sku: string;
    title: string;
    color: string | null;
    colorHex: string | null;
    size: string | null;
    priceCents: number;
    available: number;
    inStock: boolean;
  }>;
  defaultVariantId: string | null;
}

export interface ProductDetailView extends ProductCardView {
  description: string;
  tags: string[];
  status: string;
  metaTitle: string | null;
  metaDescription: string | null;
  createdAt: Date;
  variants: VariantView[];
}

export function availableFor(variant: Variant): number {
  const inventory = (variant.inventory ?? [])[0];
  if (!inventory) return 0;
  return Math.max(0, inventory.quantity - inventory.reservedQuantity);
}

export function variantPrice(product: Product, variant: Variant): number {
  return variant.priceCents ?? product.priceCents;
}

export function buildVariantView(product: Product, variant: Variant): VariantView {
  const inventory = (variant.inventory ?? [])[0];
  const available = availableFor(variant);
  return {
    id: variant.id,
    sku: variant.sku,
    title: variant.title,
    color: variant.color,
    colorHex: variant.colorHex,
    size: variant.size,
    priceCents: variantPrice(product, variant),
    compareAtPriceCents: variant.compareAtPriceCents ?? product.compareAtPriceCents,
    available,
    lowStockThreshold: inventory?.lowStockThreshold ?? 5,
    inStock: available > 0,
    isActive: variant.isActive,
  };
}

export function buildProductCard(product: Product): ProductCardView {
  const variants = (product.variants ?? []).filter((variant) => variant.isActive);
  const prices = variants.map((variant) => variantPrice(product, variant));
  const priceCents = prices.length ? Math.min(...prices, product.priceCents) : product.priceCents;
  const compareCandidates = [
    product.compareAtPriceCents,
    ...variants.map((variant) => variant.compareAtPriceCents),
  ].filter((value): value is number => typeof value === 'number' && value > priceCents);
  const compareAtPriceCents = compareCandidates.length ? Math.max(...compareCandidates) : null;
  const available = variants.reduce((sum, variant) => sum + availableFor(variant), 0);
  const threshold = Math.min(
    ...variants.map((variant) => (variant.inventory ?? [])[0]?.lowStockThreshold ?? 5),
    10,
  );
  const lowStock = available > 0 && available <= threshold;
  const onSale = compareAtPriceCents !== null;
  const colors = new Map<string, { name: string; hex: string | null }>();
  const sizes = new Set<string>();
  for (const variant of variants) {
    if (variant.color) colors.set(variant.color, { name: variant.color, hex: variant.colorHex });
    if (variant.size) sizes.add(variant.size);
  }
  const badges: string[] = [];
  if (onSale) badges.push('SALE');
  if (available === 0) badges.push('Out of stock');
  else if (lowStock) badges.push('Low stock');
  else badges.push('In stock');
  if (product.isFeatured) badges.push('Featured');
  const orderedVariants = (product.variants ?? [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((variant) => {
      const variantAvailable = availableFor(variant);
      return {
        id: variant.id,
        sku: variant.sku,
        title: variant.title,
        color: variant.color,
        colorHex: variant.colorHex,
        size: variant.size,
        priceCents: variantPrice(product, variant),
        available: variantAvailable,
        inStock: variantAvailable > 0,
      };
    });

  return {
    id: product.id,
    slug: product.slug,
    title: product.title,
    brand: product.brand,
    category: product.category
      ? { id: product.category.id, name: product.category.name, slug: product.category.slug }
      : null,
    priceCents,
    compareAtPriceCents,
    currency: product.currency,
    ratingAvg: Number(product.ratingAvg ?? 0),
    ratingCount: product.ratingCount,
    soldCount: product.soldCount,
    isFeatured: product.isFeatured,
    images: (product.images ?? [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((image) => ({ url: image.url, alt: image.alt })),
    colors: [...colors.values()],
    sizes: [...sizes],
    available,
    inStock: available > 0,
    lowStock,
    onSale,
    badges,
    variants: orderedVariants,
    defaultVariantId: orderedVariants.find((variant) => variant.inStock)?.id ?? orderedVariants[0]?.id ?? null,
  };
}

export function buildProductDetail(product: Product): ProductDetailView {
  return {
    ...buildProductCard(product),
    description: product.description,
    tags: product.tags ?? [],
    status: product.status,
    metaTitle: product.metaTitle,
    metaDescription: product.metaDescription,
    createdAt: product.createdAt,
    variants: (product.variants ?? [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((variant) => buildVariantView(product, variant)),
  };
}
