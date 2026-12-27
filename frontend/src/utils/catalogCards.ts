import type { CardProduct } from '../components/ProductCard'
import { products } from '../mocks/catalog'
import type { ProductDetail } from '../services/catalog'

export function toCatalogCard(product: ProductDetail): CardProduct {
  const variant = product.variants.find((item) => item.stock > 0) ?? product.variants[0]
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
  }
}
