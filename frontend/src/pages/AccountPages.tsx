import {logout} from '../services/auth'
import { OrderStatus } from './OrderStatus'
import { AddressFields } from '../components/AddressFields'
import { useCustomerOrders, labelStatus, states } from './orderFlow'
import './OrderFilters.css'
import { useLayoutEffect, useRef, useState, type FormEvent, type ChangeEvent } from 'react'
import { Link, NavLink, Outlet, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Plus,
  Trash2,
  UserRound,
  ArrowUpRight,
  ArrowRight,
  ShieldCheck,
  Camera,
} from 'lucide-react'
import { Badge, Breadcrumb, Button, EmptyState, Input, Modal } from '../components/ui'
import { useShop } from '../stores/shop'
import { money, shortDate } from '../utils/format'
import type { Address } from '../types/shop'
export function AccountLayout() {
  const { profile, demoSignedIn, role } = useShop()
  return (
    <div className="container page-space account-page">
      <Breadcrumb items={[{ label: 'Tài khoản' }]} />
      <div className="account-layout">
        <aside className="account-sidebar">
          <div className="account-identity">
          <div className="avatar">{profile.avatar ? <img src={profile.avatar} alt="" /> : profile.name.slice(0, 1)}</div>
          <h2>{profile.name}</h2>
          <p>{demoSignedIn ? "Tài khoản" : "Xem trước tài khoản"}</p>
          <span className="account-identity-label">BADMILUX / COURT CLUB</span>
          </div>
          <span className="account-nav-label">KHÔNG GIAN CỦA BẠN</span>
          <nav>
            {role === 'admin' && <Link to="/admin"><LayoutDashboard size={18} /> Vào trang quản trị</Link>}
            <NavLink to="/tai-khoan" end>
              <UserRound size={18} /> Thông tin cá nhân
            </NavLink>
            <NavLink to="/tai-khoan/dia-chi">
              <MapPin size={18} /> Sổ địa chỉ
            </NavLink>
            <NavLink to="/tai-khoan/don-hang">
              <Package size={18} /> Đơn hàng của tôi
            </NavLink>
            <NavLink to="/tai-khoan/yeu-thich">
              <Heart size={18} /> Sản phẩm yêu thích
            </NavLink>
            <button
              onClick={() => {
                void import('../services/auth')
                  .then(({ authService }) => authService.logout())
                  .then(() => {
                    signIn(false)
                    notify('Đã đăng xuất.')
                  })
                  .catch(() => notify('Không thể đăng xuất. Vui lòng thử lại.'))
              }}
            >
              <LogOut size={18} /> Thoát phiên
            </button>
          </nav>
        </aside>
        <div className="account-content">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
export function ProfilePage() {
  const { profile, saveProfile, setAvatar, addresses, favorites } = useShop()
  const {orders}=useCustomerOrders()
  const [avatarError, setAvatarError] = useState('')
  const changeAvatar = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setAvatarError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAvatarError('Vui lòng chọn ảnh JPG, PNG hoặc WebP.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Ảnh phải nhỏ hơn 5 MB.')
      return
    }
    const owner = useShop.getState().userId
    const objectUrl = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = objectUrl
      await image.decode()
      const canvas = document.createElement('canvas')
      const side = Math.min(image.naturalWidth, image.naturalHeight)
      canvas.width = canvas.height = 256
      const context = canvas.getContext('2d')
      if (!context || !side) throw new Error('Invalid image')
      context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256)
      if (owner && owner === useShop.getState().userId) setAvatar(canvas.toDataURL('image/jpeg', 0.82))
    } catch {
      setAvatarError('Không thể mở ảnh này. Vui lòng chọn ảnh khác.')
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    saveProfile({
      name: String(data.get('name')),
      email: String(data.get('email')),
      phone: String(data.get('phone')),
    })
  }
  return (
    <>
      <div className="profile-welcome">
        <div className="profile-welcome-copy"><p className="eyebrow">YOUR COURT IDENTITY / 01</p>
        <h1>Chào bạn, <span>{profile.name.split(' ').filter(Boolean).slice(-1)[0] || 'người chơi'}.</span></h1>
        <p>Không gian của riêng bạn, sẵn sàng cho những cuộc chơi tiếp theo.</p></div>
        <div className="profile-welcome-mark" aria-hidden="true"><span>YOUR GAME.<br />YOUR WAY.</span><ArrowUpRight size={28} /></div>
      </div>
      <div className="profile-shortcuts" aria-label="Truy cập nhanh">
        <Link to="/tai-khoan/don-hang"><span className="profile-shortcut-icon"><Package size={20} /></span><span><small>HÀNH TRÌNH CỦA BẠN</small><strong>Đơn hàng <span>{orders.length.toString().padStart(2, '0')}</span></strong></span><ArrowUpRight size={17} /></Link>
        <Link to="/tai-khoan/dia-chi"><span className="profile-shortcut-icon"><MapPin size={20} /></span><span><small>GIAO ĐẾN BẠN</small><strong>Địa chỉ <span>{addresses.length.toString().padStart(2, '0')}</span></strong></span><ArrowUpRight size={17} /></Link>
        <Link to="/tai-khoan/yeu-thich"><span className="profile-shortcut-icon"><Heart size={20} /></span><span><small>DANH SÁCH CỦA BẠN</small><strong>Yêu thích <span>{favorites.length.toString().padStart(2, '0')}</span></strong></span><ArrowUpRight size={17} /></Link>
      </div>
      <form className="form-panel profile-form" onSubmit={submit}>
        <div className="profile-form-heading"><div><p className="eyebrow">THE DETAILS</p><h2>Thông tin cá nhân<span>.</span></h2><p>Cập nhật thông tin để Badmilux hiểu bạn hơn.</p></div><div className="profile-form-symbol"><UserRound size={21} /></div></div>
        <div className="avatar-editor">
          <div className="avatar avatar-preview">{profile.avatar ? <img src={profile.avatar} alt="Ảnh đại diện hiện tại" /> : profile.name.slice(0, 1)}</div>
          <div className="avatar-editor-content"><strong>Ảnh đại diện</strong><p>JPG, PNG hoặc WebP · Tối đa 5 MB</p><div className="avatar-editor-actions"><label className="avatar-upload"><Camera size={15} /> Chọn ảnh<input type="file" accept="image/jpeg,image/png,image/webp" onChange={changeAvatar} aria-label="Chọn ảnh đại diện" /></label>{profile.avatar && <button type="button" onClick={() => { setAvatarError(''); setAvatar(undefined) }}>Xóa ảnh</button>}</div>{avatarError && <p className="form-error" role="alert">{avatarError}</p>}</div>
        </div>
        <Input label="Họ và tên" name="name" defaultValue={profile.name} required />
        <Input label="Email" type="email" name="email" defaultValue={profile.email} required />
        <Input
          label="Số điện thoại"
          type="tel"
          pattern="[0-9+ ()-]{9,15}"
          name="phone"
          defaultValue={profile.phone}
          required
        />
        <div className="profile-form-footer"><span><ShieldCheck size={16} /> Thông tin của bạn</span><Button type="submit">Lưu thay đổi <ArrowRight size={17} /></Button></div>
      </form>
    </>
  )
}
export function AddressesPage() {
  const { addresses, saveAddress, removeAddress } = useShop(),
    [editing, setEditing] = useState<Address | null>(null),
    [open, setOpen] = useState(false),
    [deleting, setDeleting] = useState<string | null>(null)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    saveAddress({
      id: editing?.id ?? `address-${Date.now()}`,
      name: String(data.get('name')),
      phone: String(data.get('phone')),
      detail: String(data.get('detail')),
      isDefault: data.get('default') === 'on' || addresses.length === 0,
    })
    setOpen(false)
  }
  return (
    <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">DELIVER TO YOUR DOOR</p>
          <h1>Sổ địa chỉ.</h1>
        </div>
        <Button
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          <Plus size={18} /> Thêm địa chỉ
        </Button>
      </div>
      <div className="address-grid">
        {addresses.map((address) => (
          <article className="address-card" key={address.id}>
            <div>
              <h3>{address.name}</h3>
              {address.isDefault && <Badge>Mặc định</Badge>}
            </div>
            <p>{address.phone}</p>
            <p>{address.detail}</p>
            <div>
              <button
                onClick={() => {
                  setEditing(address)
                  setOpen(true)
                }}
              >
                <Pencil size={16} /> Chỉnh sửa
              </button>
              <button onClick={() => setDeleting(address.id)}>
                <Trash2 size={16} /> Xóa
              </button>
            </div>
          </article>
        ))}
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Chỉnh sửa địa chỉ' : "Thêm địa chỉ"}
      >
        <form className="stack-form" onSubmit={submit} key={editing?.id ?? 'new'}>
          <Input label="Tên người nhận" name="name" defaultValue={editing?.name} required />
          <Input
            label="Số điện thoại"
            name="phone"
            type="tel"
            pattern="[0-9+ ()-]{9,15}"
            defaultValue={editing?.phone}
            required
          />
          <AddressFields key={editing?.id || "new"} name="detail" detail={editing?.detail}/>
          <label className="check-field">
            <input type="checkbox" name="default" defaultChecked={editing?.isDefault} />
            <span>Đặt làm địa chỉ mặc định</span>
          </label>
          <Button type="submit">Lưu địa chỉ</Button>
        </form>
      </Modal>
      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Xóa địa chỉ?">
        <p>Bạn có chắc muốn xóa địa chỉ này?</p>
        <div className="button-row">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Giữ lại
          </Button>
          <Button
            onClick={() => {
              if (deleting) removeAddress(deleting)
              setDeleting(null)
            }}
          >
            Xóa địa chỉ
          </Button>
        </div>
      </Modal>
    </>
  )
}
export function OrdersPage() {
  const { orders } = useCustomerOrders()
  const [params, setParams] = useSearchParams()
  const active = states.find((status) => status === params.get('status')) || ''
  const visible = active ? orders.filter((order) => order.status === active) : orders
  const strip = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  useLayoutEffect(() => {
    const list = strip.current!
    const update = () => {
      setEdges({
        left: list.scrollLeft > 1,
        right: list.scrollLeft + list.clientWidth < list.scrollWidth - 1,
      })
    }
    const reveal = () => {
      const selected = list.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!
      if (selected.offsetLeft < list.scrollLeft)
        list.scrollLeft = selected.offsetLeft
      else if (selected.offsetLeft + selected.offsetWidth > list.scrollLeft + list.clientWidth)
        list.scrollLeft = selected.offsetLeft + selected.offsetWidth - list.clientWidth
      update()
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(list)
    list.addEventListener('scroll', update)
    reveal()
    return () => {
      observer.disconnect()
      list.removeEventListener('scroll', update)
    }
  }, [active, orders.length])

  function filter(status: string) {
    const next = new URLSearchParams(params)
    if (status) next.set('status', status)
    else next.delete('status')
    setParams(next, { replace: true, preventScrollReset: true })
  }
  return (
    <>
      <div className="page-heading">
        <p className="eyebrow">YOUR GAME JOURNEY</p>
        <h1>Những lựa chọn đã qua.</h1>
        <p>Theo dõi các đơn hàng của bạn.</p>
      </div>
      <div className="order-filters" role="group" aria-label="Lọc theo trạng thái đơn hàng">
        <button type="button" className="order-scroll" disabled={!edges.left}
          aria-label="Xem trạng thái trước" onClick={() => strip.current?.scrollBy({ left: -260 })}>
          <ChevronLeft size={18} />
        </button>
        <div className="order-filter-strip" ref={strip}>
          {['', ...states].map((status) => {
            const count = status ? orders.filter((order) => order.status === status).length : orders.length
            return (
              <button type="button" key={status} data-order-status={status || undefined} aria-pressed={active === status}
                onClick={() => filter(status)}>
                {status || 'Tất cả'}
                {count > 0 && <span>{count}</span>}
              </button>
            )
          })}
        </div>
        <button type="button" className="order-scroll" disabled={!edges.right}
          aria-label="Xem trạng thái tiếp theo" onClick={() => strip.current?.scrollBy({ left: 260 })}>
          <ChevronRight size={18} />
        </button>
      </div>
      {visible.length ? (
        visible.map((order) => (
          <article className="order-card" key={order.id}>
            <div className="order-card-top">
              <div>
                <strong>{order.id}</strong>
                <small>{shortDate(order.date)}</small>
              </div>
              <OrderStatus status={order.status} />
            </div>
            <div className="order-card-content">
              <Package size={32} strokeWidth={1.2} />
              <div>
                <h3>{order.items.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm</h3>
                <p>{order.payment}</p>
              </div>
              <strong>{money(order.total)}</strong>
            </div>
            <Link className="text-link" to={`/tai-khoan/don-hang/${order.id}`}>
              Xem chi tiết đơn hàng
            </Link>
          </article>
        ))
      ) : active ? (
        <div className="order-filter-empty" role="status">
          <Package size={36} strokeWidth={1.4} />
          <p>Chưa có đơn hàng ở trạng thái “{labelStatus(active)}”.</p>
          <button className="text-link" onClick={() => filter('')}>Xem tất cả đơn hàng</button>
        </div>
      ) : (
        <EmptyState title="Bạn chưa có đơn hàng" />
      )}
    </>
  )
}
export function ContactPage() {
  const [params] = useSearchParams(),
    [sent, setSent] = useState(false),
    topic = params.get('topic')
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'Liên hệ' }]} />
      <div className="page-heading">
        <p className="eyebrow">ALWAYS IN YOUR CORNER</p>
        <h1>Cùng bạn, trong mọi cuộc chơi.</h1>
        <p>Một câu hỏi nhỏ cũng xứng đáng được lắng nghe.</p>
      </div>
      <div className="contact-layout">
        <div>
          <h2>Chúng tôi có thể giúp gì?</h2>
          <p>
            Chọn chủ đề bạn quan tâm hoặc để lại lời nhắn cho Badmilux.
          </p>
          <div className="faq-list">
            {[
              {
                id: 'giao-hang',
                title: 'Giao hàng & đổi trả',
                body: "Phí vận chuyển được hiển thị khi thanh toán. Liên hệ Badmilux để được hướng dẫn về giao hàng và đổi trả.",
              },
              {
                id: 'bao-hanh',
                title: 'Chính sách bảo hành',
                body: 'Điều kiện bảo hành phụ thuộc vào sản phẩm và thương hiệu. Vui lòng liên hệ để được tư vấn trước khi mua.',
              },
              {
                id: 'bao-mat',
                title: 'Quyền riêng tư của bạn',
                body: "Giỏ hàng, yêu thích, địa chỉ và hồ sơ được lưu bằng LocalStorage trên thiết bị. Không có dữ liệu được gửi đến máy chủ. Bạn có thể xóa dữ liệu website trong trình duyệt để đặt lại.",
              },
              {
                id: 'tu-van',
                title: 'Tôi nên chọn vợt như thế nào?',
                body: 'Bắt đầu với trình độ, lối chơi, lực cổ tay và ngân sách của bạn. Khảo sát chọn vợt sử dụng các quy tắc đơn giản để đề xuất từ danh mục.',
              },
            ].map((item) => (
              <details key={item.id} open={topic === item.id ? true : undefined}>
                <summary>{item.title}</summary>
                <p>{item.body}</p>
              </details>
            ))}
          </div>
          <Link className="btn btn-secondary" to="/tu-van">
            Khám phá tư vấn chọn vợt
          </Link>
        </div>
        <div className="form-panel">
          {sent ? (
            <div className="empty-state">
              <CheckCircle2 size={44} />
              <h2>Đã ghi nhận lời nhắn.</h2>
              <p>Bạn có thể tiếp tục khám phá bộ sưu tập trong lúc chờ phản hồi.</p>
              <Button onClick={() => setSent(false)}>Viết lời nhắn khác</Button>
            </div>
          ) : (
            <form
              className="stack-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (import.meta.env.PROD) { useShop.getState().notify('Dịch vụ liên hệ chưa sẵn sàng. Vui lòng thử lại sau.'); return }
                setSent(true)
              }}
            >
              <h2>Gửi lời nhắn</h2>
              <Input label="Tên của bạn" required />
              <Input label="Email" type="email" required />
              <label className="field">
                <span>Lời nhắn</span>
                <textarea rows={5} minLength={10} required placeholder="Bạn cần hỗ trợ điều gì?" />
              </label>
              <Button type="submit">Gửi lời nhắn</Button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
