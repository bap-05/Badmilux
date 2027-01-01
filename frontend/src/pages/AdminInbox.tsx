import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { api } from '../services/api'
import { useShop } from '../stores/shop'
﻿import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import './AlertSearch.css'
import { Bell, Search } from 'lucide-react'
import { useAdminData } from './adminData'
import { adminResources, type AdminRow } from '../mocks/admin'
import { money } from '../utils/format'
import { useTeam } from './AdminTeam'

type Mail = {
  id: string
  subject: string
  to: string
  body: string
  date: string
  order?: string
  error?: string
}
const initial: Mail[] = [
  {
    id: 'otp',
    subject: 'Xác thực tài khoản',
    to: 'minhanh@example.com',
    body: 'Mã xác thực của bạn là ••••••. Mã có hiệu lực trong 5 phút. Không cung cấp mã cho người khác.',
    date: '17/12/2026 09:00',
  },
  {
    id: 'reset',
    subject: 'Đặt lại mật khẩu',
    to: 'nam@example.com',
    body: 'Bạn vừa yêu cầu đặt lại mật khẩu. Liên kết xác nhận đã được ẩn để bảo vệ tài khoản.',
    date: '17/12/2026 08:45',
    error: 'Máy chủ nhận không phản hồi.',
  },
]
function confirmation(r: AdminRow): Mail {
  return {
    id: r.id + '-' + r.status,
    subject: (r.status === 'Chờ xác nhận' ? 'Xác nhận đơn hàng' : r.status) + ' · ' + r.id,
    order: r.id,
    to: r.email || 'khach-' + r.id + '@example.com',
    date: r.date,
    body:
      'Xin chào ' +
      r.name +
      ',\n\nCảm ơn bạn đã mua sắm tại Badmilux.\nMã đơn: ' +
      r.id +
      '\nTrạng thái: ' +
      r.status +
      '\nTổng tiền: ' +
      money(+r.total) +
      (r.address ? '\nGiao đến: ' + r.address : '') +
      '\n\nVui lòng kiểm tra thông tin và liên hệ cửa hàng nếu có sai sót.',
  }
}
export function useMailbox() {
  const [orders] = useAdminData('badmilux-admin-don-hang', adminResources['don-hang'].rows)
  const [payments] = useAdminData('badmilux-admin-thanh-toan', adminResources['thanh-toan'].rows)
  const [sent, send] = useAdminData<Mail[]>('badmilux-admin-outbox', [])
  const [retry, set] = useAdminData<Record<string, string>>('badmilux-admin-retries', {})
  const messages = [
    ...sent,
    ...orders.map(confirmation),
    ...payments
      .filter((p) => p.status === 'Đã thanh toán')
      .map((p) => ({
        id: p.id,
        subject: 'Xác nhận thanh toán · ' + p.order,
        to: orders.find((o) => o.id === p.order)?.email || 'khach-' + p.order + '@example.com',
        order: p.order,
        date: orders.find((o) => o.id === p.order)?.date || '—',
        body:
          'Badmilux đã nhận ' + money(+p.total) + ' cho đơn ' + p.order + ' qua ' + p.method + '.',
      })),
    ...initial,
  ] as Mail[]
  return {
    orders,
    payments,
    mails: messages
      .filter((m, i) => messages.findIndex((x) => x.id === m.id) === i)
      .map((m) => (retry[m.id] ? { ...m, error: undefined, date: retry[m.id] } : m)),
    resend: (m: Mail) => set({ ...retry, [m.id]: new Date().toLocaleString('vi-VN') }),
    confirmOrder: (r: AdminRow) =>
      send([{ ...confirmation(r), date: new Date().toLocaleString('vi-VN') }, ...sent]),
  }
}
type SandboxMessage = { id: string; subject: string; to: string; date: string }

