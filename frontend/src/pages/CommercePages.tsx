import { BundlePicker } from '../components/BundlePicker'
import { OrderStatus } from './OrderStatus'
import { AddressFields } from '../components/AddressFields'
import { addressApiEnabled } from '../services/addresses'
import { useAddressBook } from '../stores/addresses'
import { ask, notify } from '../components/feedback'
import { registerCheckout, useCustomerOrders, writeOrder, stages } from './orderFlow'
import type { DemoOrder } from '../types/shop'
import { usePaymentMethods } from '../services/paymentMethods'
import { usePromotion } from '../utils/promotions'
import { CartPrices } from '../components/OfferPrice'
import { CartVariant } from '../components/CartVariant'
import { CartItemCheck, CartSelectAll } from '../components/CartChecks'
import { CartImage, CartQuantity, CartStatus } from '../components/CartControls'
import { api } from '../services/api'
import { cartFailure } from '../services/cart'
import { WorkSummary } from './StudioQueue'
import { refreshCart, useCart } from '../stores/cart'
import { cartApiEnabled } from '../services/cart'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Check, CheckCircle2, MapPin, ShoppingBag, Trash2 } from 'lucide-react'
import { products } from '../mocks/catalog'
import { ProductArt } from '../components/ProductArt'
import { Badge, Breadcrumb, Button, EmptyState, Input } from '../components/ui'
import { cartSummary, useShop } from '../stores/shop'
import { money, shortDate } from '../utils/format'
import { productPath } from '../utils/catalogCards'

