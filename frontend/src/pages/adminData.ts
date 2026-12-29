import { notify } from '../components/feedback'
import { useSyncExternalStore } from 'react'
import { adminResources, type AdminRow as Row } from '../mocks/admin'
import { categories } from '../mocks/catalog'
import metadata from '../mocks/adminCatalog.json'
import { catalogMediaUrl } from '../utils/catalogMedia'

const media: Record<string, { images?: string[]; source: string }> = metadata
function originalImages(r: Row) {
  const urls =
    r.photos === undefined ? (media[r.id]?.images ?? []) : r.photos.split('\n').filter(Boolean)
  return urls.map(catalogMediaUrl)
}
export const catalogKey = 'badmilux-admin-san-pham'
const seeds = adminResources['san-pham'].rows
const extra: Row[] = Object.entries(metadata).flatMap(([id, v]) =>
  'categoryIndex' in v
    ? [
        {
          id,
          name: v.name,
          category: categories[v.categoryIndex],
          brand: v.brand,
          price: v.price,
          stock: v.stock,
          status: v.status,
        },
      ]
    : [],
)
export const initialCatalog: Row[] = [...seeds, ...extra]
export const attributes: Record<string, string[]> = {
  [categories[0]]: ['Màu sắc', 'Trọng lượng', 'Chu vi cán'],
  [categories[1]]: ['Màu sắc', 'Size giày'],
  [categories[2]]: ['Màu sắc', 'Size áo'],
  [categories[3]]: ['Màu sắc', 'Đường kính'],
  [categories[4]]: ['Màu sắc', 'Kích thước'],
  [categories[5]]: ['Màu sắc', 'Quy cách'],
}
export type Variant = {
  id: string
  sku: string
  attrs: string[]
  stock: number
  held: number
  price: number
  name?: string
  active?: boolean
  originalPrice?: number
  specs?: string
  specifications?: Record<string, string>
  weight?: string | null
  size?: string | null
  gallery?: string[]
  photo: string
  history: { date: string; delta: number; note: string }[]
}
export function variants(r: Row): Variant[] {
  if (r.options) {
    const stored: Variant[] = JSON.parse(r.options)
    return stored.map((variant) => ({
      ...variant,
      photo: catalogMediaUrl(variant.photo),
      gallery: variant.gallery?.map(catalogMediaUrl),
    }))
  }
  const i = categories.findIndex((c) => c === r.category)
  const options = [['4U', 'G5'], ['40'], ['M'], ['0.65 mm'], ['6 vợt'], ['Tiêu chuẩn']][i] || [
    'Tiêu chuẩn',
  ]
  return [0, 1].map((j) => {
    const stock = j ? Math.floor(+r.stock / 2) : Math.ceil(+r.stock / 2)
    return {
      id: r.id + '-' + j,
      sku: (r.sku || r.id).toUpperCase() + '-0' + (j + 1),
      attrs: [j ? 'Trắng' : 'Đen', ...options],
      stock,
      held: Math.min(stock, j),
      price: +r.price,
      gallery: originalImages(r).slice(0, 4),
      photo: originalImages(r)[0] || '',
      history: [{ date: 'Khởi tạo', delta: stock, note: 'Nhập đầu kỳ' }],
    }
  })
}
export function persist(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    notify('Không đủ bộ nhớ trình duyệt. Hãy giảm số lượng ảnh.')
    return false
  }
  window.dispatchEvent(new Event('admin-data'))
  return true
}
function subscribe(cb: () => void) {
  window.addEventListener('storage', cb)
  window.addEventListener('admin-data', cb)
  return () => {
    window.removeEventListener('storage', cb)
    window.removeEventListener('admin-data', cb)
  }
}
export function useAdminData<T>(key: string, initial: T) {
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(key))
  const value: T = raw ? JSON.parse(raw) : initial
  return [value, (next: T) => persist(key, next)] as const
}
export function useCatalog() {
  const [rows, save] = useAdminData(catalogKey, initialCatalog)
  const old = rows.some((r) => !r.version) && !rows.some((r) => r.id.startsWith('bw-'))
  const list = old ? [...rows, ...extra] : rows
  return [list, (next: Row[]) => save(next.map((r) => ({ ...r, version: '2' })))] as const
}
export async function imageFile(f: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 5242880) throw Error()
  const img = await createImageBitmap(f),
    scale = Math.min(1, 800 / Math.max(img.width, img.height)),
    c = document.createElement('canvas')
  c.width = img.width * scale
  c.height = img.height * scale
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  img.close()
  return c.toDataURL('image/webp', 0.76)
}

export function galleryOf(v: Pick<Variant, 'gallery' | 'photo'>) {
  return v.gallery ?? (v.photo ? [v.photo] : [])
}

export function imageGroups(r: Row) {
  const options = variants(r)
  if (!r.sharedImages) return options
  const gallery: string[] = JSON.parse(r.sharedImages)
  return [{ id: '', sku: 'Ảnh chung', attrs: [r.name], gallery, photo: gallery[0] }, ...options]
}

export function productCover(r: Row) {
  const options = imageGroups(r)
  const selected = options.find((v) => v.id === r.coverVariant && galleryOf(v).includes(r.coverUrl))
  if (selected) return { coverVariant: selected.id, coverUrl: r.coverUrl }
  const first = options.find((v) => galleryOf(v).length)
  return { coverVariant: first?.id ?? '', coverUrl: first ? galleryOf(first)[0] : '' }
}

export function images(r: Row) {
  const cover = productCover(r).coverUrl
  return cover ? [cover] : []
}
