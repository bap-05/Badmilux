import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { RotateCcw } from 'lucide-react'
import { Button } from '../components/ui'
import { ask, notify } from '../components/feedback'
import {
  cancelOrder,
  confirmReceipt,
  reportMissing,
  type ListedOrder,
  type ReorderResult,
} from '../services/orders'
import { reorderToCart, useCartSaving } from '../stores/cart'
import { useShop } from '../stores/shop'

export function OrderActions({
  order,
  reload,
  children,
}: {
  order: ListedOrder
  reload: () => void
  children?: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState<string | null>(null)
  const [description, setDescription] = useState<string | null>(null)
  const [result, setResult] = useState<ReorderResult>()
  const [error, setError] = useState('')
  const [requestKey, setRequestKey] = useState<string | null>(null)
  const saving = useCartSaving()
  const owner = useShop((s) => s.userId)
  const allowed = order.allowedActions ?? []
  const added = result && (result.replayed || result.added.length > 0)
  async function buyAgain() {
    if (busy || saving || added) return
    setBusy(true)
    setError('')
    setResult(undefined)
    try {
      // Reuse this key after a lost response to avoid adding the same items twice.
      const key = requestKey ?? crypto.randomUUID()
      setRequestKey(key)
      const response = await reorderToCart(order.id, key)
      if (response) {
        setResult(response)
        setRequestKey(null)
      } else setError('Chưa xác nhận được kết quả mua lại. Kiểm tra giỏ hàng trước khi thử lại.')
    } finally {
      setBusy(false)
    }
  }
  async function update(action: 'cancel' | 'receive' | 'report') {
    if (busy) return
    const cancel = action === 'cancel'
    const report = action === 'report'
    if (report && !description?.trim()) return
    if (cancel && !reason?.trim()) return
    setBusy(true)
    setError('')
    try {
      if (
        action === 'receive' &&
        !(await ask(
          (order.deliveryReported
            ? 'Bạn đã tìm thấy và nhận đủ sản phẩm của đơn '
            : 'Bạn đã nhận đủ sản phẩm của đơn ') +
            order.orderCode +
            '?',
          'Xác nhận đã nhận hàng',
        ))
      )
        return
      if (useShop.getState().userId !== owner) return
      if (cancel) await cancelOrder(order, reason!.trim())
      else if (report) await reportMissing(order, description!.trim())
      else await confirmReceipt(order)
      notify(
        report
          ? 'Đã gửi báo cáo cho cửa hàng.'
          : cancel
            ? 'Đã hủy đơn hàng.'
            : 'Đã xác nhận nhận hàng.',
      )
      reload()
    } catch (e) {
      const response = isAxiosError(e) ? e.response : undefined
      if (response?.status === 409 || response?.status === 404) {
        notify('Đơn hàng đã thay đổi hoặc không còn khả dụng. Vui lòng kiểm tra lại.')
        reload()
      } else {
        const detail = response?.data?.detail
        setError(
          typeof detail === 'string'
            ? detail
            : 'Chưa xác nhận được kết quả. Vui lòng tải lại đơn hàng.',
        )
      }
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="customer-actions">
      <div className="customer-buttons">
        {children}
        {allowed.some((action) =>
          ['REQUEST_RETURN', 'TRACK_RETURN', 'RESUBMIT_RETURN'].includes(action),
        ) && (
          <Link
            className="btn btn-secondary return-link"
            to={'/tai-khoan/don-hang/' + order.id + '/tra-hang'}
          >
            {allowed.includes('TRACK_RETURN')
              ? 'Theo dõi trả hàng'
              : allowed.includes('RESUBMIT_RETURN')
                ? 'Gửi lại yêu cầu'
                : 'Trả hàng'}
          </Link>
        )}
        {allowed.includes('DA_HUY') && reason === null && (
          <Button disabled={busy} variant="secondary" onClick={() => setReason('')}>
            Hủy đơn hàng
          </Button>
        )}
        {order.status === 'DA_GIAO' &&
          description === null &&
          !order.deliveryReported &&
          allowed.includes('REPORT_MISSING') && (
            <Button
              variant="secondary"
              className="report-missing"
              disabled={busy}
              onClick={() => {
                setDescription('')
                setError('')
              }}
            >
              Chưa nhận hàng
            </Button>
          )}
        {order.status === 'DA_GIAO' && description === null && (
          <Button
            disabled={busy || !allowed.includes('HOAN_THANH')}
            onClick={() => update('receive')}
          >
            Đã nhận hàng
          </Button>
        )}
        {reason === null &&
          order.status === 'HOAN_THANH' &&
          allowed.includes('REORDER') &&
          !added && (
            <Button
              className="order-buy-again"
              variant="primary"
              disabled={busy || saving}
              onClick={buyAgain}
            >
              <RotateCcw size={17} aria-hidden="true" />
              Mua lại
            </Button>
          )}
        {(added || (requestKey && !busy)) && (
          <Link className="btn btn-primary" to="/gio-hang">
            Xem giỏ hàng
          </Link>
        )}
      </div>
      {order.status === 'DA_GIAO' && order.deliveryReported && (
        <p role="status">
          Đã báo cho cửa hàng rằng bạn chưa nhận được hàng. Nếu đã tìm thấy hàng, bạn có thể xác
          nhận khi đủ điều kiện.
        </p>
      )}
      {description !== null && (
        <form
          className="cancel-order"
          onSubmit={(e) => {
            e.preventDefault()
            void update('report')
          }}
        >
          <label className="field">
            Mô tả tình trạng giao hàng
            <textarea
              required
              rows={3}
              maxLength={1000}
              disabled={busy}
              value={description}
              placeholder="Ví dụ, đơn hiển thị đã giao nhưng tôi chưa nhận được kiện hàng."
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="customer-buttons">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setDescription(null)
                setError('')
              }}
            >
              Quay lại
            </Button>
            <Button type="submit" disabled={busy || !description.trim()}>
              Gửi báo cáo
            </Button>
          </div>
        </form>
      )}
      {order.status === 'DA_GIAO' && !allowed.includes('HOAN_THANH') && (
        <p>Đang chờ xác nhận thanh toán để hoàn tất đơn hàng.</p>
      )}
      {reason !== null && (
        <form
          className="cancel-order"
          onSubmit={(e) => {
            e.preventDefault()
            void update('cancel')
          }}
        >
          <label className="field">
            Lý do hủy đơn
            <textarea
              required
              maxLength={255}
              rows={2}
              value={reason}
              disabled={busy}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {order.paymentStatus === 'THANH_CONG' && (
            <p>Khoản đã thanh toán sẽ cần được xử lý hoàn tiền riêng.</p>
          )}
          <div className="customer-buttons">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setReason(null)
                setError('')
              }}
            >
              Giữ đơn
            </Button>
            <Button type="submit" disabled={busy || !reason.trim()}>
              Xác nhận hủy đơn
            </Button>
          </div>
        </form>
      )}
      {busy && <p role="status">Đang xử lý…</p>}
      {error && <p role="alert">{error}</p>}
      {result && (
        <div role="status">
          {result.replayed ? (
            <p>Yêu cầu này đã được xử lý. Số lượng không tăng thêm.</p>
          ) : added ? (
            <p>
              Đã thêm {result.added.length} dòng sản phẩm vào giỏ theo giá hiện tại. Hãy kiểm tra
              giỏ trước khi đặt hàng.
            </p>
          ) : (
            <p>Chưa thêm được sản phẩm nào.</p>
          )}
          {result.issues.map((i) => (
            <p key={i.orderItemId}>
              {i.name} ({i.sku}) · {i.message}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
