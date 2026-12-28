import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import './AlertSearch.css'
import { Bell, Search } from 'lucide-react'
import { useAdminData, useCatalog, variants } from './adminData'
import { adminResources, conversationSeeds, type AdminRow } from '../mocks/admin'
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
export function Emails() {
  const { mails, resend } = useMailbox(),
    [params, go] = useSearchParams(),
    [q, search] = useState('')
  const filtered = mails.filter((m) => (m.subject + m.to).toLowerCase().includes(q.toLowerCase()))
  const current = filtered.find((m) => m.id === params.get('id')) || filtered[0]
  return (
    <div className="commerce">
      <h1>Email tự động</h1>
      <p>Nhật ký mô phỏng · Không gửi thư ra ngoài</p>
      <div className="profile-grid">
        <section className="mail-list">
          <input
            placeholder="Tìm người nhận, tiêu đề…"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {filtered.map((m) => (
            <button key={m.id} aria-pressed={current === m} onClick={() => go({ id: m.id })}>
              {m.subject}
              <small>
                {m.to} · {m.error ? 'Lỗi' : 'Đã gửi'}
              </small>
            </button>
          ))}
        </section>
        {current ? (
          <section className="record letter">
            <h2>{current.subject}</h2>
            <p>Đến · {current.to}</p>
            <p>
              {current.date} · {current.error ? 'Gửi thất bại' : 'Đã gửi'}
            </p>
            <article>
              <strong>badmilux.</strong>
              <p>{current.body}</p>
              <small>Badmilux · The Court Club</small>
            </article>
            {current.order && (
              <Link to={'/admin/don-hang?id=' + current.order}>Xem đơn hàng →</Link>
            )}
            {current.error && (
              <>
                <p>{current.error}</p>
                <button onClick={() => resend(current)}>Gửi lại (mô phỏng)</button>
              </>
            )}
          </section>
        ) : (
          <p>Không có kết quả</p>
        )}
      </div>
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
    'badmilux-admin-read-' + (sessionStorage.getItem('admin-preview') || team.owner),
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
function levelOf(text: string): Level {
  switch (text.split(' · ')[0]) {
    case 'Email lỗi':
    case 'Thất bại':
    case 'Hết hàng':
      return 'danger'
    case 'Chờ xác nhận':
    case 'Đã hủy':
    case 'Sắp hết':
      return 'warning'
    case 'Đã thanh toán':
      return 'success'
    case 'Phân quyền':
      return 'access'
    default:
      return 'info'
  }
}
function searchText(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
}
export function Alerts({ page = false }: { page?: boolean }) {
  const [open, toggle] = useState(false),
    { orders, payments, mails } = useMailbox(),
    [catalog] = useCatalog(),
    { team } = useTeam()
  const [chats] = useAdminData<Chat[]>('badmilux-admin-conversations', conversationSeeds)
  const [read, mark] = useReadNotes()
  const [filter, setFilter] = useState<Level | 'all'>('all')
  const notes = [
    ...orders
      .filter((o) => ['Chờ xác nhận', 'Đã hủy'].includes(o.status))
      .map((o) => [o.status + ' · ' + o.id, 'don-hang?id=' + o.id]),
    ...chats
      .filter((c) => !c.messages.at(-1)?.own)
      .map((c) => ['Tin nhắn · ' + c.name, 'hoi-thoai?id=' + c.id, c.messages.length]),
    ...payments
      .filter((p) => ['Đã thanh toán', 'Thất bại'].includes(p.status))
      .map((p) => [p.status + ' · ' + p.order, 'thanh-toan?q=' + p.id]),
    ...mails.filter((m) => m.error).map((m) => ['Email lỗi · ' + m.to, 'email?id=' + m.id]),
    ...team.logs.slice(0, 10).map((l) => ['Phân quyền · ' + l, 'nguoi-dung']),
    ...catalog
      .filter((r) => variants(r).some((v) => v.stock < 15))
      .map((r) => [
        (variants(r).every((v) => v.stock <= 0) ? 'Hết hàng · ' : 'Sắp hết · ') + r.name,
        'kho?q=' + r.id,
      ]),
  ]
    .map((a) => ({
      id: a.join('|'),
      level: levelOf(String(a[0])),
      text: String(a[0]),
      to: '/admin/' + a[1],
    }))
    .sort((a, b) => Number(read.includes(a.id)) - Number(read.includes(b.id)))
  const [query, setQuery] = useState('')
  const words = searchText(query.trim()).split(/\s+/)
  const matches = query.trim()
    ? notes.filter((n) => {
        const text = searchText(levels[n.level] + ' ' + n.text)
        return words.every((word) => text.includes(word))
      })
    : notes
  const visible = matches.filter((n) => filter === 'all' || n.level === filter)
  const unseen = notes.filter((n) => !read.includes(n.id)).length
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
            <button onClick={() => mark(notes.map((n) => n.id))}>Đọc tất cả</button>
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
          {!visible.length && (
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
              data-new={!read.includes(n.id)}
              to={n.to}
              onClick={() => {
                mark([...read, n.id])
                toggle(false)
              }}
            >
              <span className="note-tag">{levels[n.level]}</span>
              <span>{n.text}</span>
              {!read.includes(n.id) && <i aria-label="Chưa đọc" />}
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
