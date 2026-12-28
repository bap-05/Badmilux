import type { CardProduct } from '../components/ProductCard'
import { products } from '../mocks/catalog'
import type { ProductDetail } from '../services/catalog'

export function toCatalogCard(product: ProductDetail): CardProduct {
  const variant = defaultVariant(product)
  const mock = products.find((item) => item.id === product.id)
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    brand: product.brand,
    color: product.color,
    accent: product.accent,
    price: variant.price,
    originalPrice: variant.originalPrice,
    style: product.specifications.style ?? '',
    weight: variant.weight ?? product.specifications.weight ?? '',
    image: product.images?.[0],
    tag: product.tag ?? undefined,
    browseOnly: !mock,
    canQuickAdd: variant.price === mock?.price && variant.stock > 0,
    priceFromApi: true,
    variantLabel: variant.label,
    fromPrice: product.variants.some((v) => v.price !== variant.price),
    variantId: variant.id,
    defaultVariantId: variant.id,
  }
}

export function defaultVariant(product: ProductDetail) {
  return product.variants.reduce((a, b) => (a.price <= b.price ? a : b))
}
export function favoriteKey(id: string, variantId: number, defaultId: number, favorites: string[]) {
  return variantId === defaultId && favorites.includes(id) ? id : id + '#' + variantId
}
