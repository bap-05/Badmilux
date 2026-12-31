import { logout } from '../services/auth'
import { useChatEvents, useChatInbox } from '../services/chat'

import { Suspense } from 'react'
import { Alerts } from '../pages/AdminInbox'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAdminProducts } from '../services/adminProducts'
import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Bell,
  LayoutDashboard,
  UsersRound,
  Shapes,
  Tags,
  Package,
  Layers,
  ShoppingBag,
  PackageCheck,
  Truck,
  CreditCard,
  TicketPercent,
  MessagesSquare,
  Menu,
  PanelLeft,
  X,
  ExternalLink,
  Sun,
  Moon,
  LogOut,
  Search,
  Mail,
  PanelsTopLeft,
  ChevronDown,
  Warehouse,
} from 'lucide-react'
import { Logo } from './StoreLayout'
import { useShop } from '../stores/shop'
import { useLocalData } from '../hooks/useLocalData'
import { TeamPage, TeamProvider } from '../pages/AdminTeam'
import { useDelay, useOrders } from '../services/adminOrders'
import './Admin.css'
import './AdminWorkspace.css'
import './AdminFeatures.css'
const groups = [
  ['', ['', 'Tổng quan', LayoutDashboard], ['thong-bao', 'Thông báo', Bell]],
  [
    'Bán hàng',
    ['don-hang', 'Đơn hàng', ShoppingBag],
    ['xac-minh-giao-hang', 'Xác minh giao hàng', Truck],
    ['tra-hang', 'Trả hàng', PackageCheck],
    ['san-pham', 'Sản phẩm', Package],
    ['danh-muc', 'Danh mục', Shapes],
    ['thuong-hieu', 'Thương hiệu', Tags],
    ['bien-the', 'Biến thể', Layers],
    ['kho', 'Kho hàng', Warehouse],
    ['khuyen-mai', 'Khuyến mãi', TicketPercent],
    ['thanh-toan', 'Thanh toán', CreditCard],
  ],
  [
    'Khách hàng',
    ['nguoi-dung', 'Tài khoản', UsersRound],
    ['hoi-thoai', 'Tin nhắn', MessagesSquare],
  ],
  ['Vận hành', ['banner', 'Banner trang chủ', PanelsTopLeft], ['email', 'Email', Mail]],
] as const
export default function AdminLayout() {
  const id = useShop((s) => s.userId)
  return (
    <TeamProvider key={id}>
      <ProductWorkspace />
    </TeamProvider>
  )
}
function ProductWorkspace() {
  const [client] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={client}>
      <Workspace />
    </QueryClientProvider>
  )
}
function Workspace() {
  const [collapsed, collapse] = useLocalData('badmilux-admin-compact', false)
  const [open, toggle] = useState(false),
    [dark, theme] = useLocalData('badmilux-admin-dark', false)

  const { permission, label, profile, userId: actor } = useShop()
  const canChat = permission === 'ADMIN'
  useChatEvents(actor, canChat)
  const { data: inbox } = useChatInbox(actor, canChat)
  const unreadMessages = canChat ? (inbox?.reduce((count, thread) => count + thread.unread, 0) ?? 0) : 0
  const path = useLocation().pathname.split('/')[2] || ''
  const [expanded, expand] = useState(
    ['san-pham', 'danh-muc', 'thuong-hieu', 'bien-the'].includes(path),
  )
  const [q, search] = useState('')
  const { rows: products } = useAdminProducts(!!q.trim())
  const full = !!permission && permission !== 'KHACH'
  const term = useDelay(q)
  const orders = useOrders({ q: term, pageSize: 4 }, full && !!term)
  const matches = [
    ...(term === q.trim() ? orders.data?.items ?? [] : []).map((o) => (
      <Link key={'order' + o.id} to={'/admin/don-hang?id=' + o.id}
        onClick={() => { search(''); toggle(false) }}>
        {o.orderCode} · {o.name}
      </Link>
    )),
    ...products.filter((r) => (r.id + ' ' + r.name).toLowerCase().includes(q.trim().toLowerCase()))
      .slice(0, 4).map((r) => (
        <Link key={'product' + r.id} to={'/admin/san-pham?id=' + r.id}
          onClick={() => { search(''); toggle(false) }}>
          {r.id} · {r.name}
        </Link>
      )),
  ]
  return (
    <div className="admin-layout studio" data-dark={dark} data-compact={collapsed}>
      <aside className={'admin-sidebar ' + (open ? 'open' : '')}>
        <div className="admin-brand">
          <Logo />
          <button className="mobile-toggle" aria-label="Đóng menu" onClick={() => toggle(false)}>
            <X />
          </button>
        </div>
        {full && (
          <div className="lookup">
            <Search size={17} />
            <input
              aria-label="Tìm nhanh"
              placeholder="Tìm đơn hàng, sản phẩm…"
              value={q}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') search('')
              }}
            />
            {q.trim() && <section>{matches.length ? matches : 'Không có kết quả'}</section>}
          </div>
        )}
        {full && (
          <nav>
            {groups.map(([group, ...items]) => (
              <div key={group}>
                {group && <small>{group}</small>}
                {items.map(([key, label, Icon]) => {
                  if (
                    (key === 'tra-hang' || key === 'xac-minh-giao-hang') &&
                    permission !== 'ADMIN'
                  )
                    return null
                  const child = ['danh-muc', 'thuong-hieu', 'bien-the'].includes(key)
                  const showUnread = key === 'hoi-thoai' && unreadMessages > 0
                  if (child && !expanded) return null
                  return (
                    <div key={key} className={child ? 'sub' : ''}>
                      <NavLink
                        end
                        to={'/admin' + (key ? '/' + key : '')}
                        aria-label={showUnread ? `${label}, ${unreadMessages} tin chưa đọc` : undefined}
                        onClick={() => {
                          toggle(false)
                          if (key === 'san-pham') expand(true)
                        }}
                      >
                        <Icon size={18} />
                        {label}
                        {showUnread && (
                          <span className="admin-chat-unread" aria-hidden="true">
                            {unreadMessages > 99 ? '99+' : unreadMessages}
                          </span>
                        )}
                      </NavLink>
                      {key === 'san-pham' && (
                        <button
                          aria-label="Mở nhóm sản phẩm"
                          aria-expanded={expanded}
                          onClick={() => expand(!expanded)}
                        >
                          <ChevronDown size={16} />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </nav>
        )}
        <Link className="admin-return" to="/">
          <ExternalLink size={17} /> Xem cửa hàng
        </Link>
      </aside>
      {open && (
        <button className="admin-shade" aria-label="Đóng menu" onClick={() => toggle(false)} />
      )}
      <div className="admin-workspace">
        <header className="admin-header">
          <button
            className="desk-toggle"
            aria-label="Thu gọn hoặc mở thanh bên"
            aria-expanded={!collapsed}
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft size={18} />
          </button>
          <button className="mobile-toggle" aria-label="Mở điều hướng" onClick={() => toggle(true)}>
            <Menu />
          </button>
          <span className="store-title">Badmilux</span>
          {full && <Alerts />}
          <button aria-label={dark ? 'Chế độ sáng' : 'Chế độ tối'} onClick={() => theme(!dark)}>
            {dark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <span>
            {profile.name} · {label}
          </span>
          <Link className="initial" aria-label="Hồ sơ" to={'/admin/nguoi-dung?ho-so=' + actor}>
            {profile.avatar ? (
              <img className="staff-photo" src={profile.avatar} alt="" />
            ) : (
              profile.name.slice(0, 1)
            )}
          </Link>
          <button aria-label="Đăng xuất" onClick={() => void logout()}>
            <LogOut size={19} />
          </button>
        </header>
        <main className="admin-main">
          {path === 'nguoi-dung' ? (
            <TeamPage />
          ) : (
            <Suspense fallback={<p role="status">Đang tải…</p>}>
              <Outlet key={path} context={label} />
            </Suspense>
          )}
        </main>
        <footer className="admin-footer">
          Badmilux ·{' '}
          {['san-pham', 'bien-the', 'kho'].includes(path)
            ? 'Quản lý sản phẩm'
            : 'Không gian quản trị'}
        </footer>
      </div>
    </div>
  )
}
