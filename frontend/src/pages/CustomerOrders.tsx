import { useEffect, useState } from 'react'
import { checkoutError, openStripeCheckout } from '../services/checkout'
import { Link, useSearchParams } from 'react-router-dom'
import { Package, Search } from 'lucide-react'
import { orderStates, orderTime, paymentLabel, useOrders, useOrder } from '../services/orders'
import { money } from '../utils/format'
import { OrderStatus } from './OrderStatus'
import { Button, EmptyState } from '../components/ui'
import { OrderActions } from './OrderActions'
import { OrderFilters } from './OrderFilters'
import './CustomerOrders.css'

const path = '/tai-khoan/don-hang'
const work: Record<string, string> = {
  CHO_CANG: 'Chờ căng dây',
  DANG_CANG: 'Đang căng dây',
  HOAN_THANH: 'Đã hoàn tất dịch vụ',
}

export function OrderCount() {
  const { data } = useOrders(new URLSearchParams({ pageSize: '1' }))
  return <>{data ? String(data.total).padStart(2, '0') : '—'}</>
}

function Failure({ error, reload }: { error: string; reload: () => void }) {
  return (
    <p role="alert">
      {error}{' '}
      <button className="text-link" onClick={reload}>
        Thử lại
      </button>
    </p>
  )
}

