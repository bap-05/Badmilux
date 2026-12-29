import { adminResources, type AdminRow } from './admin'
type Team = {
  people: AdminRow[]
  owner: string
  managers: string[]
  temp?: { id: string; start: number; end: number }
  next?: string
  exit?: { id: string; end: number }
  logs: string[]
}
const key = 'badmilux-admin-team-v1'
export function readAdminTeam(): Team {
  const raw = localStorage.getItem(key)
  if (raw) return JSON.parse(raw)
  const people: AdminRow[] =
    JSON.parse(localStorage.getItem('badmilux-admin-nguoi-dung') || 'null') ??
    adminResources['nguoi-dung'].rows.map((p) => ({ ...p }))
  let owner = people.find((p) => p.role === 'Quản trị viên' && p.status === 'Hoạt động')
  if (!owner) {
    owner = {
      id: 'admin-demo',
      name: 'Quản trị viên',
      email: 'admin@badmilux.demo',
      status: 'Hoạt động',
    }
    people.push(owner)
  }
  return { people, owner: owner.id, managers: [], logs: [] }
}
