import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import {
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
  X,
  ExternalLink,
} from 'lucide-react'
import { Logo } from './StoreLayout'
import { useShop } from '../stores/shop'
const nav = [
  { path: '', label: 'Tổng quan', icon: LayoutDashboard },
  { path: 'nguoi-dung', label: 'Người dùng', icon: UsersRound },
  { path: 'danh-muc', label: 'Danh mục', icon: Shapes },
  { path: 'thuong-hieu', label: 'Thương hiệu', icon: Tags },
  { path: 'san-pham', label: 'Sản phẩm', icon: Package },
  { path: 'bien-the', label: 'Biến thể', icon: Layers },
  { path: 'don-hang', label: 'Đơn hàng', icon: ShoppingBag },
  { path: 'thanh-toan', label: 'Thanh toán', icon: CreditCard },
  { path: 'khuyen-mai', label: 'Khuyến mãi', icon: TicketPercent },
  { path: 'hoi-thoai', label: 'Hội thoại', icon: MessagesSquare },
]
export default function AdminLayout() {
  const [open, setOpen] = useState(false)
  return (
    <div className="admin-layout">
      <aside className={`admin-sidebar ${open ? 'open' : ''}`}>
        <div className="admin-brand">
          <Logo />
          <button
            className="icon-btn mobile-toggle"
            aria-label="Đóng điều hướng"
            onClick={() => setOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <span className="admin-tag">ADMIN STUDIO</span>
        <nav>
          {nav.map((item) => (
            <NavLink
              key={item.path}
              to={`/admin${item.path ? `/${item.path}` : ''}`}
              end
              onClick={() => setOpen(false)}
            >
              <item.icon size={19} />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <Link className="admin-return" to="/">
          <ExternalLink size={17} /> Về cửa hàng
        </Link>
        <div className="admin-profile">
          <span>AD</span>
          <div>
            <strong>Quản trị viên</strong>
            <small>Phiên trình diễn</small>
          </div>
        </div>
      </aside>
      {open && (
        <button
          className="admin-shade"
          aria-label="Đóng điều hướng"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="admin-workspace">
        <header className="admin-header">
          <button
            className="icon-btn mobile-toggle"
            aria-label="Mở điều hướng"
            onClick={() => setOpen(true)}
          >
            <Menu size={22} />
          </button>
          <span>Không gian quản trị</span>
          <span className="demo-pill">BADMILUX ADMIN</span>
          <button onClick={() => useShop.getState().signIn(false)}>Đăng xuất</button>
          <Link to="/">Xem cửa hàng</Link>
        </header>
        <main className="admin-main">
          <Outlet />
        </main>
        <footer className="admin-footer">
          Badmilux Admin Studio
        </footer>
      </div>
    </div>
  )
}
