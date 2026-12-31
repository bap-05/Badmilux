import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { api } from './api'
import { orderTime, orderStates, type ListedOrder, paymentLabel } from './orders'

export const path = '/admin/orders'
export const config = { withCredentials: true, timeout: 20000 }
export type Order = ListedOrder & { name: string; customerId: number | null }
export type OrderDetail = Order & {
  phone: string
  email: string | null
  giftReason?: string | null
  creatorId?: number | null
  address: string
  note: string | null
  subtotal: number
  discount: number
  shipping: number
  history: {
    id: number
    actorId: number | null
    status: string
    changedAt: string
    reason: string | null
  }[]
}
export type Page = {
  items: Order[]
  total: number
  stats: { waiting: number; shipping: number; revenue: number }
}
export function useDelay(text: string) {
  const [term, set] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => set(text), 300)
    return () => clearTimeout(timer)
  }, [text])
  return term.trim()
}
export function useOrders(params: Record<string, string | number>, enabled = true) {
  return useQuery({
    queryKey: ['orders', params],
    enabled,
    retry: false,
    queryFn: async ({ signal }) => (await api.get<Page>(path, { ...config, signal, params })).data,
  })
}
export function message(e: unknown) {
  const detail = isAxiosError(e) ? e.response?.data?.detail : null
  if (typeof detail === 'string') return detail
  if (detail?.message) return detail.message
  if (Array.isArray(detail)) return 'Kiểm tra lại thông tin đã nhập, số điện thoại và địa chỉ.'
  return 'Không thể kết nối máy chủ. Vui lòng thử lại.'
}
export function isStudio(o: Order) {
  return o.items.some((item) => item.designSummary || item.workStatus)
}
export async function exportOrders(items: Order[]) {
  const { default: write } = await import('write-excel-file')
  const titles = [
    'Mã đơn',
    'Khách hàng',
    'Ngày đặt (VN)',
    'Loại đơn',
    'Trạng thái',
    'Thanh toán',
    'Tổng tiền (₫)',
    'Báo chưa nhận',
  ]
  const rows = items.map((o) =>
    [
      o.orderCode,
      o.name,
      orderTime(o.createdAt),
      o.orderType === 'QUA_TANG' ? 'Quà tặng' : isStudio(o) ? 'Racket Studio' : 'Thông thường',
      orderStates[o.status],
      paymentLabel(o),
      o.total,
      o.deliveryReported ? 'Có' : '',
    ].map((value) =>
      typeof value === 'number'
        ? { value, type: Number, format: '#,##0' }
        : { value, type: String },
    ),
  )
  await write(
    [
      titles.map((value) => ({
        value,
        backgroundColor: '#12372A',
        color: '#FFFFFF',
        fontWeight: 'bold' as const,
      })),
      ...rows,
    ],
    {
      sheet: 'Đơn hàng',
      fileName: 'Badmilux-don-hang.xlsx',
      stickyRowsCount: 1,
      columns: [42, 30, 23, 20, 24, 50, 20, 20].map((width) => ({ width })),
    },
  )
}
