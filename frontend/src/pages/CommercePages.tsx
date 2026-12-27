import { OrderStatus } from './OrderStatus'
import { AddressFields } from '../components/AddressFields'
import { ask, notify } from '../components/feedback'
import { registerCheckout, useCustomerOrders, writeOrder, stages } from './orderFlow'
import type { DemoOrder } from '../types/shop'
import { useAdminData } from './adminData'
import { cardSetting } from './AdminPaymentMethods'
import { usePromotion } from '../utils/promotions'
import { CartPrices } from '../components/OfferPrice'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, CheckCircle2, MapPin, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { products } from '../mocks/catalog'
import { ProductArt } from '../components/ProductArt'
import { Badge, Breadcrumb, Button, EmptyState, Input } from '../components/ui'
import { priceCart, useShop } from '../stores/shop'
import { money, shortDate } from '../utils/format'

export function CartPage() {
  const { cart, updateQuantity, removeFromCart } = useShop()
  usePromotion()
  const { items, total } = priceCart(cart)
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'Giỏ hàng' }]} />
      <div className="page-heading">
        <p className="eyebrow">READY FOR THE COURT</p>
        <h1>Hành trang cho cuộc chơi.</h1>
        <p>{cart.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm trong giỏ hàng của bạn.</p>
      </div>
      {!cart.length ? (
        <EmptyState title="Giỏ hàng của bạn đang trống" />
      ) : (
        <div className="cart-layout">
          <div className="cart-lines">
            {items.map((line) => {
              const product = products.find((item) => item.id === line.productId)!
              return (
                <div className="cart-line" key={line.key}>
                  <Link className="cart-art" to={`/san-pham/${product.id}`}>
                    <ProductArt product={product} />
                  </Link>
                  <div className="cart-line-info">
                    <span className="eyebrow">{product.brand}</span>
                    <h2>
                      <Link to={`/san-pham/${product.id}`}>{product.name}</Link>
                    </h2>
                    <p>{line.variant}</p>
                    <CartPrices line={line} />
                  </div>
                  <div className="cart-line-actions">
                    <div className="quantity">
                      <button
                        aria-label={`Giảm ${product.name}`}
                        disabled={line.quantity === 1}
                        onClick={() => updateQuantity(line.key, line.quantity - 1)}
                      >
                        <Minus size={15} />
                      </button>
                      <span>{line.quantity}</span>
                      <button
                        aria-label={`Tăng ${product.name}`}
                        onClick={() => updateQuantity(line.key, line.quantity + 1)}
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                    <strong>{money(line.lineTotal)}</strong>
                    <button className="text-link remove" onClick={() => removeFromCart(line.key)}>
                      <Trash2 size={14} /> Xóa
                    </button>
                  </div>
                </div>
              )
            })}
            <Link className="text-link" to="/san-pham">
              Tiếp tục khám phá bộ sưu tập
            </Link>
          </div>
          <aside className="order-summary">
            <h2>Tóm tắt giỏ hàng</h2>
            <div className="summary-row">
              <span>Tạm tính</span>
              <strong>{money(total)}</strong>
            </div>
            <div className="summary-row">
              <span>Giao hàng dự kiến</span>
              <span>{money(total >= 2000000 ? 0 : 30000)}</span>
            </div>
            <div className="summary-row total">
              <span>Tổng dự kiến</span>
              <strong>{money(total + (total >= 2000000 ? 0 : 30000))}</strong>
            </div>
            <Link className="btn btn-primary full-width" to="/thanh-toan">
              <ShoppingBag size={18} /> Thanh toán
            </Link>
            <p className="demo-note">Kiểm tra lựa chọn của bạn trước khi tiếp tục.</p>
          </aside>
        </div>
      )}
    </div>
  )
}
export function CheckoutPage() {
  const [paymentResult, setPaymentResult] = useState('success')
  const [paymentError, setPaymentError] = useState('')
  const { cart, profile, addresses, placeDemoOrder } = useShop(),
    navigate = useNavigate()
  const [cardPublished] = useAdminData(cardSetting, true)
  const [requestedPayment, setPayment] = useState('cod'),
    [addressId, setAddressId] = useState(addresses.find((item) => item.isDefault)?.id ?? 'new')
  const payment = cardPublished ? requestedPayment : 'cod'
  const address = addresses.find((item) => item.id === addressId)
  usePromotion()
  const { items, total: subtotal } = priceCart(cart),
    shipping = subtotal >= 2000000 ? 0 : 30000,
    total = subtotal + shipping
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPaymentError('')
    if (import.meta.env.PROD) {
      setPaymentError('Dịch vụ đặt hàng chưa sẵn sàng. Vui lòng thử lại sau.')
      return
    }
    if (payment === 'card' && localStorage.getItem(cardSetting) === 'false') {
      setPayment('cod')
      setPaymentError('Thẻ đang tạm dừng. Vui lòng xác nhận thanh toán COD.')
      return
    }
    if (payment === 'card' && paymentResult !== 'success') {
      setPaymentError(
        paymentResult === 'cancel'
          ? 'Đã hủy thanh toán. Giỏ hàng được giữ lại.'
          : 'Thanh toán thất bại. Hãy thử lại hoặc chọn phương thức khác.',
      )
      return
    }
    const data = new FormData(event.currentTarget),
      placedAt = new Date(),
      id = `BL-${placedAt.getTime().toString(36).toUpperCase()}`
    const order: DemoOrder = {
      id,
      date: placedAt.toISOString(),
      status: 'Chờ xác nhận',
      total,
      items,
      name: String(data.get('name')),
      address: String(data.get('address')),
      phone: String(data.get('phone')),
      note: String(data.get('note') ?? ''),
      paymentStatus: payment === 'cod' ? 'Chưa thanh toán' : 'Thành công',
      payment: payment === 'cod' ? 'Thanh toán khi nhận hàng' : 'Thẻ ngân hàng',
    }
    try {
      registerCheckout(order)
      placeDemoOrder(order)
    } catch (error) {
      setPaymentError((error as Error).message)
      return
    }
    navigate(`/dat-hang-thanh-cong/${id}`)
  }
  if (!cart.length)
    return (
      <div className="container page-space">
        <EmptyState title="Chọn sản phẩm trước khi thanh toán" />
      </div>
    )
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'Giỏ hàng', to: '/gio-hang' }, { label: 'Thanh toán' }]} />
      <div className="page-heading">
        <p className="eyebrow">ONE STEP CLOSER</p>
        <h1>Hoàn tất lựa chọn của bạn.</h1>
        <p>Kiểm tra thông tin giao hàng và chọn phương thức thanh toán.</p>
      </div>
      <form className="checkout-layout" onSubmit={submit}>
        <div>
          <section className="form-panel">
            <h2>
              <MapPin size={22} /> Thông tin giao hàng
            </h2>
            <div className="address-select">
              {addresses.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={addressId === item.id ? 'selected' : ''}
                  onClick={() => setAddressId(item.id)}
                >
                  {item.isDefault ? 'Địa chỉ mặc định' : item.name}
                </button>
              ))}
              <button
                type="button"
                className={addressId === 'new' ? 'selected' : ''}
                onClick={() => setAddressId('new')}
              >
                Địa chỉ mới
              </button>
            </div>
            <div className="form-grid" key={addressId}>
              <Input
                label="Họ và tên"
                name="name"
                autoComplete="name"
                defaultValue={address?.name ?? profile.name}
                required
              />
              <Input
                label="Số điện thoại"
                name="phone"
                type="tel"
                pattern="[0-9+ ()-]{9,15}"
                defaultValue={address?.phone ?? profile.phone}
                required
              />
              <div className="span-two">
                <AddressFields detail={address?.detail} />
              </div>
              <div className="span-two">
                <Input
                  label="Ghi chú (không bắt buộc)"
                  name="note"
                  placeholder="Lời nhắn cho đơn hàng"
                />
              </div>
            </div>
          </section>
          <section className="form-panel">
            <h2>Phương thức thanh toán</h2>
            {[
              ['cod', 'Thanh toán khi nhận hàng', 'thanh toán bằng tiền mặt'],
              ['card', 'Thẻ ngân hàng · Stripe', 'giao diện, không nhập thông tin thẻ'],
            ]
              .filter(([value]) => value === 'cod' || cardPublished)
              .map(([value, title, description]) => (
                <label
                  className={`payment-option ${payment === value ? 'selected' : ''}`}
                  key={value}
                >
                  <input
                    type="radio"
                    name="payment"
                    value={value}
                    checked={payment === value}
                    onChange={() => setPayment(value)}
                  />
                  <span>
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </span>
                </label>
              ))}
            {payment === 'card' && (
              <div className="demo-card">
                <span>BADMILUX / PAYMENT</span>
                <strong>•••• •••• •••• 0000</strong>
                <small>Thông tin thanh toán sẽ được xác nhận trước khi hoàn tất.</small>
                {import.meta.env.DEV && (
                  <label className="field">
                    <span>Trạng thái thanh toán</span>
                    <select
                      value={paymentResult}
                      onChange={(event) => {
                        setPaymentResult(event.target.value)
                        setPaymentError('')
                      }}
                    >
                      <option value="success">Thành công</option>
                      <option value="failed">Thẻ bị từ chối</option>
                      <option value="cancel">Người dùng hủy</option>
                    </select>
                  </label>
                )}
              </div>
            )}
          </section>
        </div>
        <aside className="order-summary">
          <h2>Lựa chọn của bạn</h2>
          {items.map((line) => {
            const product = products.find((item) => item.id === line.productId)!
            return (
              <div className="checkout-item" key={line.key}>
                <ProductArt product={product} />
                <div>
                  <strong>{product.name}</strong>
                  <small>
                    <CartPrices line={line} />
                  </small>
                  <small>{line.variant}</small>
                </div>
              </div>
            )
          })}
          <div className="summary-row">
            <span>Tạm tính</span>
            <span>{money(subtotal)}</span>
          </div>
          <div className="summary-row">
            <span>Vận chuyển</span>
            <span>{money(shipping)}</span>
          </div>

          <div className="summary-row total">
            <span>Tổng cộng</span>
            <strong>{money(total)}</strong>
          </div>
          <label className="check-field checkout-consent">
            <input type="checkbox" required />
            <span>Tôi đã kiểm tra sản phẩm và thông tin nhận hàng.</span>
          </label>
          <Button className="full-width" type="submit">
            Xác nhận đơn hàng
          </Button>
          {paymentError && (
            <p className="form-error" role="alert">
              {paymentError}
            </p>
          )}
        </aside>
      </form>
    </div>
  )
}
export function OrderSuccessPage() {
  const { id, token } = useParams()
  const { orders } = useCustomerOrders(token)
  const order = token ? orders[0] : orders.find((item) => item.id === id)

  if (!order)
    return (
      <div className="container page-space">
        <EmptyState
          title="Không tìm thấy đơn hàng"
          to="/tai-khoan/don-hang"
          action="Xem lịch sử đơn hàng"
        />
      </div>
    )
  return (
    <div className="container success-page">
      <div className="success-icon">
        <CheckCircle2 size={48} strokeWidth={1.3} />
      </div>
      <p className="eyebrow">READY FOR YOUR NEXT GAME</p>
      <h1>
        Một lựa chọn tuyệt vời.
        <br />
        Một cuộc chơi mới.
      </h1>
      <p>
        Đơn hàng <strong>{order.id}</strong> đã được ghi nhận.
        <br />
        Bạn có thể xem chi tiết và theo dõi trạng thái trong tài khoản.
      </p>
      <div className="success-order">
        <div>
          <span>Tổng giá trị</span>
          <strong>{money(order.total)}</strong>
        </div>
        <div>
          <span>Trạng thái</span>
          <OrderStatus status={order.status} />
        </div>
      </div>
      <div className="button-row">
        <Link className="btn btn-primary" to={`/tai-khoan/don-hang/${order.id}`}>
          Xem đơn hàng
        </Link>
        <Link className="btn btn-secondary" to="/san-pham">
          Tiếp tục khám phá
        </Link>
      </div>
    </div>
  )
}
export function OrderDetailPage() {
  const { id, token } = useParams()
  const { orders, shared } = useCustomerOrders(token)
  const order = token ? orders[0] : orders.find((item) => item.id === id)
  const record = shared.find((r) => r.id === order?.id)
  if (!order)
    return (
      <EmptyState
        title="Không tìm thấy đơn hàng"
        to="/tai-khoan/don-hang"
        action="Về lịch sử đơn hàng"
      />
    )
  return (
    <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">CHI TIẾT ĐƠN HÀNG</p>
          <h1>{order.id}</h1>
          <p>{shortDate(order.date)}</p>
        </div>
        <OrderStatus status={order.status} />
      </div>
      {record && ['Đã giao', 'Chờ xác nhận', 'Đã xác nhận'].includes(record.status) && (
        <Button
          onClick={async () => {
            const delivered = record.status === 'Đã giao'
            if (
              !(await ask(
                delivered ? 'Bạn đã nhận đủ sản phẩm trong đơn này?' : 'Bạn muốn hủy đơn này?',
              ))
            )
              return
            try {
              writeOrder(
                { ...record, status: delivered ? 'Hoàn thành' : 'Đã hủy' },
                record,
                delivered,
              )
              notify(delivered ? 'Đã xác nhận nhận hàng.' : 'Đã hủy đơn hàng.')
            } catch (error) {
              notify((error as Error).message)
            }
          }}
        >
          {record.status === 'Đã giao' ? 'Đã nhận được hàng' : 'Hủy đơn hàng'}
        </Button>
      )}
      {stages.includes(order.status) && (
        <div
          className="order-timeline"
          style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(100px,1fr))' }}
        >
          {stages.map((status, index) => (
            <div key={status} className={index <= stages.indexOf(order.status) ? 'complete' : ''}>
              <span>
                <Check size={14} />
              </span>
              <small>{status}</small>
            </div>
          ))}
        </div>
      )}
      <div className="form-panel">
        <h2>Sản phẩm đã chọn</h2>
        {order.items.map((line) => {
          const product = products.find((item) => item.id === line.productId)!
          return (
            <div className="order-product" key={line.key}>
              <ProductArt product={product} />
              <div>
                <h3>{line.name || product?.name || line.productId}</h3>
                <p>{line.variant}</p>
                <span>Số lượng: {line.quantity}</span>
              </div>
              <strong>
                {money(
                  line.lineTotal ??
                    (line.unitPrice ?? (product?.price ?? 0) + line.extraPrice) * line.quantity,
                )}
              </strong>
            </div>
          )
        })}
        <div className="summary-row total">
          <span>Tổng đơn hàng</span>
          <strong>{money(order.total)}</strong>
        </div>
      </div>
      <div className="two-columns">
        <div className="form-panel">
          <h2>Địa chỉ nhận hàng</h2>
          <strong>{order.name}</strong>
          <p>{order.address}</p>
          {order.phone && <p>{order.phone}</p>}
          {order.note && <p>Ghi chú: {order.note}</p>}
        </div>
        <div className="form-panel">
          <h2>Thanh toán</h2>
          <p>{order.payment}</p>
          {order.paymentStatus && <Badge>{order.paymentStatus}</Badge>}
          <small>Kiểm tra trạng thái thanh toán của đơn hàng.</small>
        </div>
      </div>
    </>
  )
}
