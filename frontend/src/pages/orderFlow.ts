import { useEffect, useState } from 'react'
import { api } from '../services/api'
import { cartApiEnabled } from '../services/cart'
import { adminResources, type AdminRow as Row } from '../mocks/admin'
import { catalogKey, initialCatalog, useAdminData, variants } from './adminData'
import { priceCart, useShop } from '../stores/shop'
import type { CartLine, DemoOrder } from '../types/shop'

export const orderKey = 'badmilux-admin-don-hang'
export const stages = [
  'Chờ xác nhận',
  'Đã xác nhận',
  'Đang chuẩn bị',
  'Đang giao',
  'Đã giao',
  'Hoàn thành',
]
export const states = [...stages, 'Giao thất bại', 'Hoàn hàng', 'Hoàn tiền', 'Đã hủy']
export const labelStatus = (s: string) => (s === 'Đã giao' ? 'Đã giao · Chờ khách xác nhận' : s)
export const editable = (s: string) => stages.slice(0, 3).includes(s)
export const transitions: Record<string, string[]> = {
  'Chờ xác nhận': ['Đã xác nhận', 'Đã hủy'],
  'Đã xác nhận': ['Đang chuẩn bị', 'Đã hủy'],
  'Đang chuẩn bị': ['Đang giao', 'Đã hủy'],
  'Đang giao': ['Đã giao', 'Giao thất bại'],
  'Giao thất bại': ['Đang giao', 'Hoàn hàng'],
  'Đã giao': ['Hoàn hàng'],
  'Hoàn thành': ['Hoàn hàng'],
  'Hoàn hàng': [],
  'Đã hủy': [],
}
export type OrderLine = CartLine & { sku?: string; name?: string }
export function lines(r: Row): OrderLine[] {
  if (r.items) return JSON.parse(r.items)
  return r.productId
    ? [
        {
          productId: r.productId,
          key: r.productId,
          quantity: 1,
          variant: '',
          extraPrice: 0,
          lineTotal: +r.total,
        },
      ]
    : []
}
export function loadOrders(): Row[] {
  return JSON.parse(localStorage.getItem(orderKey) || 'null') ?? adminResources['don-hang'].rows
}
export function writeOrder(next: Row, previous?: Row, receipt = false) {
  const rows = loadOrders(),
    current = rows.find((o) => o.id === next.id)
  if (JSON.stringify(current) !== JSON.stringify(previous))
    throw Error('Đơn đã thay đổi. Hãy mở lại đơn.')
  if (
    previous &&
    next.paymentStatus === 'Đã hoàn tiền' &&
    previous.paymentStatus !== 'Đã hoàn tiền'
  ) {
    const { paymentStatus, refundAmount, refundDate, refundReason, ...rest } = next
    const original = { ...previous }
    delete original.paymentStatus
    if (
      !['Đã hủy', 'Hoàn hàng'].includes(previous.status) ||
      paymentStatus !== 'Đã hoàn tiền' ||
      refundAmount !== previous.total ||
      !refundDate ||
      !refundReason ||
      JSON.stringify(rest) !== JSON.stringify(original)
    )
      throw Error('Thông tin hoàn tiền không hợp lệ.')
    localStorage.setItem(orderKey, JSON.stringify(rows.map((r) => (r.id === next.id ? next : r))))
    window.dispatchEvent(new Event('admin-data'))
    return
  }
  if (previous) {
    if (previous.status === next.status) {
      if (!editable(previous.status)) throw Error('Đơn đã giao cho vận chuyển.')
    } else if (
      receipt
        ? !(previous.status === 'Đã giao' && next.status === 'Hoàn thành')
        : !transitions[previous.status]?.includes(next.status)
    )
      throw Error('Trạng thái không hợp lệ.')
  }
  const old = localStorage.getItem(catalogKey)
  const catalog: Row[] = JSON.parse(old || 'null') ?? initialCatalog
  const adjustments = new Map<string, number>()
  function adjust(row: Row, sign: number) {
    for (const line of lines(row)) {
      const product = catalog.find((p) => p.id === line.productId)
      const sku = product && variants(product).find((v) => v.sku === line.sku)
      if (sku?.active === false && sign < 0) throw Error('Biến thể đã tạm ẩn: ' + sku.sku)
      if (!sku)
        throw Error('Vui lòng chỉnh sửa đơn và chọn SKU cho ' + (product?.name || line.productId))
      const key = JSON.stringify([line.productId, line.sku])
      adjustments.set(key, (adjustments.get(key) || 0) + sign * line.quantity)
    }
  }
  const reserved = previous?.deducted === 'yes'
  const returning = ['Đã hủy', 'Hoàn hàng'].includes(next.status)
  const editing = previous?.status === next.status
  if (previous && reserved && (returning || editing)) adjust(previous, 1)
  if ((!reserved && next.status === 'Đã xác nhận') || (reserved && editing)) {
    adjust(next, -1)
    next.deducted = 'yes'
  }
  if (returning) next.deducted = 'no'
  if (returning) next.promoUsage = '{}'
  const before: Record<string, number> = JSON.parse(previous?.promoUsage || '{}')
  const after: Record<string, number> = JSON.parse(next.promoUsage || '{}')
  const promoUsage = { ...useShop.getState().promoUsage }
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    promoUsage[key] = Math.max(0, (promoUsage[key] || 0) - (before[key] || 0) + (after[key] || 0))
  }
  const updated = catalog.map((p) => {
    if (!adjustments.size) return p
    const options = variants(p)
    let changed = false
    for (const v of options) {
      const delta = adjustments.get(JSON.stringify([p.id, v.sku])) || 0
      if (!delta) continue
      if (v.stock + delta < 0) throw Error('Không đủ tồn kho cho ' + v.sku)
      v.stock += delta
      changed = true
      v.history.unshift({ delta, date: new Date().toLocaleString('vi-VN'), note: 'Đơn ' + next.id })
    }
    if (!changed) return p
    const stock = options.reduce((n, v) => n + v.stock, 0)
    return {
      ...p,
      stock: String(stock),
      options: JSON.stringify(options),
      status:
        !stock && p.status === 'Đang bán'
          ? 'Hết hàng'
          : stock && p.status === 'Hết hàng'
            ? 'Tạm ẩn'
            : p.status,
    }
  })
  const result = previous ? rows.map((r) => (r.id === next.id ? next : r)) : [next, ...rows]
  if (adjustments.size) localStorage.setItem(catalogKey, JSON.stringify(updated))
  try {
    localStorage.setItem(orderKey, JSON.stringify(result))
  } catch (error) {
    if (adjustments.size) {
      if (old === null) localStorage.removeItem(catalogKey)
      else localStorage.setItem(catalogKey, old)
    }
    throw error
  }
  if (previous?.promoUsage !== next.promoUsage) useShop.setState({ promoUsage })
  window.dispatchEvent(new Event('admin-data'))
}
export function registerCheckout(order: DemoOrder) {
  const { profile, userId } = useShop.getState()
  const catalog: Row[] = JSON.parse(localStorage.getItem(catalogKey) || 'null') ?? initialCatalog
  const items = order.items.map((line) => {
    const p = catalog.find((p) => p.id === line.productId)
    const matches = p
      ? variants(p).filter(
          (v) =>
            v.attrs.join(' / ') === line.variant || v.attrs.slice(1).join(' / ') === line.variant,
        )
      : []
    return { ...line, name: p?.name, sku: matches.length === 1 ? matches[0].sku : undefined }
  })
  writeOrder({
    id: order.id,
    customer: userId || '',
    email: profile.email,
    name: order.name,
    phone: order.phone || '',
    address: order.address,
    note: order.note || '',
    status: order.status,
    date: order.date.slice(0, 10),
    total: String(order.total),
    payment: order.payment,
    paymentStatus: order.paymentStatus || '',
    items: JSON.stringify(items),
    promoUsage: JSON.stringify(priceCart(order.items).usage),
    productId: items[0].productId,
  })
}
export function useCustomerOrders(token?: string) {
  const { orders, userId } = useShop()
  const [remote, setRemote] = useState<{ owner: string; items: DemoOrder[]; error?: boolean }>()
  const [version, reload] = useState(0)
  const owner = cartApiEnabled && !token && userId ? String(userId) : ''
  useEffect(() => {
    if (!owner) return
    const c = new AbortController()
    api
      .get<DemoOrder[]>('/studio/orders', { withCredentials: true, signal: c.signal })
      .then(({ data }) => setRemote({ owner, items: data }))
      .catch(() => {
        if (!c.signal.aborted) setRemote({ owner, items: [], error: true })
      })
    return () => c.abort()
  }, [owner, version])
  const live = owner && remote?.owner === owner ? remote : undefined
  const [rows] = useAdminData<Row[]>(orderKey, adminResources['don-hang'].rows)
  const shared = rows.filter((r) => (token ? r.token === token : userId && r.customer === userId))
  const list: DemoOrder[] = shared.map((r) => ({
    id: r.id,
    date: r.date,
    name: r.name,
    items: lines(r),
    address: r.address,
    phone: r.phone,
    status: r.status,
    total: +r.total,
    payment: r.payment || 'COD',
    note: r.note,
    paymentStatus: r.paymentStatus,
  }))
  return {
    loading: !!owner && !live,
    failed: live?.error,
    refresh: () => reload((i) => i + 1),
    orders: token
      ? list
      : [
          ...(live?.items ?? []),
          ...list,
          ...orders.filter((o) => !shared.some((r) => r.id === o.id)),
        ],
    shared,
  }
}
