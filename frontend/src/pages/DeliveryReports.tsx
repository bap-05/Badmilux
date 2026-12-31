import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { orderTime } from '../services/orders'
import { message, send, useReturnData, type Product } from '../services/returns'
import { useShop } from '../stores/shop'
import './Returns.css'

type Report = {
  orderId: number
  orderCode: string
  version: number
  description: string
  createdAt: string
  items: (Product & { reported: number })[]
}

function Verification({ report, saved }: { report: Report; saved: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const conclusion = String(form.get('conclusion')).trim()
    const items = report.items.map(({ orderItemId }) => ({
      orderItemId,
      received: Number(form.get('received' + orderItemId)),
    }))
    if (!items.some((i) => i.received > 0)) {
      setError('Khách chưa nhận món nào. Giữ báo cáo mở để tiếp tục xử lý giao hàng.')
      return
    }
    if (!conclusion) {
      setError('Cần ghi rõ kết luận cho khách.')
      return
    }
    if (
      !window.confirm(
        'Gửi kết quả cho khách xác nhận đơn ' +
          report.orderCode +
          '? Sau khi gửi, bạn không thể sửa số lượng.',
      )
    )
      return
    setBusy(true)
    setError('')
    try {
      await send('/admin/orders/' + report.orderId + '/verify-delivery', {
        version: report.version,
        items,
        conclusion,
      })
      saved()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <div className="rt-row">
        <h2>{report.orderCode}</h2>
        <time dateTime={report.createdAt}>{orderTime(report.createdAt)}</time>
      </div>
      <p>{report.description}</p>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          {report.items.map((i) => (
            <article key={i.orderItemId} className="rt-row">
              <div>
                <strong>{i.name}</strong>
                <small>
                  {i.sku} {i.design}
                </small>
                <p>
                  Khách báo đã nhận {i.reported}/{i.quantity}
                </p>
              </div>
              <label>
                Số lượng đã xác minh
                <input
                  type="number"
                  required
                  min={0}
                  max={i.quantity}
                  name={'received' + i.orderItemId}
                />
              </label>
            </article>
          ))}
          <label>
            Kết luận gửi khách
            <textarea
              name="conclusion"
              maxLength={500}
              required
              placeholder="Ghi rõ kết quả đối chiếu và cách xử lý phần còn thiếu."
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="rt-primary">{busy ? 'Đang gửi…' : 'Gửi kết quả xác minh'}</button>
        </fieldset>
      </form>
    </section>
  )
}

function Queue() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const { data, error, reload } = useReturnData<{ items: Report[]; hasMore: boolean }>(
    '/admin/delivery-reports?' + new URLSearchParams({ q, page: String(page) }),
  )
  const [saved, setSaved] = useState('')
  return (
    <div className="rt">
      <h1>Xác minh giao hàng</h1>
      <p>
        Đối chiếu số lượng khách đã nhận theo từng sản phẩm. Đơn chỉ hoàn tất sau khi khách xác nhận
        kết quả và đáp ứng điều kiện thanh toán.
      </p>
      <form
        className="rt-row"
        onSubmit={(e) => {
          e.preventDefault()
          setSaved('')
          setParams({ q: String(new FormData(e.currentTarget).get('q')).trim() })
        }}
      >
        <input
          name="q"
          key={q}
          defaultValue={q}
          aria-label="Mã đơn hàng"
          maxLength={80}
          placeholder="Mã đơn hàng"
        />
        <button className="rt-primary">Tìm</button>
        <button type="button" onClick={reload}>
          Tải lại
        </button>
      </form>
      {saved && <p role="status">Đã gửi kết quả xác minh đơn {saved} cho khách.</p>}
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p>Đang tải…</p>
      ) : (
        <>
          {!data.items.length && <p>Không có báo cáo chờ xác minh.</p>}
          {data.items.map((report) => (
            <Verification
              key={report.orderId}
              report={report}
              saved={() => {
                setSaved(report.orderCode)
                reload()
              }}
            />
          ))}
          {(page > 1 || data.hasMore) && (
            <div className="rt-row">
              <button disabled={page <= 1} onClick={() => setParams({ q, page: String(page - 1) })}>
                Trang trước
              </button>
              <span>Trang {page}</span>
              <button
                disabled={!data.hasMore}
                onClick={() => setParams({ q, page: String(page + 1) })}
              >
                Trang sau
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default function DeliveryReports() {
  const { permission, userId } = useShop()
  if (permission !== 'ADMIN') return <p role="alert">Bạn không có quyền xác minh giao hàng.</p>
  return <Queue key={userId} />
}
