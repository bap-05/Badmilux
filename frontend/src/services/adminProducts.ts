import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import type { AdminRow } from '../mocks/admin'
import type { Variant } from '../pages/adminData'
import { api } from './api'

type Choice = { id: number; name: string }
type Options = { categories: Choice[]; brands: Choice[] }
type Photo = { id: number; variant_id: number | null; url: string; cover: boolean }
type Movement = {
  date: string
  delta: number
  operation: string
  before: number
  after: number
  note: string | null
}
type Product = {
  id: number
  slug: string
  name: string
  category_id: number
  brand_id: number
  category: string
  brand: string
  description: string
  tag: string | null
  featured: boolean
  specifications: Record<string, string>
  status: 'active' | 'hidden' | 'draft'
  images: Photo[]
  variants: {
    id: number
    sku: string
    label: string
    color: string | null
    weight: string | null
    size: string | null
    price: number
    original_price: number
    stock: number
    held: number
    active: boolean
    specifications: Record<string, string>
    history: Movement[]
  }[]
}

const path = '/admin/products'
export const productKey = ['admin-products']
const config = { withCredentials: true, timeout: 20000 }

export function productError(error: unknown) {
  const detail = isAxiosError(error) && error.response?.data?.detail
  return typeof detail === 'string'
    ? detail
    : 'Không thể kết nối dữ liệu sản phẩm. Vui lòng thử lại.'
}

function toRow(p: Product): AdminRow {
  const gallery = (id: number | null) =>
    p.images.filter((i) => i.variant_id === id).map((i) => i.url)
  const active = p.variants.filter((v) => v.active)
  const cover = p.images.find((i) => i.cover) ?? p.images[0]
  const variants: Variant[] = p.variants.map((v) => {
    const urls = gallery(v.id)
    const attrs =
      p.category === 'Vợt cầu lông'
        ? [v.color, v.weight, v.specifications.grip ?? v.size]
        : [v.color, v.size ?? v.weight]
    return {
      id: String(v.id),
      name: v.label,
      sku: v.sku,
      active: v.active,
      attrs: attrs.map((a) => a ?? ''),
      weight: v.weight,
      size: v.size,
      specs: v.specifications.note,
      specifications: v.specifications,
      stock: v.stock,
      held: v.held,
      price: v.price,
      originalPrice: v.original_price,
      photo: urls[0] || '',
      gallery: urls,
      history: v.history.map((h) => ({
        date: new Date(h.date + 'Z').toLocaleString('vi-VN'),
        delta: h.delta,
        note: [h.operation, h.before + ' → ' + h.after, h.note].filter(Boolean).join(' · '),
      })),
    }
  })
  return {
    id: String(p.id),
    slug: p.slug,
    name: p.name,
    category: p.category,
    brand: p.brand,
    category_id: String(p.category_id),
    brand_id: String(p.brand_id),
    tag: p.tag ?? '',
    description: p.description,
    featured: p.featured ? '1' : '0',
    specs: JSON.stringify(p.specifications),
    status: { active: 'Đang bán', hidden: 'Tạm ẩn', draft: 'Bản nháp' }[p.status],
    price: String(active.length ? Math.min(...active.map((v) => v.price)) : 0),
    stock: String(p.variants.reduce((total, v) => total + v.stock, 0)),
    options: JSON.stringify(variants),
    imageRecords: JSON.stringify(p.images),
    sharedImages: JSON.stringify(gallery(null)),
    coverUrl: cover?.url ?? '',
    coverVariant: String(cover?.variant_id ?? ''),
  }
}

export function useAdminProducts(enabled = true) {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: productKey,
    enabled,
    retry: false,
    staleTime: 15000,
    queryFn: async ({ signal }) => {
      const [products, options] = await Promise.all([
        api.get<Product[]>(path, { ...config, signal }),
        api.get<Options>(path + '/options', { ...config, signal }),
      ])
      return { rows: products.data.map(toRow), ...options.data }
    },
  })

  async function update(product: Product | null, id = String(product?.id)) {
    await client.cancelQueries({ queryKey: productKey })
    const row = product && toRow(product)
    client.setQueryData<typeof query.data>(productKey, (cache) => {
      if (!cache) return cache
      const rows = cache.rows.filter((r) => r.id !== id)
      if (row) rows.unshift(row)
      return { ...cache, rows }
    })
    void client.invalidateQueries({ queryKey: ['admin-catalog', 'brands'] })
    return id
  }

  async function saveProduct(row: AdminRow) {
    const images: Photo[] = JSON.parse(row.imageRecords || '[]')
    const currentCover = images.find((i) => i.cover) ?? images[0]
    const cover = images.find(
      (i) => i.url === row.coverUrl && String(i.variant_id ?? '') === row.coverVariant,
    )
    const body = {
      slug: row.slug,
      name: row.name,
      description: row.description,
      brand_id: Number(row.brand_id),
      category_id: Number(row.category_id),
      specifications: JSON.parse(row.specs),
      featured: row.featured === '1',
      tag: row.tag || null,
      cover_id: cover && cover !== currentCover ? cover.id : null,
      status: row.status === 'Đang bán' ? 'active' : row.status === 'Bản nháp' ? 'draft' : 'hidden',
    }
    const result = row.id
      ? await api.put<Product>(path + '/' + row.id, body, config)
      : await api.post<Product>(path, body, config)
    return update(result.data)
  }

  async function removeProduct(id: string) {
    await api.delete(path + '/' + id, config)
    await update(null, id)
  }

  async function saveVariant(row: AdminRow, variant: Variant) {
    const url = path + '/' + row.id + '/variants'
    const racket = row.category === 'Vợt cầu lông'
    const specs = { ...variant.specifications }
    if (variant.specs) specs.note = variant.specs
    else delete specs.note
    if (racket) specs.grip = variant.attrs[2]
    const body = {
      sku: variant.sku,
      label: variant.name,
      price: variant.price,
      original_price: variant.originalPrice,
      active: variant.active,
      color: variant.attrs[0] || null,
      weight: racket ? variant.attrs[1] : variant.weight,
      size: racket ? variant.size : variant.attrs[1],
      specifications: specs,
      images: variant.gallery ?? [],
    }
    const result = variant.id
      ? await api.put<Product>(url + '/' + variant.id, body, config)
      : await api.post<Product>(url, body, config)
    await update(result.data)
  }

  async function adjustStock(
    row: AdminRow,
    variant: Variant,
    operation: string,
    quantity: number,
    note: string,
  ) {
    const url = path + '/' + row.id + '/variants/' + variant.id + '/stock'
    const result = await api.post<Product>(
      url,
      { operation, quantity, expected_stock: variant.stock, note },
      config,
    )
    await update(result.data)
  }

  return {
    rows: query.data?.rows ?? [],
    brands: query.data?.brands ?? [],
    categories: query.data?.categories ?? [],
    loading: query.isLoading,
    error: query.error,
    reload: query.refetch,
    saveProduct,
    removeProduct,
    saveVariant,
    adjustStock,
  }
}
