import { hiddenCategories } from '../pages/categoryTree'
import { visibleProducts } from '../pages/brandSettings'
import { ChatComposer } from '../components/ChatComposer'
import { CartVariant, QuickView } from '../components/CartVariant'
import { CartItemCheck, CartSelectAll } from '../components/CartChecks'
import { CartImage, CartQuantity, CartStatus } from '../components/CartControls'
import { useCart, useCartSync } from '../stores/cart'
import { LookImage } from '../components/LookImage'
import { useAdminData } from '../pages/adminData'
import { conversationSeeds } from '../mocks/admin'
import type { Chat } from '../pages/AdminInbox'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { usePromotion } from '../utils/promotions'
import { OfferPrice, CartPrices } from '../components/OfferPrice'
import { useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Search,
  UserRound,
  LayoutDashboard,
  Heart,
  ShoppingBag,
  Menu,
  ChevronDown,
  X,
  Instagram,
  Facebook,
  Send,
  Trash2,
  SlidersHorizontal,
  MessageCircle,
} from 'lucide-react'
import { categories as demoCategories, products } from '../mocks/catalog'
import { fetchCatalog, fetchCategoryNames } from '../services/catalog'
import { cartSummary, useShop } from '../stores/shop'
import { Button, Drawer, EmptyState, Input, Modal } from '../components/ui'
import { ProductArt } from '../components/ProductArt'
import { money } from '../utils/format'
import { productPath, toCatalogCard } from '../utils/catalogCards'

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Badmilux — Trang chủ">
      <svg viewBox="0 0 36 38" aria-hidden="true">
        <path d="M4 30L16 5H27L19 20H30L23 34H12L18 22H12L8 30Z" fill="currentColor" />
      </svg>
      <span>
        badmilux<span className="logo-dot">.</span>
      </span>
    </Link>
  )
}
function Header() {
  const [menu, setMenu] = useState(false),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(false),
    [query, setQuery] = useState('')
  const navigate = useNavigate()
  const live = Boolean(import.meta.env.VITE_API_BASE_URL)
  const [categories, setCategories] = useState<string[]>(live ? [] : demoCategories)
  const [suggestions, setSuggestions] = useState<ReturnType<typeof toCatalogCard>[]>([])
  useEffect(() => {
    if (!live || !(menu || mobile)) return
    const controller = new AbortController()
    fetchCategoryNames(controller.signal)
      .then(setCategories)
      .catch(() => {
        if (!controller.signal.aborted) setCategories([])
      })
    return () => controller.abort()
  }, [live, menu, mobile])
  useEffect(() => {
    if (!live || !search) return
    const controller = new AbortController()
    fetchCatalog(controller.signal)
      .then((items) => setSuggestions(items.map(toCatalogCard)))
      .catch(() => {
        if (!controller.signal.aborted) setSuggestions([])
      })
    return () => controller.abort()
  }, [live, search])
  const { favorites, demoSignedIn, role, profile, setCartOpen } = useShop()
  const { totalQuantity } = useCart()
  const close = () => {
    setMenu(false)
    setMobile(false)
  }
  const submitSearch = (event: FormEvent) => {
    event.preventDefault()
    setSearch(false)
    navigate(`/tim-kiem?q=${encodeURIComponent(query.trim())}`)
  }
  return (
    <>
      <div className="announcement">
        <span>ELEVATE YOUR GAME — NÂNG TẦM CUỘC CHƠI</span>
        <span>Dành cho nhịp chơi của bạn</span>
      </div>
      <header className="site-header">
        <div className="header-inner">
          <button
            className="icon-btn mobile-toggle"
            aria-label="Mở menu"
            onClick={() => setMobile(true)}
          >
            <Menu size={23} />
          </button>
          <Logo />
          <nav className="desktop-nav" aria-label="Điều hướng chính">
            <NavLink to="/" end>
              Trang chủ
            </NavLink>
            <button
              className={menu ? 'active' : ''}
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              Sản phẩm <ChevronDown size={14} />
            </button>
            <NavLink to="/san-pham?collection=Tấn%20công">Bộ sưu tập</NavLink>
            <NavLink to="/tu-van">
              Tìm vợt của bạn <span className="nav-new">NEW</span>
            </NavLink>
            <NavLink to="/ca-nhan-hoa">Racket Studio</NavLink>
          </nav>
          <div className="header-actions">
            <button className="icon-btn" aria-label="Tìm kiếm" onClick={() => setSearch(true)}>
              <Search size={21} />
            </button>
            <Link
              className={`icon-btn account-icon ${demoSignedIn ? 'account-icon-signed-in' : ''}`}
              to={demoSignedIn ? (role === 'admin' ? '/admin' : '/tai-khoan') : '/dang-nhap'}
              aria-label={demoSignedIn && role === 'admin' ? 'Trang quản trị' : 'Tài khoản'}
              title={demoSignedIn && role === 'admin' ? 'Trang quản trị' : 'Tài khoản'}
            >
              {demoSignedIn && profile.avatar ? (
                <img className="header-avatar" src={profile.avatar} alt="" />
              ) : demoSignedIn && role === 'admin' ? (
                <LayoutDashboard size={21} />
              ) : (
                <UserRound size={21} />
              )}
            </Link>
            <Link
              className="icon-btn heart-icon"
              to="/yeu-thich"
              aria-label={`Yêu thích (${favorites.length})`}
            >
              <Heart size={21} />
              {favorites.length > 0 && <span className="count">{favorites.length}</span>}
            </Link>
            <button
              className="icon-btn"
              aria-label={`Giỏ hàng (${totalQuantity})`}
              onClick={() => setCartOpen(true)}
            >
              <ShoppingBag size={21} />
              <span className="count">{totalQuantity}</span>
            </button>
          </div>
        </div>
        <AnimatePresence>
          {menu && (
            <motion.div
              className="mega-menu"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
            >
              <div>
                <p className="eyebrow">SẴN SÀNG RA SÂN</p>
                <h2>
                  Mỗi chi tiết.
                  <br />
                  Một lợi thế.
                </h2>
                <Link to="/san-pham" onClick={close}>
                  Xem tất cả sản phẩm
                </Link>
              </div>
              <div className="mega-links">
                {categories
                  .filter((c) => !hiddenCategories().has(c))
                  .map((category) => (
                    <Link
                      key={category}
                      to={`/san-pham?category=${encodeURIComponent(category)}`}
                      onClick={close}
                    >
                      {category}
                      <span>Khám phá</span>
                    </Link>
                  ))}
              </div>
              <Link to="/ca-nhan-hoa" className="mega-feature" onClick={close}>
                <ProductArt product={visibleProducts(products)[2]} />
                <strong>Made for your game.</strong>
                <span>Cá nhân hóa cây vợt của bạn</span>
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
      {menu && <button className="menu-dismiss" aria-label="Đóng menu sản phẩm" onClick={close} />}
      <Drawer open={mobile} onClose={close} title="Khám phá Badmilux">
        <nav className="mobile-nav">
          <Link to="/" onClick={close}>
            Trang chủ
          </Link>
          <Link to="/san-pham" onClick={close}>
            Tất cả sản phẩm
          </Link>
          {categories
            .filter((c) => !hiddenCategories().has(c))
            .map((category) => (
              <Link
                key={category}
                to={`/san-pham?category=${encodeURIComponent(category)}`}
                onClick={close}
              >
                {category}
              </Link>
            ))}
          <Link to="/tu-van" onClick={close}>
            Tìm vợt của bạn
          </Link>
          <Link to="/ca-nhan-hoa" onClick={close}>
            Racket Studio
          </Link>
          <Link to="/tai-khoan" onClick={close}>
            Tài khoản
          </Link>
          <Link to="/yeu-thich" onClick={close}>
            Sản phẩm yêu thích
          </Link>
        </nav>
      </Drawer>
      <Modal
        open={search}
        onClose={() => setSearch(false)}
        title="Bạn đang tìm người đồng đội nào?"
      >
        <form className="search-form" onSubmit={submitSearch}>
          <Input
            label="Tìm sản phẩm, thương hiệu…"
            placeholder="Thử Astrox, Yonex, giày…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Button type="submit">
            <Search size={18} /> Tìm kiếm
          </Button>
        </form>
        <p className="muted">Gợi ý dành cho bạn</p>
        <div className="search-suggestions">
          {(live ? suggestions : visibleProducts(products))
            .filter((product) =>
              `${product.name} ${product.brand}`
                .toLocaleLowerCase('vi')
                .includes(query.toLocaleLowerCase('vi')),
            )
            .slice(0, 3)
            .map((product) => (
              <Link
                to={`/san-pham/${product.id}`}
                key={product.id}
                onClick={() => setSearch(false)}
              >
                <ProductArt product={product} />
                <span>
                  {product.name}
                  <small>{product.brand}</small>
                </span>
                <OfferPrice product={product} />
              </Link>
            ))}
        </div>
      </Modal>
    </>
  )
}
function Footer() {
  const notify = useShop((state) => state.notify)
  const [email, setEmail] = useState('')
  return (
    <footer className="site-footer">
      <div className="footer-top container">
        <div>
          <p className="eyebrow">THAM GIA BADMILUX CLUB</p>
          <h2>
            Luôn sẵn sàng.
            <br />
            Luôn tiến về phía trước.
          </h2>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (import.meta.env.PROD) {
              notify('Dịch vụ nhận tin chưa sẵn sàng. Vui lòng thử lại sau.')
              return
            }
            notify('Đã ghi nhận đăng ký nhận tin.')
            setEmail('')
          }}
        >
          <label htmlFor="newsletter">Cảm hứng mới cho hành trình cầu lông của bạn.</label>
          <div>
            <input
              id="newsletter"
              type="email"
              required
              placeholder="Địa chỉ email của bạn"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <button aria-label="Đăng ký nhận tin" type="submit">
              <Send size={20} />
            </button>
          </div>
          <small>Nhận tin về bộ sưu tập và cảm hứng mới.</small>
        </form>
      </div>
      <div className="footer-main container">
        <div className="footer-brand">
          <Logo />
          <p>
            Chọn dụng cụ. Chọn phong cách.
            <br />
            Nâng tầm từng khoảnh khắc trên sân.
          </p>
          <div className="social-links">
            <a
              href="https://www.instagram.com/"
              target="_blank"
              rel="noreferrer"
              aria-label="Mở Instagram (liên kết nền tảng)"
            >
              <Instagram size={20} />
            </a>
            <a
              href="https://www.facebook.com/"
              target="_blank"
              rel="noreferrer"
              aria-label="Mở Facebook (liên kết nền tảng)"
            >
              <Facebook size={20} />
            </a>
          </div>
        </div>
        <div>
          <h3>Khám phá</h3>
          <Link to="/san-pham">Tất cả sản phẩm</Link>
          <Link to="/tu-van">Tư vấn chọn vợt</Link>
          <Link to="/ca-nhan-hoa">Racket Studio</Link>
          <Link to="/so-sanh">So sánh sản phẩm</Link>
        </div>
        <div>
          <h3>Hỗ trợ khách hàng</h3>
          <Link to="/lien-he?topic=giao-hang">Giao hàng & đổi trả</Link>
          <Link to="/lien-he?topic=bao-hanh">Chính sách bảo hành</Link>
          <Link to="/lien-he?topic=bao-mat">Chính sách bảo mật</Link>
          <Link to="/tai-khoan/don-hang">Theo dõi đơn hàng</Link>
        </div>
        <div>
          <h3>Kết nối với chúng tôi</h3>
          <Link to="/lien-he">Liên hệ & hỗ trợ</Link>
          <Link to="/tai-khoan">Tài khoản của bạn</Link>
          <Link to="/admin">Giao diện quản trị</Link>
          <p>Đồng hành cùng đam mê cầu lông.</p>
        </div>
      </div>
      <div className="footer-bottom container">
        <span>© {new Date().getFullYear()} Badmilux. Elevate your game.</span>
        <span>BADMINTON. LIFESTYLE. YOU.</span>
      </div>
    </footer>
  )
}
function CartDrawer() {
  const { cartOpen, setCartOpen } = useShop()
  const { cart, status, removeFromCart } = useCart()
  const summary = cartSummary(cart)
  return (
    <Drawer open={cartOpen} onClose={() => setCartOpen(false)} title="Giỏ hàng của bạn">
      {status === 'error' || (!cart.length && status !== 'ready') ? (
        <CartStatus />
      ) : !cart.length ? (
        <div onClick={() => setCartOpen(false)}>
          <EmptyState title="Sẵn sàng cho lựa chọn đầu tiên?" />
        </div>
      ) : (
        <>
          <CartSelectAll summary={summary} />
          <div className="drawer-items">
            {summary.rows.map((row) => {
              const { line, product, name, warning } = row
              return (
                <div className="mini-cart-line" key={line.key}>
                  <CartItemCheck row={row} />
                  <CartImage line={line} product={product} />
                  <div>
                    <Link
                      to={productPath(line.productId, line.variantId)}
                      onClick={() => setCartOpen(false)}
                    >
                      {name}
                    </Link>
                    <small>
                      <CartVariant line={line} />
                    </small>
                    {warning && <span className="cart-warning">{warning}</span>}
                    <CartPrices line={line} />
                    <CartQuantity line={line} name={name} />
                  </div>
                  <button
                    className="icon-btn"
                    aria-label={`Xóa ${name}`}
                    disabled={status !== 'ready'}
                    onClick={() => removeFromCart(line.key)}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              )
            })}
          </div>
          <div className="drawer-summary">
            <div aria-live="polite">
              <span>Tạm tính</span>
              <strong>{money(summary.subtotal)}</strong>
            </div>
            {summary.items.length > 0 && (
              <small>
                Phí giao hàng dự kiến {money(summary.shipping)} · Tổng dự kiến{' '}
                {money(summary.total)}
              </small>
            )}
            <Link className="btn btn-primary" to="/gio-hang" onClick={() => setCartOpen(false)}>
              Xem giỏ hàng
            </Link>
            {summary.items.length && status === 'ready' ? (
              <Link
                className="btn btn-secondary"
                to="/thanh-toan"
                onClick={() => setCartOpen(false)}
              >
                Tiến hành thanh toán
              </Link>
            ) : (
              <Button variant="secondary" disabled>
                Tiến hành thanh toán
              </Button>
            )}
            <small>
              {summary.items.length
                ? 'Sản phẩm chưa chọn sẽ được giữ trong giỏ.'
                : 'Chọn sản phẩm để thanh toán.'}
            </small>
          </div>
        </>
      )}
    </Drawer>
  )
}
function ChatWidget() {
  const { demoSignedIn, requestAuth, userId, profile } = useShop()
  const [open, setOpen] = useState(false)
  const [chats, save] = useAdminData<Chat[]>('badmilux-admin-conversations', conversationSeeds)
  const id = userId === 'customer-demo' ? 'chat-1' : 'customer-' + userId
  const thread = chats.find((c) => c.id === id)
  const messages = thread?.messages ?? []
  const log = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [open, messages.length])
  const send = (value: string, image?: string) => {
    if (!demoSignedIn || !userId) return false
    const answer = /giao|đổi|trả/.test(value.toLowerCase())
      ? 'Bạn có thể tìm thông tin giao hàng và đổi trả ở trang Liên hệ.'
      : /dây|căng|cá nhân/.test(value.toLowerCase())
        ? 'Hãy ghé Racket Studio để chọn mẫu vợt, màu dây và mức căng. Bản xem trước sẽ cập nhật theo lựa chọn của bạn.'
        : 'Khảo sát “Tìm vợt của bạn” sẽ gợi ý từ danh mục theo trình độ, lối chơi và ngân sách. Bạn cũng có thể lọc sản phẩm trong danh mục.'
    const next: Chat = {
      id,
      name: profile.name || profile.email,
      subject: thread?.subject || 'Hỗ trợ mua hàng',
      messages: [...messages, { text: value, own: false, image }],
    }
    if (!image) next.messages.push({ text: answer, own: true, ai: true })
    return save(thread ? chats.map((c) => (c.id === id ? next : c)) : [next, ...chats])
  }
  return (
    <>
      <button className="chat-trigger" onClick={() => setOpen(!open)} aria-label="Trợ lý mua sắm">
        {open ? <X size={22} /> : <MessageCircle size={23} />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.aside
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 15 }}
            className="chat-panel"
          >
            <div>
              <strong>Badmilux Companion</strong>
              <small>Cùng bạn tìm lựa chọn phù hợp</small>
            </div>
            <div ref={log} className="chat-messages" aria-live="polite">
              {!messages.length && (
                <p>
                  Chào bạn! Tôi có thể giúp bạn chọn dụng cụ cầu lông. Bạn muốn tìm vợt, tìm hiểu
                  giao hàng hay cá nhân hóa vợt?
                </p>
              )}
              {messages.map((message, i) => (
                <p key={i} className={message.own ? '' : 'own'}>
                  {message.image && <LookImage src={message.image} alt="Ảnh đính kèm" />}
                  {message.text}
                </p>
              ))}
            </div>
            <div className="chat-links">
              <Link to="/tu-van" onClick={() => setOpen(false)}>
                Tìm vợt
              </Link>
              <Link to="/ca-nhan-hoa" onClick={() => setOpen(false)}>
                Racket Studio
              </Link>
            </div>
            {!demoSignedIn ? (
              <div className="demo-notice">
                <p>Đăng nhập để gửi lời nhắn cho trợ lý.</p>
                <Button onClick={requestAuth}>Đăng nhập để trò chuyện</Button>
              </div>
            ) : (
              <ChatComposer send={send} />
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  )
}
export function StoreLayout() {
  usePromotion()
  const { authRequired, dismissAuth, userId } = useShop()
  const location = useLocation()
  useCartSync(location.pathname)
  const loginUrl = `/dang-nhap?next=${encodeURIComponent(location.pathname + location.search)}`
  return (
    <>
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <Header />
      <main id="main-content">
        <Outlet />
      </main>
      <Footer />
      <CartDrawer />
      <QuickView />
      {!['/dang-nhap', '/dang-ky', '/quen-mat-khau', '/xac-thuc-otp'].includes(
        location.pathname,
      ) && <ChatWidget key={userId ?? 'guest'} />}
      <Modal open={authRequired} onClose={dismissAuth} title="Đăng nhập để tiếp tục">
        <p>Giỏ hàng và hội thoại được gắn với tài khoản của bạn. Vui lòng đăng nhập để tiếp tục.</p>
        <div className="button-row">
          <Link className="btn btn-primary" to={loginUrl} onClick={dismissAuth}>
            Đăng nhập
          </Link>
          <Button variant="secondary" onClick={dismissAuth}>
            Tiếp tục khám phá
          </Button>
        </div>
      </Modal>
    </>
  )
}
export function FilterButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="secondary" className="filter-mobile-button" onClick={onClick}>
      <SlidersHorizontal size={18} /> Bộ lọc
    </Button>
  )
}
