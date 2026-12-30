import { hiddenCategories } from './categoryTree'
import type { CatalogBrand } from '../services/catalog'
import { brands } from '../mocks/catalog'
export type Brand = Omit<CatalogBrand, 'id'> & { id: string; original: string }
export const brandKey = 'badmilux-brand-settings-v1'
export function settings(): Brand[] {
  if (import.meta.env.VITE_API_BASE_URL) return []
  try {
    return JSON.parse(localStorage.getItem(brandKey) || '[]')
  } catch {
    return []
  }
}
export const demoBrands = brands.map((name, i) => ({
  id: i + 1,
  name,
  active: true,
  description: 'Dụng cụ cầu lông',
  logoUrl: '/admin/' + name + (name === 'Kawasaki' ? '.png' : '.svg'),
}))
export function mergeBrands(base: CatalogBrand[]) {
  const edits = settings()
  return [
    ...base.map(
      (b) =>
        edits.find((x) => x.original === b.name) ?? { ...b, id: String(b.id), original: b.name },
    ),
    ...edits.filter((x) => !base.some((b) => b.name === x.original)),
  ]
}
export function visibleProducts<T extends { brand: string }>(items: T[]) {
  const edits = settings()
  const hidden = hiddenCategories()
  return items.flatMap((p) => {
    if ('category' in p && hidden.has(String(p.category))) return []
    const b = edits.find((x) => x.original === p.brand || x.name === p.brand)
    return !b ? [p] : b.active ? [{ ...p, brand: b.name }] : []
  })
}
