import { useSyncExternalStore } from 'react'
import type { AdminRow } from '../mocks/admin'
export function productOptions(category: string) {
  if (category === 'Vợt cầu lông') return ['4U / G5', '3U / G5']
  if (category === 'Giày cầu lông') return ['38', '39', '40', '41', '42']
  if (category === 'Trang phục') return ['S', 'M', 'L', 'XL']
  return ['Tiêu chuẩn']
}
export function campaignState(row: AdminRow, now = Date.now()) {
  if (!row.start || row.status === 'Tạm dừng' || row.status === 'Kết thúc') return row.status
  if (now < Date.parse(row.start)) return 'Sắp diễn ra'
  if (now >= Date.parse(row.end)) return 'Kết thúc'
  return 'Đang áp dụng'
}
let cachedRaw: string | null | undefined
let campaigns: AdminRow[] = []
export function activePromotion() {
  const raw = localStorage.getItem('badmilux-admin-khuyen-mai')
  if (raw !== cachedRaw) {
    cachedRaw = raw
    try {
      campaigns = JSON.parse(raw || '[]')
    } catch {
      campaigns = []
    }
  }
  return campaigns.find((row) => row.start && campaignState(row) === 'Đang áp dụng')
}
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval>
function refresh() {
  listeners.forEach((listener) => listener())
}
function subscribe(listener: () => void) {
  if (!listeners.size) {
    timer = setInterval(refresh, 1000)
    window.addEventListener('storage', refresh)
    window.addEventListener('admin-data', refresh)
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      clearInterval(timer)
      window.removeEventListener('storage', refresh)
      window.removeEventListener('admin-data', refresh)
    }
  }
}
export function usePromotion() {
  return useSyncExternalStore(subscribe, activePromotion)
}
export function offer(
  product: { id: string; price: number; category: string },
  variant?: string,
  campaign = activePromotion(),
) {
  const options = productOptions(product.category)
  const choice = variant && options.includes(variant) ? variant : options[0]
  const rules = JSON.parse(campaign?.overrides || '{}')
  const rate = Number(
    rules[JSON.stringify([product.id, choice])] ??
      rules[JSON.stringify([product.id, ''])] ??
      campaign?.value ??
      0,
  )
  const saving = Math.round((product.price * rate) / 100)
  return { rate, saving, price: product.price - saving }
}
