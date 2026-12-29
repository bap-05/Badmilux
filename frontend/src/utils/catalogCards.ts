import type { CardProduct } from '../components/ProductCard'
import { products } from '../mocks/catalog'
import type { ProductDetail } from '../services/catalog'
import { cartApiEnabled } from '../services/cart'
import type { Product } from '../types/shop'
import { productOptions } from './promotions'

export function productPath(id: string, variantId?: number) {
  return `/san-pham/${id}` + (variantId == null ? '' : `?variant=${variantId}`)
}

export function demoDetails(product: Product): ProductDetail {
  const { style, weight, balance, flex } = product
  return {
    ...product,
    specifications: { style, weight, balance, flex },
    variants: productOptions(product.category).map((label, id) => ({
      id,
      sku: '',
      label,
      price: product.price,
      originalPrice: product.originalPrice,
      stock: product.stock,
    })),
  }
}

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
    browseOnly: !mock && !cartApiEnabled,
    canCompare: !!mock,
    detail: product,
    canQuickAdd: product.variants.some((item) => item.stock > 0),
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
