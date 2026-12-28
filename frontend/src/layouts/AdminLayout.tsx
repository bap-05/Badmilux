import { Avatar } from '../pages/AdminProfile'
import { Suspense } from 'react'
import { Alerts } from '../pages/AdminInbox'
import { initialCatalog } from '../pages/adminData'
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
import { TeamPage, ExitChoice, useTeam } from '../pages/AdminTeam'
import { adminResources } from '../mocks/admin'
import './Admin.css'
import './AdminWorkspace.css'
import './AdminFeatures.css'
const groups = [
  ['', ['', 'Tổng quan', LayoutDashboard], ['thong-bao', 'Thông báo', Bell]],
  [
    'Bán hàng',
    ['don-hang', 'Đơn hàng', ShoppingBag],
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
  const [collapsed, collapse] = useLocalData('badmilux-admin-compact', false)
  const [open, toggle] = useState(false),
    [dark, theme] = useLocalData('badmilux-admin-dark', false)
  const { team, role, now } = useTeam()
  const [actor, switchTo] = useState(() => sessionStorage.getItem('admin-preview') || team.owner)
  const path = useLocation().pathname.split('/')[2] || ''
  const [expanded, expand] = useState(
    ['san-pham', 'danh-muc', 'thuong-hieu', 'bien-the'].includes(path),
  )
  const [q, search] = useState('')
  const full = role(actor) !== 'Khách hàng'
  const matches = ['don-hang', 'san-pham'].flatMap((k) => {
    const rows: (typeof adminResources)[string]['rows'] =
      JSON.parse(localStorage.getItem('badmilux-admin-' + k) || 'null') ??
      (k === 'san-pham' ? initialCatalog : adminResources[k].rows)
    return rows
      .filter((r) => (r.id + ' ' + r.name).toLowerCase().includes(q.trim().toLowerCase()))
      .slice(0, 4)
      .map((r) => (
        <Link
          key={k + r.id}
          onClick={() => {
            search('')
            toggle(false)
          }}
          to={'/admin/' + k + '?q=' + encodeURIComponent(r.id)}
        >
          {r.id} · {r.name}
        </Link>
      ))
  })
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
                  const child = ['danh-muc', 'thuong-hieu', 'bien-the'].includes(key)
                  if (child && !expanded) return null
                  return (
                    <div key={key} className={child ? 'sub' : ''}>
                      <NavLink
                        end
                        to={'/admin' + (key ? '/' + key : '')}
                        onClick={() => {
                          toggle(false)
                          if (key === 'san-pham') expand(true)
                        }}
                      >
                        <Icon size={18} />
                        {label}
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
          <label>
            Phiên mô phỏng
            <select
              aria-label="Phiên mô phỏng"
              disabled={!!team.exit}
              value={actor}
              onChange={(e) => {
                sessionStorage.setItem('admin-preview', e.target.value)
                switchTo(e.target.value)
              }}
            >
              {!team.people.some((p) => p.id === actor) && <option value={actor}>Đã xóa</option>}
              {team.people
                .filter((p) => p.id === actor || role(p.id) !== 'Khách hàng')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {role(p.id)}
                  </option>
                ))}
            </select>
          </label>
          <Link className="initial" aria-label="Hồ sơ" to={'/admin/nguoi-dung?ho-so=' + actor}>
            <Avatar person={team.people.find((p) => p.id === actor)} />
          </Link>
          <button
            aria-label="Đăng xuất"
            onClick={() => {
              void import('../services/auth')
                .then(({ authService }) => authService.logout())
                .then(() => {
                  sessionStorage.removeItem('admin-preview')
                  useShop.getState().signIn(false)
                })
                .catch(() => useShop.getState().notify('Không thể đăng xuất. Vui lòng thử lại.'))
            }}
          >
            <LogOut size={19} />
          </button>
        </header>
        <main className="admin-main" key={actor + role(actor)}>
          {team.exit?.id === actor ? (
            <ExitChoice id={actor} end={team.exit.end} now={now} count={team.managers.length} />
          ) : !full ? (
            <section className="admin-panel">
              <h2>Phiên này không còn quyền quản trị</h2>
              <p>Chọn nhân sự khác trong Phiên mô phỏng để kiểm tra quyền.</p>
            </section>
          ) : path === 'nguoi-dung' ? (
            <TeamPage actor={actor} />
          ) : (
            <Suspense fallback={<p role="status">Đang tải…</p>}>
              <Outlet key={path} context={role(actor)} />
            </Suspense>
          )}
        </main>
        <footer className="admin-footer">Badmilux · Dữ liệu mô phỏng trên trình duyệt</footer>
      </div>
    </div>
  )
}
