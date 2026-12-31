import { isAxiosError } from 'axios'
import { useEffect, useState } from 'react'
import { api } from './api'

export const reasons: Record<string, string> = {
  HANG_LOI: 'Hàng lỗi',
  GIAO_SAI: 'Giao sai sản phẩm',
  KHONG_HAI_LONG: 'Không hài lòng',
}
export const stages: Record<string, string> = {
  CHO_DUYET: 'Chờ duyệt',
  DA_RUT: 'Đã rút',
  TU_CHOI: 'Từ chối',
  DUYET_TOAN_BO: 'Duyệt toàn bộ · Chờ nhận hàng',
  DUYET_MOT_PHAN: 'Duyệt một phần · Chờ nhận hàng',
  DA_KIEM_NHAN: 'Đã kiểm nhận',
}
export const refunds: Record<string, string> = {
  DANG_CHO: 'Chờ hoàn tiền',
  THANH_CONG: 'Đã hoàn tiền',
  THAT_BAI: 'Hoàn tiền thất bại',
}
export type Product = {
  orderItemId: number
  sku: string
  name: string
  design: string | null
  quantity: number
  giftQuantity?: number
  returnableQuantity?: number
}
export type Summary = { id: number; status: string; createdAt: string }
export type Eligibility = {
  orderCode: string
  version: number
  expiresAt: string | null
  blocked: string | null
  items: Product[]
  requests: Summary[]
}
export type ReturnLine = Product & {
  requested: number
  reason: string
  note: string
  approved: number | null
  decisionReason: string | null
  received: number | null
  accepted: number | null
  restock: number | null
  inspectionReason: string | null
  amount: number | null
}
export type Case = Summary & {
  orderId: number
  orderCode: string
  orderStatus: string
  version: number
  images: number[]
  items: ReturnLine[]
  amount: number | null
  refundStatus: string | null
  history: { status: string; at: string; actorId: number | null }[]
}
export type List = { items: (Summary & { orderCode: string })[]; total: number }
export const evidenceUrl = (id: number, photo: number) =>
  api.getUri({ url: '/returns/' + id + '/evidence/' + photo })

export function message(e: unknown) {
  const detail = isAxiosError(e) && e.response?.data?.detail
  return typeof detail === 'string' ? detail : 'Không thể kết nối. Vui lòng thử lại.'
}
export function useReturnData<T>(url: string) {
  const [retry, refresh] = useState(0)
  const [result, set] = useState<{ url: string; retry: number; data?: T; error?: string }>()
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    api
      .get<T>(url, { withCredentials: true, signal })
      .then(({ data }) => {
        if (!signal.aborted) set({ url, retry, data })
      })
      .catch((e) => {
        if (!signal.aborted) set({ url, retry, error: message(e) })
      })
    return () => controller.abort()
  }, [url, retry])
  const current = result?.url === url && result.retry === retry ? result : undefined
  return { data: current?.data, error: current?.error, reload: () => refresh((n) => n + 1) }
}

export async function send(url: string, body: object) {
  return (await api.post<{ id: number }>(url, body, { withCredentials: true, timeout: 60000 })).data
}

export function readImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}
