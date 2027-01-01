import { useState, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpDown, Columns3, Download, Plus, Printer, RefreshCw } from 'lucide-react'
import { isAxiosError } from 'axios'
import { api } from '../services/api'
import { orderStates, orderTime, paymentLabel } from '../services/orders'
import {
  config,
  path,
  type Order,
  type OrderDetail,
  useOrders,
  exportOrders,
  isStudio,
  message,
} from '../services/adminOrders'
import { money } from '../utils/format'
import { Modal } from '../components/ui'
import { notify } from '../components/feedback'
import { OrderTabs, StudioQueue, StudioSettings } from './StudioQueue'
import { NewAdminOrder } from './NewAdminOrder'
import { Stats } from './AdminCommerce'
import './AdminOrders.css'

const columns = {
  code: 'Mã đơn',
  name: 'Khách hàng',
  total: 'Tổng tiền',
  date: 'Ngày đặt',
  payment: 'Thanh toán',
  status: 'Trạng thái',
}
const actions: Record<string, string> = {
  DA_XAC_NHAN: 'Xác nhận đơn',
  DANG_DONG_GOI: 'Chuẩn bị hàng',
  DANG_GIAO: 'Bàn giao vận chuyển',
  DA_GIAO: 'Đã giao',
  GIAO_THAT_BAI: 'Giao thất bại',
  HOAN_THANH: 'Xác nhận hoàn thành',
  HOAN_HANG: 'Nhận hàng hoàn',
  DA_HUY: 'Hủy đơn',
  APPROVE_REFUND: 'Duyệt hoàn tiền qua Stripe',
  DENY_REFUND: 'Từ chối hoàn tiền',
  RETRY_REFUND: 'Kiểm tra và gửi lại yêu cầu hoàn',
  COD: 'Xác nhận đã thu COD',
}
function Status({ order: o }: { order: Order }) {
  return (
    <span className="ao-status" data-stage={o.status}>
      {orderStates[o.status] ?? o.status}
    </span>
  )
}
function Controls({ order: o, open }: { order: Order; open: (stage: string) => void }) {
  const options = o.allowedActions.filter((k) => actions[k])
  if (o.refundStatus === 'REFUND_REVIEW') options.push('APPROVE_REFUND', 'DENY_REFUND')
  if (['REFUND_FAILED', 'REFUND_PENDING'].includes(o.refundStatus ?? '')) options.push('RETRY_REFUND')
  if (o.status === 'DA_GIAO' && o.paymentMethod === 'COD' && o.paymentStatus === 'DANG_CHO')
    options.push('COD')
  return (
    <div className="ao-action">
      <Status order={o} />
      {!!options.length && (
        <select aria-label={'Xử lý ' + o.orderCode} value="" onChange={(e) => open(e.target.value)}>
          <option value="" disabled>
            Thao tác
          </option>
          {options.map((k) => (
            <option key={k} value={k}>
              {k === 'DANG_GIAO' && o.status === 'GIAO_THAT_BAI' ? 'Giao lại' : actions[k]}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
type Intent = { order: Order; stage: string }
function Confirm({ intent, close }: { intent: Intent; close: () => void }) {
  const { order: o, stage } = intent
  const [busy, setBusy] = useState(false),
    [error, fail] = useState('')
  const cache = useQueryClient()
  const reason = ['DA_HUY', 'GIAO_THAT_BAI', 'HOAN_HANG'].includes(stage)
  const title = stage === 'DANG_GIAO' && o.status === 'GIAO_THAT_BAI' ? 'Giao lại' : actions[stage]
  return (
    <Modal
      open
      title={title}
      className="admin-modal ao-confirm"
      onClose={() => {
        if (!busy) close()
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const data = new FormData(e.currentTarget)
          setBusy(true)
          fail('')
          try {
            if (stage.endsWith('_REFUND'))
              await api.post('/payments/stripe/orders/' + o.id + '/refund/' + (stage === 'DENY_REFUND' ? 'deny' : 'approve'), {}, config)
            else if (stage === 'COD')
              await api.post('/payments/orders/' + o.id + '/cod/confirm', {}, config)
            else
              await api.patch(
                path + '/' + o.id + '/status',
                {
                  status: stage,
                  version: o.version,
                  reason: data.get('reason') || undefined,
                  allReceivedAndResalable: data.has('received'),
                },
                config,
              )
            close()
            notify('Đã cập nhật đơn ' + o.orderCode)
          } catch (err) {
            if (isAxiosError(err) && err.response?.status === 409) {
              close()
              notify(message(err))
            } else fail(message(err))
          } finally {
            setBusy(false)
            void cache.invalidateQueries({ queryKey: ['orders'] })
            void cache.invalidateQueries({ queryKey: ['admin-overview'] })
          }
        }}
      >
        <b>{o.orderCode}</b>
        <p>
          {o.name} · {money(o.total)}
        </p>
        <p>
          {stage.endsWith('_REFUND') ? title : stage === 'COD'
            ? 'Chỉ xác nhận khi đã nhận đủ tiền COD của đơn này.'
            : orderStates[o.status] + ' → ' + orderStates[stage]}
        </p>
        {reason && (
          <label>
            Lý do
            <input name="reason" required pattern=".*\S.*" maxLength={255} />
          </label>
        )}
        {stage === 'HOAN_HANG' && (
          <label>
            <input name="received" type="checkbox" required /> Đã nhận đủ, kiểm tra toàn bộ hàng và
            xác nhận có thể bán lại.
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="button-row">
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={close}>
            Quay lại
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Xác nhận'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
function Detail({ id, back, act }: { id: string; back: () => void; act: (i: Intent) => void }) {
  const query = useQuery({
    queryKey: ['orders', 'detail', id],
    retry: false,
    queryFn: async ({ signal }) => {
      let key = id
      if (!/^\d+$/.test(key)) {
        const page = await api.get<{ items: Order[] }>(path, {
          ...config,
          signal,
          params: { q: id },
        })
        const found = page.data.items.find((x) => x.orderCode === id)
        if (!found) return null
        key = String(found.id)
      }
      return (await api.get<OrderDetail>(path + '/' + key, { ...config, signal })).data
    },
  })
  const o = query.data
  const backButton = (
    <button onClick={back} aria-label="Quay lại danh sách">
      <ArrowLeft />
    </button>
  )
  if (!o)
    return (
      <div>
        {backButton}{' '}
        {query.isPending
          ? 'Đang tải đơn hàng…'
          : query.error
            ? message(query.error)
            : 'Không tìm thấy đơn hàng.'}{' '}
        <button onClick={() => void query.refetch()}>Tải lại</button>
      </div>
    )
  return (
    <div className="record ao-detail">
      <div className="linebar">
        {backButton}
        <div>
          <h1>Đơn hàng #{o.orderCode}</h1>
          <small>{orderTime(o.createdAt)}</small>
        </div>
        <span className="grow" />
        <Controls order={o} open={(stage) => act({ order: o, stage })} />
        <button onClick={() => window.print()}>
          <Printer /> In
        </button>
      </div>
      {o.deliveryReported && (
        <p role="alert">
          Khách báo chưa nhận được hàng. Kiểm tra thông báo và liên hệ khách trước khi xử lý.
        </p>
      )}
      <div className="split">
        <div>
          <section>
            <div className="linebar">
              <h2>Sản phẩm trong đơn</h2>
              {isStudio(o) && <Link to="?studio=1">Racket Studio →</Link>}
            </div>
            {o.items.map((i) => (
              <div key={i.id} className="ao-item">
                {i.image && <img src={i.image} alt="" />}
                <div>
                  <b>{i.name}</b>
                  <small>
                    {i.sku} · {i.label}
                  </small>
                  <small>
                    {i.quantity} × {money(i.unitPrice)}{' '}
                    {!!i.giftQuantity && ' · Tặng ' + i.giftQuantity}
                    {i.discount > 0 && ' · Giảm ' + money(i.discount)}
                  </small>
                  {i.designSummary && <p>{i.designSummary}</p>}
                  {i.workStatus && (
                    <b>
                      {
                        (
                          {
                            CHO_CANG: 'Chờ xử lý',
                            DANG_CANG: 'Đang làm',
                            HOAN_THANH: 'Đã làm',
                          } as Record<string, string>
                        )[i.workStatus]
                      }
                    </b>
                  )}
                </div>
                <strong>{money(i.lineTotal)}</strong>
              </div>
            ))}
          </section>
          <section>
            <h2>Lịch sử trạng thái</h2>
            {o.history.map((h) => (
              <div className="ao-event" key={h.id}>
                <b>{orderStates[h.status]}</b>
                <small>
                  {orderTime(h.changedAt)} · {h.actorId ? 'Tài khoản #' + h.actorId : 'Hệ thống'}
                </small>
                {h.reason && <p>{h.reason}</p>}
              </div>
            ))}
          </section>
        </div>
        <div>
          <section>
            <h2>Tóm tắt đơn hàng</h2>
            <p>{paymentLabel(o)}</p>
            <dl>
              <dt>Tiền hàng</dt>
              <dd>{money(o.subtotal)}</dd>
              <dt>Giảm giá</dt>
              <dd>{money(o.discount)}</dd>
              <dt>Vận chuyển</dt>
              <dd>{money(o.shipping)}</dd>
              <dt>Tổng cộng</dt>
              <dd>
                <b>{money(o.total)}</b>
              </dd>
            </dl>
          </section>
          <section>
            <h2>Người nhận</h2>
            <b>{o.name}</b>
            <p>{o.phone}</p>
            {o.email && <p>{o.email}</p>}
            {o.customerId === null && <small>Khách vãng lai</small>}
            {o.creatorId && <small>Người tạo đơn #{o.creatorId}</small>}
            {o.giftReason && <p>Lý do tặng · {o.giftReason}</p>}
            <p>{o.address}</p>
            {o.note && (
              <>
                <h3>Ghi chú</h3>
                <p>{o.note}</p>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

function List({ act }: { act: (i: Intent) => void }) {
  const [params, go] = useSearchParams()
  const [text, set] = useState(params.get('q') || '')
  const urlQuery = params.get('q') || ''
  useEffect(() => set(urlQuery), [urlQuery])
  function change(values: Record<string, string>) {
    const next = new URLSearchParams(params)
    next.delete('page')
    Object.entries(values).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    go(next, { replace: true })
  }
  const [hidden, hide] = useState<string[]>([]),
    [selected, select] = useState<number[]>([]),
    [exporting, wait] = useState(false)
  useEffect(() => {
    if (text.trim() === urlQuery) return
    const timer = setTimeout(() => {
      const next = new URLSearchParams(params)
      next.delete('page')
      if (text.trim()) next.set('q', text.trim())
      else next.delete('q')
      go(next, { replace: true })
    }, 300)
    return () => clearTimeout(timer)
  }, [text, params, go, urlQuery])
  useEffect(() => select([]), [params])
  const status = params.get('status') || ''
  const page = Number(params.get('page')) || 1,
    size = Number(params.get('pageSize')) || 10
  const sort = params.get('sort') || 'date',
    direction = params.get('direction') || 'desc'
  const since = params.get('since') || '',
    until = params.get('until') || ''
  const filters = {
    ...Object.fromEntries(
      ['q', 'status', 'since', 'until'].flatMap((k) =>
        params.get(k) ? [[k, params.get(k)!]] : [],
      ),
    ),
    page,
    pageSize: size,
    sort,
    direction,
  }
  const valid = !since || !until || since <= until
  const query = useOrders(filters, valid)
  const data = query.data,
    rows = data?.items ?? [],
    stats = data?.stats
  const pages = Math.max(1, Math.ceil((data?.total || 0) / size))
  const visible = Object.keys(columns).filter(
    (k) => !hidden.includes(k),
  ) as (keyof typeof columns)[]
  async function download() {
    wait(true)
    try {
      await exportOrders(rows.filter((o) => !selected.length || selected.includes(o.id)))
    } catch {
      notify('Không thể xuất Excel. Vui lòng thử lại.')
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="linebar">
        <h1>Đơn hàng</h1>
        <span className="grow" />
        <button
          title="Làm mới"
          aria-label="Làm mới"
          onClick={() => void query.refetch()}
          disabled={!valid || query.isFetching}
        >
          <RefreshCw />
        </button>
        <button
          className="solid"
          onClick={() => go({ ...Object.fromEntries(params), create: '1' })}
        >
          <Plus />
          Thêm đơn hàng
        </button>
      </div>
      <OrderTabs />
      <Stats
        joined
        items={[
          ['Tổng đơn hàng', data?.total ?? '—', 'Theo bộ lọc'],
          ['Chờ xác nhận', stats?.waiting ?? '—', 'Cần tiếp nhận'],
          ['Đang giao', stats?.shipping ?? '—', 'Đang vận chuyển'],
          ['Doanh thu', stats ? money(stats.revenue) : '—', 'Đã thu theo đơn đã lọc'],
        ]}
      />
      <section className="grid-panel order-list">
        <div className="ao-tabs">
          {[['', 'Tất cả'], ...Object.entries(orderStates)].map(([key, label]) => (
            <button key={key} aria-pressed={status === key} onClick={() => change({ status: key })}>
              {label}
            </button>
          ))}
        </div>
        <div className="ao-tools">
          <input
            type="search"
            placeholder="Mã đơn, khách hàng, điện thoại"
            aria-label="Tìm đơn hàng"
            maxLength={150}
            value={text}
            onChange={(e) => set(e.target.value)}
          />
          <label>
            Từ{' '}
            <input type="date" value={since} onChange={(e) => change({ since: e.target.value })} />
          </label>
          <label>
            Đến{' '}
            <input type="date" value={until} onChange={(e) => change({ until: e.target.value })} />
          </label>
          <button
            onClick={() => {
              set('')
              go({})
            }}
          >
            Đặt lại
          </button>
          <span className="grow" />
          <button disabled={!rows.length || exporting} onClick={download}>
            <Download />{' '}
            {selected.length ? 'Xuất Excel (' + selected.length + ')' : 'Xuất Excel trang này'}
          </button>
          <details>
            <summary>
              <Columns3 size={15} /> Cột
            </summary>
            <div>
              {Object.entries(columns)
                .slice(1)
                .map(([k, label]) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={!hidden.includes(k)}
                      onChange={() =>
                        hide(hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k])
                      }
                    />
                    {label}
                  </label>
                ))}
            </div>
          </details>
        </div>
        {!valid ? (
          <p role="alert">Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.</p>
        ) : query.isError ? (
          <p role="alert">
            {message(query.error)} <button onClick={() => void query.refetch()}>Thử lại</button>
          </p>
        ) : query.isPending ? (
          <p>Đang tải đơn hàng…</p>
        ) : !rows.length ? (
          <p>Không có đơn hàng phù hợp.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Chọn cả trang"
                      checked={rows.every((o) => selected.includes(o.id))}
                      onChange={(e) => select(e.target.checked ? rows.map((o) => o.id) : [])}
                    />
                  </th>
                  {visible.map((k) => (
                    <th key={k}>
                      {k === 'payment' ? (
                        columns[k]
                      ) : (
                        <button
                          onClick={() =>
                            change({
                              sort: k,
                              direction: sort === k && direction === 'desc' ? 'asc' : 'desc',
                            })
                          }
                        >
                          {columns[k]}
                          {sort === k ? (
                            direction === 'asc' ? (
                              ' ↑'
                            ) : (
                              ' ↓'
                            )
                          ) : (
                            <ArrowUpDown size={13} />
                          )}
                        </button>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => {
                  const url =
                    '?' + new URLSearchParams({ ...Object.fromEntries(params), id: String(o.id) })
                  const cells = {
                    code: (
                      <>
                        <Link to={url}>{o.orderCode}</Link>
                        {o.orderType === 'QUA_TANG' && <small>🎁 Quà tặng</small>}
                        {isStudio(o) && <small>Racket Studio</small>}
                        {o.deliveryReported && <small role="alert">Báo chưa nhận</small>}
                      </>
                    ),
                    name: (
                      <>
                        {o.name}
                        {o.customerId === null && <small>Khách vãng lai</small>}
                      </>
                    ),
                    total: <b>{money(o.total)}</b>,
                    date: orderTime(o.createdAt),
                    payment: (
                      <span>
                        {o.paymentMethod || '—'}
                        <small>{paymentLabel(o).split(' · ').pop()}</small>
                      </span>
                    ),
                    status: <Controls order={o} open={(stage) => act({ order: o, stage })} />,
                  }
                  return (
                    <tr
                      key={o.id}
                      onClick={(e) => {
                        if (!(e.target as HTMLElement).closest('button,a,select,input,label'))
                          go(url)
                      }}
                    >
                      <td>
                        <input
                          type="checkbox"
                          aria-label={'Chọn ' + o.orderCode}
                          checked={selected.includes(o.id)}
                          onChange={() =>
                            select(
                              selected.includes(o.id)
                                ? selected.filter((i) => i !== o.id)
                                : [...selected, o.id],
                            )
                          }
                        />
                      </td>
                      {visible.map((k) => (
                        <td key={k}>{cells[k]}</td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="ao-tools">
          <label>
            Số dòng{' '}
            <select value={size} onChange={(e) => change({ pageSize: e.target.value })}>
              {[10, 20, 50, 100].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <span className="grow" />
          {data?.total ?? 0} kết quả
          <button disabled={page <= 1} onClick={() => change({ page: String(page - 1) })}>
            Trước
          </button>
          {page} / {pages}
          <button disabled={page >= pages} onClick={() => change({ page: String(page + 1) })}>
            Sau
          </button>
        </div>
      </section>
    </>
  )
}
export function AdminOrders() {
  const [params, go] = useSearchParams()
  const [intent, act] = useState<Intent>()
  const id = params.get('id')
  function back() {
    const next = new URLSearchParams(params)
    next.delete('id')
    next.delete('create')
    go(next)
  }
  if (params.get('studio') === 'settings') return <StudioSettings />
  if (params.has('studio')) return <StudioQueue />
  return (
    <div className="commerce ao">
      {id ? (
        <Detail id={id} back={back} act={act} />
      ) : params.has('create') ? (
        <NewAdminOrder back={back} saved={(id) => go({ id: String(id) }, { replace: true })} />
      ) : (
        <List act={act} />
      )}
      {intent && <Confirm intent={intent} close={() => act(undefined)} />}
    </div>
  )
}