export function CartPage() {
  const { cart, totalQuantity, status, removeFromCart } = useCart()
  usePromotion()
  const summary = cartSummary(cart)
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'Giỏ hàng' }]} />
      <div className="page-heading">
        <p className="eyebrow">READY FOR THE COURT</p>
        <h1>Hành trang cho cuộc chơi.</h1>
        <p>{totalQuantity} sản phẩm trong giỏ hàng của bạn.</p>
      </div>
      {status === 'error' || (!cart.length && status !== 'ready') ? (
        <CartStatus />
      ) : !cart.length ? (
        <EmptyState title="Giỏ hàng của bạn đang trống" />
      ) : (
        <div className="cart-layout">
          <div className="cart-lines">
            <CartSelectAll summary={summary} />
            {summary.rows.map((row) => {
              const { line, name, product, warning } = row
              const href = productPath(line.productId, line.variantId)
              return (
                <div className="cart-line" key={line.key}>
                  <CartItemCheck row={row} />
                  <Link className="cart-art" to={href}>
                    <CartImage line={line} product={product} />
                  </Link>
                  <div className="cart-line-info">
                    <span className="eyebrow">{line.sku ?? product?.brand}</span>
                    <h2>
                      <Link to={href}>{name}</Link>
                    </h2>
                    <p>
                      <CartVariant line={line} />
                    </p>
                    {warning && <span className="cart-warning">{warning}</span>}
                    <CartPrices line={line} />
                    {line.minimum != null && !line.designSummary && line.canCheckout && (
                      <BundlePicker racket={line} cart={cart} busy={status !== 'ready'} />
                    )}
                  </div>
                  <div className="cart-line-actions">
                    <CartQuantity line={line} name={name} />
                    <strong>{money(line.lineTotal)}</strong>
                    <button
                      className="text-link remove"
                      disabled={status !== 'ready'}
                      onClick={() => removeFromCart(line.key)}
                    >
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
            <h2>Sản phẩm đã chọn</h2>
            <div className="summary-row">
              <span>Tạm tính</span>
              <strong>{money(summary.subtotal)}</strong>
            </div>
            <div className="summary-row">
              <span>Giao hàng dự kiến</span>
              <span>{money(summary.shipping)}</span>
            </div>
            <div className="summary-row total" aria-live="polite">
              <span>Tổng dự kiến</span>
              <strong>{money(summary.total)}</strong>
            </div>
            {summary.items.length && status === 'ready' ? (
              <Link className="btn btn-primary full-width" to="/thanh-toan">
                <ShoppingBag size={18} /> Thanh toán
              </Link>
            ) : (
              <Button className="full-width" disabled>
                <ShoppingBag size={18} /> Thanh toán
              </Button>
            )}
            <p className="demo-note">
              {summary.items.length
                ? 'Sản phẩm chưa chọn sẽ được giữ trong giỏ.'
                : 'Chọn sản phẩm để thanh toán.'}
            </p>
          </aside>
        </div>
      )}
    </div>
  )
}
export function CheckoutPage() {
  const owner = useShop((state) => state.userId)
  return <CustomerCheckout key={owner} />
}

function CustomerCheckout() {
  const [paymentResult, setPaymentResult] = useState('success')
  const [paymentError, setPaymentError] = useState('')
  const [completedOrderId, setCompletedOrderId] = useState('')
  const { profile, placeDemoOrder } = useShop()
  const { addresses, loading, error, reload } = useAddressBook()
  const { cart, status } = useCart()
  const methods = usePaymentMethods()
  const cardPublished = methods.data?.stripe && !methods.isError
  const [requestedPayment, setPayment] = useState('cod'),
    [selection, setAddressId] = useState<string>()
  const addressId = selection ?? addresses.find((item) => item.isDefault)?.id ?? 'new'
  const payment = cardPublished ? requestedPayment : 'cod'
  const address = addresses.find((item) => item.id === addressId)
  usePromotion()
  const { items, subtotal, shipping, total } = cartSummary(cart)
  const studio = cartApiEnabled && items.some((i) => i.designSummary)
  const [busy, sending] = useState(false)
  const [key] = useState(() => crypto.randomUUID())
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    setPaymentError('')
    if (studio) {
      if (busy) return
      sending(true)
      const data = new FormData(form)
      try {
        const response = await api.post(
          '/studio/checkout',
          {
            key,
            items: items.map((i) => ({ id: i.lineId, quantity: i.quantity, price: i.unitPrice })),
            name: data.get('name'),
            phone: data.get('phone'),
            address: data.get('address'),
            note: data.get('note') ?? '',
          },
          { withCredentials: true, timeout: 20000 },
        )
        setCompletedOrderId(response.data.id)
        void refreshCart()
      } catch (e) {
        setPaymentError(cartFailure(e).message)
        sending(false)
      }
      return
    }
    if (cartApiEnabled || import.meta.env.PROD) {
      setPaymentError('Dịch vụ đặt hàng chưa sẵn sàng. Vui lòng thử lại sau.')
      return
    }
    const freshMethods = requestedPayment === 'card' ? await methods.refetch() : null
    if (freshMethods && (freshMethods.isError || !freshMethods.data?.stripe)) {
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
    const data = new FormData(form),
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
    setCompletedOrderId(id)
  }
  if (completedOrderId) return <Navigate to={`/dat-hang-thanh-cong/${completedOrderId}`} replace />
  if (status === 'error' || (status !== 'ready' && !items.length))
    return (
      <div className="container page-space">
        <CartStatus />
      </div>
    )
  if (cart.length && !items.length) return <Navigate to="/gio-hang" replace />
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
            {loading && <p role="status">Đang tải sổ địa chỉ…</p>}
            {error && (
              <p role="alert">
                {error}{' '}
                <button type="button" className="text-link" onClick={reload}>
                  Tải lại sổ địa chỉ
                </button>
              </p>
            )}
            <div className="address-select">
              {addresses.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={addressId === item.id ? 'selected' : ''}
                  aria-pressed={addressId === item.id}
                  title={[item.detail, item.ward, item.province].filter(Boolean).join(', ')}
                  onClick={() => setAddressId(item.id)}
                >
                  {item.isDefault ? 'Địa chỉ mặc định' : item.name}
                  {!item.isDefault && addresses.some((a) => a.id !== item.id && a.name === item.name)
                    ? ' · ' + item.detail
                    : ''}
                </button>
              ))}
              <button
                type="button"
                className={addressId === 'new' ? 'selected' : ''}
                aria-pressed={addressId === 'new'}
                onClick={() => setAddressId('new')}
              >
                Địa chỉ mới
              </button>
            </div>
            <div
              className="form-grid"
              key={addressId}
              onChangeCapture={() => setAddressId(addressId)}
            >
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
                <AddressFields
                  detail={address?.detail}
                  saved={address}
                  useCodes={addressApiEnabled}
                />
              </div>
              <div className="span-two">
                <Input
                  label="Ghi chú (không bắt buộc)"
                  name="note"
                  maxLength={255}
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
              .filter(([value]) => value === 'cod' || (!studio && cardPublished))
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
            {payment === 'card' && !cartApiEnabled && (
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
            const product = products.find((item) => item.id === line.productId)
            return (
              <div className="checkout-item" key={line.key}>
                <CartImage line={line} product={product} />
                <div>
                  <strong>{line.name ?? product?.name ?? line.productId}</strong>
                  <small>
                    <CartPrices line={line} />
                  </small>
                  <small>
                    <CartVariant line={line} />
                  </small>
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
          {studio && <p>Đơn thiết kế thanh toán khi nhận hàng (COD).</p>}
          {cartApiEnabled && !studio && (
            <p role="status">Chưa kết nối dịch vụ tạo đơn. Sản phẩm vẫn được giữ trong giỏ.</p>
          )}
          <Button
            className="full-width"
            type="submit"
            disabled={busy || (cartApiEnabled && !studio) || status !== 'ready'}
          >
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
  const { orders, loading, failed } = useCustomerOrders(token)
  const order = token ? orders[0] : orders.find((item) => item.id === id)

  if (!order && loading) return <p>Đang tải đơn hàng…</p>
  if (!order && failed) return <p>Không tải được đơn hàng. Vui lòng thử lại.</p>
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
  const { orders, shared, loading, failed, refresh } = useCustomerOrders(token)
  const order = token ? orders[0] : orders.find((item) => item.id === id)
  const record = shared.find((r) => r.id === order?.id)
  if (!order && loading) return <p>Đang tải đơn hàng…</p>
  if (!order && failed) return <p>Không tải được đơn hàng. Vui lòng thử lại.</p>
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
      {order.id.startsWith('BL-RS-') && order.status === 'Đã giao' && (
        <Button
          disabled={order.paymentStatus !== 'Đã thanh toán'}
          onClick={async () => {
            if (!(await ask('Bạn đã nhận đủ sản phẩm?'))) return
            try {
              await api.patch(
                '/studio/orders/' + order.id + '?stage=HOAN_THANH',
                {},
                { withCredentials: true },
              )
              refresh()
            } catch (e) {
              notify(cartFailure(e).message)
            }
          }}
        >
          {order.paymentStatus === 'Đã thanh toán' ? 'Đã nhận hàng' : 'Chờ xác nhận thu COD'}
        </Button>
      )}
      {order.id.startsWith('BL-RS-') &&
        ['Chờ xác nhận', 'Đã xác nhận', 'Đang chuẩn bị'].includes(order.status) && (
          <Button
            onClick={async () => {
              if (!(await ask('Hủy đơn thiết kế này?'))) return
              try {
                await api.patch(
                  '/studio/orders/' + order.id + '?stage=DA_HUY',
                  {},
                  { withCredentials: true },
                )
                refresh()
              } catch (e) {
                notify(cartFailure(e).message)
              }
            }}
          >
            Hủy đơn hàng
          </Button>
        )}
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
                <WorkSummary line={line} />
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
