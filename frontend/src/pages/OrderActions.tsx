import { useEffect, useRef, useState, type ReactNode } from 'react'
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
  const [received, setReceived] = useState<Record<number, number>>()
  const reportForm = useRef<HTMLFormElement>(null)
  const reporting = description !== null
  useEffect(() => {
    if (reporting) reportForm.current?.scrollIntoView({ block: 'center' })
  }, [reporting])
  const reported = order.items.some((i) => i.reportedReceived != null)
  const verified = reported && order.items.every((i) => i.verifiedReceived != null)
  const waiting = reported && !verified
  const validPartial =
    !received ||
    (order.items.some((i) => received[i.id] > 0) &&
      order.items.some((i) => received[i.id] < i.quantity))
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
    if (report && (!description?.trim() || !validPartial)) return
    if (cancel && !reason?.trim()) return
    setBusy(true)
    setError('')
    try {
      if (
        action === 'receive' &&
        !(await ask(
          verified
            ? 'Bạn xác nhận đã nhận đúng số lượng cửa hàng xác minh cho đơn ' +
                order.orderCode +
                '?'
            : (order.deliveryReported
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
      else if (report) await reportMissing(order, description!.trim(), received)
      else await confirmReceipt(order)
      if (cancel) setReason(null)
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
            <>
              {order.items.reduce((sum, i) => sum + i.quantity, 0) > 1 && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setReceived(Object.fromEntries(order.items.map((i) => [i.id, i.quantity])))
                    setDescription('')
                    setError('')
                  }}
                >
                  Báo giao thiếu
                </Button>
              )}
              <Button
                variant="secondary"
                className="report-missing"
                disabled={busy}
                onClick={() => {
                  setReceived(undefined)
                  setDescription('')
                  setError('')
                }}
              >
                Chưa nhận hàng
              </Button>
            </>
          )}
        {order.status === 'DA_GIAO' && description === null && (
          <Button
            disabled={busy || waiting || !allowed.includes('HOAN_THANH')}
            onClick={() => update('receive')}
          >
            {verified ? 'Xác nhận số lượng đã nhận' : 'Đã nhận hàng'}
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
      {reported && (
        <div className="receipt-results" role="status">
          <strong>
            {verified ? 'Số lượng cửa hàng đã xác minh' : 'Đã báo cho cửa hàng · Chờ xác minh'}
          </strong>
          {order.items.map((i) => (
            <p key={i.id}>
              {i.name} · {i.sku} {i.designSummary} · Đã nhận{' '}
              {i.verifiedReceived ?? i.reportedReceived}/{i.quantity}
            </p>
          ))}
          {order.deliveryConclusion && <p>Kết luận của cửa hàng · {order.deliveryConclusion}</p>}
          {order.status === 'DA_GIAO' && verified && (
            <p>
              Chỉ xác nhận khi số lượng trên đúng với thực tế. Nếu có sai lệch, hãy liên hệ cửa
              hàng.
            </p>
          )}
        </div>
      )}
      {order.status === 'DA_GIAO' && order.deliveryReported && !reported && (
        <p role="status">
          Đã báo cho cửa hàng rằng bạn chưa nhận được hàng. Nếu đã tìm thấy hàng, bạn có thể xác
          nhận khi đủ điều kiện.
        </p>
      )}
      {reporting && (
        <form
          ref={reportForm}
          className="cancel-order"
          onSubmit={(e) => {
            e.preventDefault()
            void update('report')
          }}
        >
          {received && (
            <>
              <strong>Báo giao thiếu</strong>
              <p>Nhập số lượng đã nhận của từng sản phẩm. Ghi 0 cho món chưa nhận.</p>
              {order.items.map((i) => (
                <label key={i.id} className="receipt-quantity">
                  <span>
                    {i.name} · {i.sku} {i.designSummary}
                  </span>
                  <input
                    type="number"
                    required
                    disabled={busy}
                    min={0}
                    max={i.quantity}
                    value={Number.isNaN(received[i.id]) ? '' : received[i.id]}
                    onChange={(e) => setReceived({ ...received, [i.id]: e.target.valueAsNumber })}
                  />
                  <span>/ {i.quantity}</span>
                </label>
              ))}
              {!validPartial && (
                <p>Chỉ dùng khi nhận một phần đơn. Nếu chưa nhận món nào, chọn “Chưa nhận hàng”.</p>
              )}
            </>
          )}
          <label className="field">
            Mô tả tình trạng giao hàng
            <textarea
              required
              rows={3}
              maxLength={1000}
              disabled={busy}
              value={description}
              placeholder={
                received
                  ? 'Mô tả sản phẩm còn thiếu khi nhận hàng.'
                  : 'Ví dụ, đơn hiển thị đã giao nhưng tôi chưa nhận được kiện hàng.'
              }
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
            <Button type="submit" disabled={busy || !description.trim() || !validPartial}>
              Gửi báo cáo
            </Button>
          </div>
        </form>
      )}
      {order.status === 'DA_GIAO' && !waiting && !allowed.includes('HOAN_THANH') && (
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
            <p>{order.paymentMethod === 'STRIPE' ? 'Sau khi hủy, quản trị sẽ nhận yêu cầu duyệt hoàn tiền về thẻ của bạn.' : 'Khoản đã thanh toán sẽ cần được xử lý hoàn tiền riêng.'}</p>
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
