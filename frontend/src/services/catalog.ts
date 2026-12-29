import { api } from './api'
import type { Category } from '../types/shop'

export type CatalogBrand = {
  id: number
  name: string
  description: string | null
  logoUrl: string | null
  active: boolean
}

export async function fetchBrands(signal: AbortSignal) {
  const { data } = await api.get<CatalogBrand[]>('/brands', { signal })
  return data
}

export async function fetchCategoryNames(signal: AbortSignal) {
  const { data } = await api.get<{ name: string }[]>('/categories', { signal })
  return data.map((item) => item.name)
}

export type CatalogVariant = {
  id: number
  color?: string | null
  sku: string
  label: string
  price: number
  originalPrice: number
  stock: number
  images?: string[]
  weight?: string | null
  size?: string | null
  specifications?: Record<string, string> | null
}

export type ProductDetail = {
  id: string
  name: string
  category: Category
  brand: string
  description: string
  color: string
  accent: string
  tag?: string | null
  specifications: Record<string, string>
  variants: CatalogVariant[]
  images?: string[]
  views?: number
}

export type CatalogProduct = ProductDetail & {
  productId: number
  views: number
  featured: boolean
  createdAt: string
}

export async function fetchProduct(slug: string, signal: AbortSignal) {
  const { data } = await api.get<ProductDetail>(`/products/${encodeURIComponent(slug)}`, { signal })
  return data
}

export async function fetchCatalog(signal: AbortSignal, category?: string) {
  const { data } = await api.get<CatalogProduct[]>('/products', {
    signal,
    params: category ? { category } : undefined,
  })
  return data
}

export function productVisitId(slug: string) {
  // Each browser history entry retains its own visit across reloads and remounts.
  const entry = window.history.state ?? {}
  const previousVisit = entry.badmiluxProductVisit
  if (previousVisit?.slug === slug) return previousVisit.id as string

  const id = crypto.randomUUID()
  window.history.replaceState({ ...entry, badmiluxProductVisit: { slug, id } }, '')
  return id
}

export async function recordProductView(slug: string, visitId: string, signal: AbortSignal) {
  const { data } = await api.post<{ views: number }>(
    `/products/${encodeURIComponent(slug)}/views`,
    { visit_id: visitId },
    { signal },
  )
  return data.views
}
