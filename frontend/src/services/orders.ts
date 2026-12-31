import { useCallback, useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { useShop } from '../stores/shop'
import { api } from './api'
import type { CartSnapshot } from './cart'

export const orderStates: Record<string, string> = {
  CHO_THANH_TOAN: 'Chờ thanh toán',
  CHO_XAC_NHAN: 'Chờ xác nhận',
  DA_THANH_TOAN: 'Đã thanh toán',
  DA_XAC_NHAN: 'Đã xác nhận',
  DANG_DONG_GOI: 'Đang đóng gói',
  DANG_GIAO: 'Đang giao',
  DA_GIAO: 'Đã giao',
  HOAN_THANH: 'Hoàn thành',
  GIAO_THAT_BAI: 'Giao thất bại',
  DA_HUY: 'Đã hủy',
  HET_HAN: 'Hết hạn',
  HOAN_HANG: 'Hoàn hàng',
}
const paymentStates: Record<string, string> = {
  DANG_CHO: 'Chờ thanh toán',
  THANH_CONG: 'Đã thanh toán',
  THAT_BAI: 'Thanh toán thất bại',
  HET_HAN: 'Hết hạn thanh toán',
  DA_HOAN_TIEN: 'Đã hoàn tiền',
}
type Item = {
  id: number
  name: string
  sku: string
  image: string | null
  label: string | null
  designSummary: string | null
  workStatus: string | null
  quantity: number
  unitPrice: number
  discount: number
  giftQuantity?: number
  reportedReceived?: number | null
  verifiedReceived?: number | null
  lineTotal: number
}
export type ListedOrder = {
  version: number
  allowedActions: string[]
  deliveryReported?: boolean
  deliveryConclusion?: string | null
  id: number
  orderCode: string
  createdAt: string
  status: string
  total: number
  items: Item[]
  orderType?: string
  refundStatus?: string | null
  paymentMethod: string | null
  paymentStatus: string | null
}
type Page = { items: ListedOrder[]; total: number; page: number; pageSize: number }
type Detail = ListedOrder & {
  name: string
  phone: string
  email: string
  address: string
  note: string | null
  subtotal: number
  discount: number
  shipping: number
  history: { id: number; status: string; changedAt: string }[]
}

export function paymentLabel(order: ListedOrder) {
  if (order.orderType === 'QUA_TANG' && order.total === 0) return 'Miễn thanh toán'
  const method =
    order.paymentMethod === 'COD'
      ? 'Thanh toán khi nhận hàng'
      : order.paymentMethod === 'STRIPE'
        ? 'Thẻ ngân hàng · Stripe'
        : order.paymentMethod
  const refundLabels: Record<string, string> = {
    REFUND_REVIEW: 'Chờ quản trị duyệt hoàn tiền',
    REFUND_DENIED: 'Đã từ chối hoàn tiền',
    REFUND_PENDING: 'Đã duyệt · Đang chờ Stripe xác nhận',
    REFUND_FAILED: 'Hoàn tiền thất bại',
  }
  if (order.refundStatus) return [method, refundLabels[order.refundStatus]].join(' · ')
  const status = order.paymentStatus && (paymentStates[order.paymentStatus] ?? order.paymentStatus)
  return [method, status].filter(Boolean).join(' · ') || 'Chưa có thông tin thanh toán'
}

export function orderTime(value: string) {
  return new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

async function read<T>(url: string, signal: AbortSignal) {
  return (await api.get<T>(url, { withCredentials: true, signal })).data
}

// Older Studio links use the public order code. Only resolve within the signed-in account.
async function detail(id: string, signal: AbortSignal) {
  if (!/^\d+$/.test(id)) {
    const page = await read<Page>('/orders?q=' + encodeURIComponent(id), signal)
    const order = page.items.find((o) => o.orderCode === id)
    if (!order) return null
    id = String(order.id)
  }
  return read<Detail>('/orders/' + id, signal)
}

function useRead<T>(key: string, load: (key: string, signal: AbortSignal) => Promise<T>) {
  const owner = useShop((s) => s.userId)
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<{ owner: string; key: string; data?: T; error?: string }>()
  useEffect(() => {
    if (!owner) return
    const c = new AbortController()
    load(key, c.signal)
      .then((data) => {
        if (!c.signal.aborted) setResult({ owner, key, data })
      })
      .catch((e) => {
        if (c.signal.aborted) return
        const status = isAxiosError(e) ? e.response?.status : undefined
        setResult({
          owner,
          key,
          error:
            status === 404
              ? 'Không tìm thấy đơn hàng.'
              : status === 401
                ? 'Vui lòng đăng nhập lại.'
                : 'Không tải được đơn hàng. Vui lòng thử lại.',
        })
      })
    return () => c.abort()
  }, [owner, key, retry, load])
  const reload = useCallback(() => setRetry((n) => n + 1), [])
  const current = result?.owner === owner && result?.key === key ? result : undefined
  return {
    data: current?.data,
    error: current?.error,
    reload,
  }
}
export function useOrders(params: URLSearchParams) {
  return useRead('/orders?' + params.toString(), read<Page>)
}
export function useOrder(id: string) {
  return useRead(id, detail)
}

const config = { withCredentials: true, timeout: 20000 }

export function cancelOrder(order: ListedOrder, reason: string) {
  return api.post('/orders/' + order.id + '/cancel', { version: order.version, reason }, config)
}

export function reportMissing(
  order: ListedOrder,
  description: string,
  received?: Record<number, number>,
) {
  const items =
    received && order.items.map((i) => ({ orderItemId: i.id, received: received[i.id] }))
  return api.post(
    '/orders/' + order.id + '/report-missing',
    { version: order.version, description, items },
    config,
  )
}

export function confirmReceipt(order: ListedOrder) {
  const items = order.items.some((i) => i.verifiedReceived != null)
    ? order.items.map((i) => ({ orderItemId: i.id, received: i.verifiedReceived }))
    : undefined
  return api.post(
    '/orders/' + order.id + '/confirm-receipt',
    { version: order.version, items },
    config,
  )
}

export type ReorderResult = {
  cart: CartSnapshot
  added: number[]
  issues: {
    orderItemId: number
    sku: string
    name: string
    message: string
    available: number | null
  }[]
  replayed: boolean
}

export async function reorder(id: number, requestKey: string) {
  return (await api.post<ReorderResult>('/orders/' + id + '/reorder', { requestKey }, config)).data
}
