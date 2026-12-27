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
let lastShop: string | null = null
let usage: Record<string, number> = {}
let cachedRaw: string | null | undefined
let campaigns: AdminRow[] = []
export function activePromotion() {
  const raw = localStorage.getItem('badmilux-admin-khuyen-mai')
  const shop = localStorage.getItem('badmilux-demo-v1')
  if (shop !== lastShop) {
    lastShop = shop
    try {
      usage = JSON.parse(shop || '{}').state?.promoUsage ?? {}
    } catch {
      usage = {}
    }
    cachedRaw = undefined
  }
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
  allocated: Record<string, number> = {},
) {
  const unrestricted = {
    remaining: Infinity,
    keys: [] as string[],
    rate: 0,
    price: product.price,
    saving: 0,
  }
  if (!campaign) return unrestricted
  if (campaign?.scope === 'list' && !JSON.parse(campaign.selected || '[]').includes(product.id))
    return unrestricted
  const options = productOptions(product.category)
  const choice =
    variant && variant !== 'Tiêu chuẩn' && !variant.includes(' · ') ? variant : options[0]
  const rules = JSON.parse(campaign?.overrides || '{}')
  if (rules[JSON.stringify([product.id, ''])] === 0) return unrestricted
  const rate = Number(
    rules[JSON.stringify([product.id, choice])] ??
      rules[JSON.stringify([product.id, ''])] ??
      campaign?.value ??
      0,
  )
  if (!rate) return unrestricted
  const limits = JSON.parse(campaign.limits || '{}')
  const keys = [JSON.stringify([product.id, '']), JSON.stringify([product.id, choice])]
  const remaining = Math.max(
    0,
    Math.min(
      ...keys.map(
        (key) =>
          (limits[key] ?? Infinity) -
          (usage[campaign.id + key] ?? 0) -
          (allocated[campaign.id + key] ?? 0),
      ),
    ),
  )
  if (!remaining) return { ...unrestricted, remaining }
  const saving = Math.round((product.price * rate) / 100)
  return {
    remaining,
    keys: keys.map((key) => campaign.id + key),
    rate,
    saving,
    price: product.price - saving,
  }
}
