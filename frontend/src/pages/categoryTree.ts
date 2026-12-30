import type { AdminRow } from '../mocks/admin'
export const categoryKey = 'badmilux-admin-danh-muc'
export function ancestors(row: AdminRow, rows: AdminRow[]) {
  const path = new Set<string>()
  let parent = row.parent
  while (parent && !path.has(parent)) {
    path.add(parent)
    parent = rows.find((r) => r.id === parent)?.parent || ''
  }
  return path
}
export function hiddenCategories() {
  if (import.meta.env.VITE_API_BASE_URL) return new Set<string>()
  const rows: AdminRow[] = JSON.parse(localStorage.getItem(categoryKey) || '[]')
  const hidden = rows.filter((r) => r.status === 'Ẩn')
  return new Set(
    rows
      .filter((r) => hidden.some((h) => h.id === r.id || ancestors(r, rows).has(h.id)))
      .flatMap((r) => [r.name, r.original || r.name]),
  )
}