export function CustomerOrders() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const q = params.get('q')?.trim().slice(0, 150) ?? ''
  const page = Math.min(1000000, Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1))
  const query = new URLSearchParams({ page: String(page), pageSize: '8' })
  if (Object.hasOwn(orderStates, status)) query.set('status', status)
  if (q) query.set('q', q)
  const { data, error, reload } = useOrders(query)
  function change(key: string, value: string) {
    const next = new URLSearchParams(query)
    next.delete('pageSize')
    next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
  }
  const pages = data ? Math.ceil(data.total / data.pageSize) : 0
  return (
    <section className="customer-orders">
      <div className="page-heading">
        <p className="eyebrow">LỊCH SỬ MUA HÀNG</p>
        <h1>Đơn hàng của tôi</h1>
      </div>
      <form
        className="order-search"
        onSubmit={(e) => {
          e.preventDefault()
          change('q', String(new FormData(e.currentTarget).get('q') ?? '').trim())
        }}
      >
        <input
          type="search"
          key={q}
          name="q"
          maxLength={150}
          defaultValue={q}
          aria-label="Tìm đơn hàng"
          placeholder="Mã đơn, người nhận hoặc số điện thoại"
        />
        <Button type="submit">
          <Search size={17} />
          Tìm
        </Button>
      </form>
      <OrderFilters
        active={query.get('status') ?? ''}
        filter={(value) => change('status', value)}
        options={[
          { value: '', label: 'Tất cả' },
          ...Object.entries(orderStates).map(([value, label]) => ({ value, label })),
        ]}
      />
      {error ? (
        <Failure error={error} reload={reload} />
      ) : !data ? (
        <p role="status">Đang tải đơn hàng…</p>
      ) : (
        <>
          <div className="order-results">
            <span role="status">{data.total} đơn hàng</span>
            {(q || status || page > 1) && (
              <button className="text-link" onClick={() => setParams({})}>
                Xem tất cả
              </button>
            )}
          </div>
          {!data.items.length && (
            <EmptyState
              title={
                q || status || page > 1 ? 'Không tìm thấy đơn hàng phù hợp' : 'Bạn chưa có đơn hàng'
              }
            />
          )}
          {data.items.map((o) => (
            <article className="order-card" key={o.id}>
              <div className="order-card-top">
                <div>
                  <strong>{o.orderCode}</strong>
                  {o.orderType === 'QUA_TANG' && <small>Đơn quà tặng</small>}
                  <small>{orderTime(o.createdAt)}</small>
                </div>
                <OrderStatus status={orderStates[o.status] ?? o.status} />
              </div>
              {o.items.map((item) => (
                <div className="order-card-content" key={item.id}>
                  {item.image ? (
                    <img src={item.image} alt="" loading="lazy" />
                  ) : (
                    <Package size={32} />
                  )}
                  <div>
                    <h3>{item.name}</h3>
                    <p>
                      {item.label || item.sku} · SL {item.quantity}
                    </p>
                    {item.designSummary && <p>Racket Studio</p>}
                  </div>
                  <strong>{money(item.lineTotal)}</strong>
                </div>
              ))}
              <div className="order-results">
                <span>{paymentLabel(o)}</span>
                <strong>Tổng cộng {money(o.total)}</strong>
              </div>
              <OrderActions order={o} reload={reload}>
                <Link
                  className="text-link"
                  to={path + '/' + o.id}
                  state={{ back: path + '?' + params.toString() }}
                >
                  Xem chi tiết đơn hàng
                </Link>
              </OrderActions>
            </article>
          ))}
          {pages > 1 && (
            <nav className="order-results" aria-label="Phân trang đơn hàng">
              <Button
                variant="secondary"
                disabled={page <= 1}
                onClick={() => change('page', String(page - 1))}
              >
                Trước
              </Button>
              <span>
                Trang {page} / {pages}
              </span>
              <Button
                variant="secondary"
                disabled={page >= pages}
                onClick={() => change('page', String(page + 1))}
              >
                Sau
              </Button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}

export function CustomerDetail({ id, back }: { id: string; back?: string }) {
  const { data: o, error, reload } = useOrder(id)
  const [params] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const awaitingWebhook = params.get('stripe') === 'return' && o?.status === 'CHO_THANH_TOAN'
  useEffect(() => {
    if (!awaitingWebhook) return
    let attempts = 0
    const timer = window.setInterval(() => {
      reload()
      if (++attempts >= 10) window.clearInterval(timer)
    }, 3000)
    return () => window.clearInterval(timer)
  }, [awaitingWebhook, reload, id])
  async function pay(orderId: number) {
    setBusy(true)
    setFailure('')
    try {
      await openStripeCheckout(orderId)
    } catch (err) {
      setFailure(checkoutError(err))
      setBusy(false)
    }
  }
  const link = (
    <Link to={back?.startsWith(path + '?') ? back : path} className="text-link">
      ← Đơn hàng của tôi
    </Link>
  )
  if (error)
    return (
      <>
        {link}
        <Failure error={error} reload={reload} />
      </>
    )
  if (o === null)
    return (
      <>
        {link}
        <p>Không tìm thấy đơn hàng.</p>
      </>
    )
  if (!o) return <p role="status">Đang tải chi tiết đơn…</p>
  return (
    <section className="customer-orders">
      {link}
      <div className="section-heading">
        <div>
          <p className="eyebrow">CHI TIẾT ĐƠN HÀNG</p>
          <h1>{o.orderCode}</h1>
          <p>{orderTime(o.createdAt)}</p>
        </div>
        <OrderStatus status={orderStates[o.status] ?? o.status} />
      </div>
      <OrderActions key={o.id} order={o} reload={reload} />
      <div className="form-panel">
        <h2>Sản phẩm đã chọn</h2>
        {o.items.map((i) => (
          <div className="order-product" key={i.id}>
            {i.image ? <img src={i.image} alt="" /> : <Package size={36} />}
            <div>
              <h3>{i.name}</h3>
              <p>{[i.sku, i.label].filter(Boolean).join(' · ')}</p>
              {i.designSummary && <p>{i.designSummary}</p>}
              {i.workStatus && <p>{work[i.workStatus] ?? i.workStatus}</p>}
              <span>
                {money(i.unitPrice)} × {i.quantity}
              </span>
              {!!i.giftQuantity && <p>Quà tặng · {i.giftQuantity} sản phẩm</p>}
              {i.discount > 0 && <p>Giảm {money(i.discount)}</p>}
            </div>
            <strong>{money(i.lineTotal)}</strong>
          </div>
        ))}
        {o.discount > 0 && (
          <div className="summary-row">
            <span>Giảm giá</span>
            <span>−{money(o.discount)}</span>
          </div>
        )}
        {o.shipping > 0 && (
          <div className="summary-row">
            <span>Vận chuyển</span>
            <span>{money(o.shipping)}</span>
          </div>
        )}
        <div className="summary-row total">
          <span>Tổng đơn hàng</span>
          <strong>{money(o.total)}</strong>
        </div>
      </div>
      <div className="two-columns">
        <div className="form-panel">
          <h2>Thông tin nhận hàng</h2>
          <strong>{o.name}</strong>
          <p>{o.phone}</p>
          <p>{o.email}</p>
          <p>{o.address}</p>
          {o.note && <p>Ghi chú: {o.note}</p>}
        </div>
        <div className="form-panel">
          <h2>Thanh toán</h2>
          <p>{paymentLabel(o)}</p>
          {o.paymentMethod === 'STRIPE' && o.status === 'CHO_THANH_TOAN' && (
            <>
              {params.get('stripe') === 'return' && <p>Đang chờ xác nhận từ Stripe.</p>}
              {params.get('stripe') === 'retry' && <p>Đã lưu đơn. Bạn có thể mở lại trang thanh toán.</p>}
              <Button disabled={busy} onClick={() => pay(o.id)}>Tiếp tục thanh toán thẻ</Button>
              <button type="button" className="text-link" onClick={reload}>Cập nhật trạng thái</button>
              {failure && <p role="alert">{failure}</p>}
            </>
          )}
        </div>
      </div>
      <div className="form-panel">
        <h2>Lịch sử trạng thái</h2>
        {o.history.length ? (
          <ol className="status-history">
            {o.history.map((h) => (
              <li key={h.id}>
                <strong>{orderStates[h.status] ?? h.status}</strong>
                <time dateTime={h.changedAt}>{orderTime(h.changedAt)}</time>
              </li>
            ))}
          </ol>
        ) : (
          <p>Chưa có lịch sử trạng thái.</p>
        )}
      </div>
    </section>
  )
}
