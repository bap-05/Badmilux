import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { api } from './api'
import type { AdminRow } from '../mocks/admin'

type Rule = { slug: string; variant: string; rate: number | null; limit: number | null }
type Campaign = { id: number; name: string; code: string; value: number; start: string; end: string;
  kind: string; scope: string; enabled: boolean; rules: Rule[] }

const path = '/admin/promotions'
const config = { withCredentials: true, timeout: 20000 }
function localDate(iso: string) {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19)
}
function toRow(c: Campaign): AdminRow {
  const overrides: Record<string, number> = {}, limits: Record<string, number> = {}
  for (const r of c.rules) {
    const key = JSON.stringify([r.slug, r.variant])
    if (r.rate != null) overrides[key] = r.rate
    if (r.limit != null) limits[key] = r.limit
  }
  return { id: String(c.id), code: c.code, name: c.name, kind: c.kind, value: String(c.value),
    start: localDate(c.start), end: localDate(c.end), status: c.enabled ? 'Đang áp dụng' : 'Tạm dừng',
    scope: c.scope, selected: JSON.stringify([...new Set(c.rules.map(r => r.slug))]),
    overrides: JSON.stringify(overrides), limits: JSON.stringify(limits) }
}
export function useAdminPromotions(enabled: boolean, user: string | null) {
  return useQuery({ queryKey: ['admin-promotions', user], enabled,
    queryFn: async ({ signal }) => (await api.get<Campaign[]>(path, { ...config, signal })).data.map(toRow) })
}
export function savePromotion(row: AdminRow, editing: boolean) {
  const selected: string[] = JSON.parse(row.selected)
  const rates = JSON.parse(row.overrides), limits = JSON.parse(row.limits)
  const keys = new Set([...selected.map(slug => JSON.stringify([slug, ''])), ...Object.keys(rates), ...Object.keys(limits)])
  const rules: Rule[] = Array.from(keys, key => {
    const [slug, variant] = JSON.parse(key)
    return { slug, variant, rate: rates[key] ?? null, limit: limits[key] ?? null }
  })
  const body = { kind: row.kind || 'PHAN_TRAM', name: row.name, code: row.code, scope: row.scope, rules,
    enabled: row.status === 'Đang áp dụng', start: new Date(row.start).toISOString(),
    end: new Date(row.end).toISOString(), value: row.value ? Number(row.value) : null }
  return editing ? api.put(path + '/' + row.id, body, config) : api.post(path, body, config)
}
export const deletePromotion = (id: string) => api.delete(path + '/' + id, config)
export function promotionError(err: unknown) {
  const detail = isAxiosError(err) && err.response?.data?.detail
  return typeof detail === 'string' ? detail : 'Không thể lưu thay đổi. Kiểm tra dữ liệu và thử lại.'
}
