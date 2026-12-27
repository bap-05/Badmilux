import type { CatalogBrand, CatalogProduct } from './catalog'
import { api } from './api'

export type HomeBanner = {
  title: string
  description: string
  eyebrow: string
  buttons: { label: string; url: string }[]
  seconds: number
  slides: {
    id: number
    name: string
    subtitle: string
    imageUrl: string
    productSlugs: string[]
  }[]
}

export type HomeData = {
  banner: HomeBanner | null
  products: CatalogProduct[]
  categories: string[]
  brands: CatalogBrand[]
}

export async function fetchHome(signal: AbortSignal) {
  const { data } = await api.get<HomeData>('/home', { signal })
  return data
}