export function Emails() {
  const [params, go] = useSearchParams()
  const [q, search] = useState('')
  const inbox = useQuery({
    queryKey: ['mailtrap-sandbox', useShop.getState().userId],
    queryFn: async ({ signal }) =>
      (await api.get<SandboxMessage[]>('/admin/email', { withCredentials: true, signal })).data,
    retry: false,
    refetchInterval: 30000,
  })
  const filtered = (inbox.data ?? []).filter((m) =>
    (m.subject + m.to).toLowerCase().includes(q.toLowerCase()),
  )
  const current = filtered.find((m) => m.id === params.get('id')) ?? filtered[0]
  const detail = useQuery({
    queryKey: ['mailtrap-message', useShop.getState().userId, current?.id],
    queryFn: async ({ signal }) =>
      (await api.get<{ body: string }>(`/admin/email/${current!.id}`, { withCredentials: true, signal })).data,
    enabled: !!current,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
  return (
    <div className="commerce">
      <h1>Email Sandbox</h1>
      <p>Danh sách thư được cập nhật từ Mailtrap Sandbox.</p>
      <button type="button" className="email-refresh" onClick={() => void inbox.refetch()} disabled={inbox.isFetching}>
        {inbox.isFetching ? 'Đang tải…' : 'Làm mới'}
      </button>
      {inbox.isError && (
        <p role="alert">
          {inbox.error && 'response' in inbox.error &&
          typeof (inbox.error as { response?: { data?: { detail?: unknown } } }).response?.data?.detail === 'string'
            ? (inbox.error as { response: { data: { detail: string } } }).response.data.detail
            : 'Không tải được email. Vui lòng thử lại.'}
        </p>
      )}
      {inbox.isLoading && <p role="status">Đang tải email…</p>}
      {inbox.data && (
        <div className="profile-grid">
          <section className="mail-list">
            <input placeholder="Tìm người nhận, tiêu đề…" value={q} onChange={(e) => search(e.target.value)} />
            {filtered.map((m) => (
              <button key={m.id} aria-pressed={current?.id === m.id} onClick={() => go({ id: m.id })}>
                {m.subject}<small>{m.to}</small>
              </button>
            ))}
          </section>
          {current ? (
            <section className="record letter">
              <h2>{current.subject}</h2>
              <p>Đến · {current.to}</p>
              <p>{current.date ? new Date(current.date).toLocaleString('vi-VN') : 'Không có thời gian'}</p>
              {detail.isLoading && <p role="status">Đang tải nội dung thư…</p>}
              {detail.isError && <p role="alert">Không tải được nội dung thư. <button onClick={() => void detail.refetch()}>Thử lại</button></p>}
              {detail.data && <article><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{detail.data.body || 'Thư không có nội dung văn bản.'}</p></article>}
            </section>
          ) : <p>Không có email phù hợp.</p>}
        </div>
      )}
    </div>
  )
}
export type Chat = {
  id: string
  name: string
  subject: string
  messages: { text: string; own: boolean; image?: string; ai?: boolean }[]
}
export function useReadNotes() {
  const { team } = useTeam()
  return useAdminData<string[]>(
    'badmilux-admin-read-' + team.actor,
    [],
  )
}
export function chatNote(c: Chat) {
  return ['Tin nhắn · ' + c.name, 'hoi-thoai?id=' + c.id, c.messages.length].join('|')
}
const levels = {
  danger: 'Nghiêm trọng',
  warning: 'Cần chú ý',
  success: 'Thành công',
  info: 'Thông tin',
  access: 'Phân quyền',
}
type Level = keyof typeof levels
type Notification = { id: string; text: string; body: string; level: Level; to: string; read: boolean }

function searchText(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
}
export function Alerts({ page = false }: { page?: boolean }) {
  const [open, toggle] = useState(false)
  const [filter, setFilter] = useState<Level | 'all'>('all')
  const userId = useShop((s) => s.userId)
  const notify = useShop((s) => s.notify)
  const cache = useQueryClient()
  const key = ['admin-notifications', userId]
  const path = '/admin/notifications'
  const inbox = useQuery({
    queryKey: key,
    enabled: Boolean(userId),
    refetchInterval: 30000,
    queryFn: async ({ signal }) => (await api.get<Notification[]>(path, { signal, withCredentials: true })).data,
  })
  const mark = useMutation({
    mutationFn: (suffix: string) => api.patch(path + suffix, {}, { withCredentials: true }),
    onSuccess: () => cache.invalidateQueries({ queryKey: key }),
    onError: () => notify('Không thể đánh dấu đã đọc. Vui lòng thử lại.'),
  })
  const notes = inbox.data ?? []
  const [query, setQuery] = useState('')
  const words = searchText(query.trim()).split(/\s+/)
  const matches = query.trim()
    ? notes.filter((n) => {
        const text = searchText(levels[n.level] + ' ' + n.text + ' ' + n.body)
        return words.every((word) => text.includes(word))
      })
    : notes
  const visible = matches.filter((n) => filter === 'all' || n.level === filter)
  const unseen = notes.filter((n) => !n.read).length
  return (
    <div
      className="alerts"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') toggle(false)
      }}
    >
      {!page && (
        <button aria-label="Thông báo" onClick={() => toggle(!open)} aria-expanded={open}>
          <Bell size={19} />
          {unseen > 0 && <sup>{unseen}</sup>}
        </button>
      )}
      {(page || open) && (
        <section className={page ? 'admin-panel' : 'bell-menu'}>
          <div className="linebar">
            <h2>
              Thông báo <small>· {unseen} chưa đọc</small>
            </h2>
            <button disabled={!unseen || mark.isPending} onClick={() => mark.mutate('/read-all')}>Đọc tất cả</button>
          </div>
          <div className="alert-search">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              aria-label="Tìm thông báo"
              placeholder={
                page ? 'Tìm thông báo theo mã đơn, sản phẩm, tên hoặc email…' : 'Tìm thông báo…'
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <small role="status">{query.trim() && visible.length + ' kết quả'}</small>
          </div>
          <div className="note-filters" role="group" aria-label="Lọc thông báo theo màu">
            <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              Tất cả ({matches.length})
            </button>
            {(Object.keys(levels) as Level[]).map((k) => (
              <button
                key={k}
                data-level={k}
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
              >
                {levels[k]} ({matches.filter((n) => n.level === k).length})
              </button>
            ))}
          </div>
           {inbox.isLoading && <p role="status">Đang tải thông báo…</p>}
          {inbox.isError && <p role="alert">Không thể tải thông báo. <button onClick={() => inbox.refetch()}>Thử lại</button></p>}
          {inbox.isSuccess && !visible.length && (
            <p className="note-empty">
              {query.trim()
                ? 'Không tìm thấy thông báo phù hợp.'
                : 'Chưa có thông báo thuộc nhóm này.'}
            </p>
          )}
          {visible.slice(0, page ? visible.length : 6).map((n) => (
            <Link
              key={n.id}
              data-level={n.level}
              data-new={!n.read}
              to={n.to}
              onClick={() => {
                if (!n.read) mark.mutate('/' + n.id + '/read')
                toggle(false)
              }}
            >
              <span className="note-tag">{levels[n.level]}</span>
              <span>{n.text}{page && n.body && n.body !== n.text && <small style={{ display: 'block' }}>{n.body}</small>}</span>
              {!n.read && <i aria-label="Chưa đọc" />}
            </Link>
          ))}
          {!page && (
            <Link to="/admin/thong-bao" onClick={() => toggle(false)}>
              Xem tất cả →
            </Link>
          )}
        </section>
      )}
    </div>
  )
}
