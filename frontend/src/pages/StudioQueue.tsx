import { StudioPicker } from './StudioPicker'
import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  ClipboardList,
  Grid3X3,
  RefreshCw,
  SlidersHorizontal,
  Pencil,
  Trash2,
  X,
  Inbox,
  AlertCircle,
  LoaderCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../services/api'
import { cartFailure } from '../services/cart'

import { ask, notify } from '../components/feedback'
import { money } from '../utils/format'
import type { CartLine, DemoOrder } from '../types/shop'
import { OrderStatus } from './OrderStatus'
import './StudioQueue.css'

const work: Record<string, string> = {
  CHO_CANG: 'Chờ căng',
  DANG_CANG: 'Đang căng',
  HOAN_THANH: 'Đã căng',
}
const next: Record<string, string[]> = {
  'Chờ xác nhận': ['DA_XAC_NHAN', 'Xác nhận đơn'],
  'Đã xác nhận': ['DANG_DONG_GOI', 'Chuẩn bị hàng'],
  'Đang chuẩn bị': ['DANG_GIAO', 'Bàn giao vận chuyển'],
  'Đang giao': ['DA_GIAO', 'Đã giao'],
  'Đã giao': ['THU_COD', 'Xác nhận đã thu COD'],
}
const config = { withCredentials: true, timeout: 20000 }
export function WorkSummary({ line }: { line: CartLine }) {
  if (!line.designSummary) return null
  return (
    <span className="work-summary">
      <strong>{line.work && work[line.work]}</strong>
      <span>{line.designSummary}</span>
      <small>
        Dây {money(line.stringPrice ?? 0)} · Quấn cán {money(line.gripPrice ?? 0)} · Công{' '}
        {money(line.fee ?? 0)}
      </small>
    </span>
  )
}
export function OrderTabs({ studio = false }: { studio?: boolean | 'settings' }) {
  return (
    <nav className="order-tabs" aria-label="Loại đơn hàng">
      <Link to="/admin/don-hang" aria-current={!studio ? 'page' : undefined}>
        <ClipboardList size={17} />
        Đơn bán hàng
      </Link>
      <Link to="/admin/don-hang?studio=1" aria-current={studio === true ? 'page' : undefined}>
        <Grid3X3 size={17} />
        Đơn căng vợt
      </Link>
      <Link
        to="/admin/don-hang?studio=settings"
        aria-current={studio === 'settings' ? 'page' : undefined}
      >
        <SlidersHorizontal size={17} />
        Cấu hình căng vợt
      </Link>
    </nav>
  )
}
type Racket = {
  id: string
  name: string
  brand: string
  sku: string
  image?: string | null
  settings: { fee: string; minimum: string; maximum: string } | null
}
const settingsPath = '/studio/settings'
function SettingsEditor({
  item,
  close,
  saved,
}: {
  item: Racket
  close: () => void
  saved: (item: Racket) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [confirm, review] = useState(false)
  const [busy, submit] = useState(false)
  const [error, fail] = useState('')
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="rs-editor"
      aria-label="Cấu hình căng vợt"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="rs-toolbar">
        <h2>{item.settings ? 'Chỉnh sửa cấu hình' : 'Thêm cấu hình'}</h2>
        <button aria-label="Đóng" disabled={busy} onClick={close}>
          <X />
        </button>
      </div>
      <div className="rs-model">
        {item.image && <img src={item.image} alt="" />}
        <div>
          <b>{item.name}</b>
          <small>{item.brand}</small>
        </div>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const data = new FormData(e.currentTarget)
          const fee = Number(data.get('fee')),
            minimum = Number(data.get('minimum')),
            maximum = Number(data.get('maximum'))
          if (minimum > maximum) return fail('Mức tối thiểu không được vượt mức tối đa.')
          fail('')
          if (!confirm) return review(true)
          submit(true)
          try {
            await api.put(
              settingsPath + '/' + encodeURIComponent(item.id),
              { fee, minimum, maximum },
              config,
            )
            saved({
              ...item,
              settings: { fee: String(fee), minimum: String(minimum), maximum: String(maximum) },
            })
            notify('Đã lưu cấu hình ' + item.name)
          } catch (e) {
            fail(cartFailure(e).message)
            review(false)
            submit(false)
          }
        }}
      >
        <label>
          Công căng (₫)
          <input
            name="fee"
            type="number"
            min="0"
            max="10000000"
            required
            readOnly={confirm}
            defaultValue={item.settings?.fee ?? 80000}
          />
        </label>
        <div className="rs-limits">
          <label>
            Tối thiểu (kg)
            <input
              name="minimum"
              type="number"
              min=".5"
              max="99"
              step=".5"
              required
              readOnly={confirm}
              defaultValue={item.settings?.minimum ?? 9}
            />
          </label>
          <label>
            Tối đa (kg)
            <input
              name="maximum"
              type="number"
              min=".5"
              max="99"
              step=".5"
              required
              readOnly={confirm}
              defaultValue={item.settings?.maximum ?? 13}
            />
          </label>
        </div>
        {error && <p role="alert">{error}</p>}
        {confirm && <p>Áp dụng cấu hình này cho tất cả phiên bản của {item.name}?</p>}
        <div className="rs-pages">
          <button type="button" disabled={busy} onClick={() => (confirm ? review(false) : close())}>
            {confirm ? 'Quay lại' : 'Hủy'}
          </button>
          <button className="solid" disabled={busy}>
            {busy ? 'Đang lưu…' : confirm ? 'Xác nhận' : 'Lưu cấu hình'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
export function StudioSettings() {
  const [rows, set] = useState<Racket[]>(),
    [error, fail] = useState(''),
    [revision, reload] = useState(0)
  const [item, edit] = useState<Racket>(),
    [query, search] = useState(''),
    [brand, filter] = useState(''),
    [page, go] = useState(1)
  useEffect(() => {
    const c = new AbortController()
    api
      .get<Racket[]>(settingsPath, { ...config, signal: c.signal })
      .then((r) => {
        set(r.data)
        fail('')
      })
      .catch((e) => {
        if (!c.signal.aborted) fail(cartFailure(e).message)
      })
    return () => c.abort()
  }, [revision])
  const all = rows ?? []
  const configured = all.filter((x) => x.settings)
  const available = all
    .filter((x) => !x.settings)
    .map((x) => ({ ...x, image: x.image ?? undefined, detail: x.brand }))
  const matches = configured.filter(
    (x) =>
      (!brand || brand === x.brand) &&
      [x.name, x.brand, x.id, x.sku].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  const pages = Math.max(1, Math.ceil(matches.length / 10)),
    current = Math.min(page, pages)
  async function remove(x: Racket) {
    if (
      !(await ask(
        'Xóa cấu hình ' +
          x.name +
          '? Mẫu này sẽ ẩn khỏi Racket Studio, vẫn bán tại cửa hàng và giữ nguyên đơn đã đặt.',
      ))
    )
      return
    try {
      await api.delete(settingsPath + '/' + encodeURIComponent(x.id), config)
      set((old) => old?.map((r) => (r.id === x.id ? { ...r, settings: null } : r)))
      notify('Đã xóa cấu hình ' + x.name)
    } catch (e) {
      notify(cartFailure(e).message)
    }
  }
  return (
    <div className="commerce studio-queue rs-config">
      <div className="linebar">
        <h1>Đơn hàng</h1>
        <span className="grow" />
        <button onClick={() => reload((i) => i + 1)}>
          <RefreshCw />
          Làm mới
        </button>
      </div>
      <OrderTabs studio="settings" />
      {error ? (
        <p role="alert">{error}</p>
      ) : !rows ? (
        <p>Đang tải cấu hình…</p>
      ) : (
        <>
          <div className="rs-counts">
            {[
              ['Tổng mẫu vợt', all.length],
              ['Đã cấu hình', configured.length],
              ['Chưa cấu hình', available.length],
            ].map(([title, n]) => (
              <div key={title}>
                <small>{title}</small>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <section className="rs-panel">
            <div className="rs-toolbar">
              <h2>Cấu hình căng vợt</h2>
              <div className="rs-pick">
                <StudioPicker
                  label="Mẫu vợt"
                  value=""
                  options={available}
                  addLabel="Thêm cấu hình"
                  onSelect={(id) => edit(all.find((x) => x.id === id))}
                />
              </div>
            </div>
            <div className="rs-filters">
              <input
                type="search"
                aria-label="Tìm cấu hình"
                placeholder="Tên vợt, thương hiệu hoặc SKU…"
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  go(1)
                }}
              />
              <select
                aria-label="Thương hiệu"
                value={brand}
                onChange={(e) => {
                  filter(e.target.value)
                  go(1)
                }}
              >
                <option value="">Tất cả thương hiệu</option>
                {[...new Set(configured.map((x) => x.brand))].sort().map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </div>
            {!matches.length ? (
              <div className="rs-empty">
                <i>
                  <SlidersHorizontal />
                </i>
                <b>
                  {configured.length
                    ? 'Không tìm thấy cấu hình phù hợp'
                    : 'Chưa có cấu hình căng vợt'}
                </b>
                {configured.length > 0 && (
                  <button
                    onClick={() => {
                      filter('')
                      search('')
                      go(1)
                    }}
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="rs-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Mẫu vợt</th>
                        <th>Công căng</th>
                        <th>Tối thiểu</th>
                        <th>Tối đa</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {matches.slice((current - 1) * 10, current * 10).map((x) => (
                        <tr key={x.id} onClick={() => edit(x)}>
                          <td>
                            <button className="rs-model">
                              {x.image && <img src={x.image} alt="" />}
                              <span>
                                <b>{x.name}</b>
                                <small>{x.brand}</small>
                              </span>
                            </button>
                          </td>
                          <td>{money(Number(x.settings!.fee))}</td>
                          <td>{Number(x.settings!.minimum)} kg</td>
                          <td>{Number(x.settings!.maximum)} kg</td>
                          <td>
                            <button
                              aria-label={'Sửa ' + x.name}
                              onClick={(e) => {
                                e.stopPropagation()
                                edit(x)
                              }}
                            >
                              <Pencil />
                            </button>
                            <button
                              aria-label={'Xóa cấu hình ' + x.name}
                              onClick={(e) => {
                                e.stopPropagation()
                                void remove(x)
                              }}
                            >
                              <Trash2 />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="rs-pages">
                  <span className="grow">{matches.length} cấu hình</span>
                  <button
                    aria-label="Trang trước"
                    disabled={current === 1}
                    onClick={() => go(current - 1)}
                  >
                    <ChevronLeft />
                  </button>
                  {current} / {pages}
                  <button
                    aria-label="Trang sau"
                    disabled={current === pages}
                    onClick={() => go(current + 1)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              </>
            )}
          </section>
        </>
      )}
      {item && (
        <SettingsEditor
          item={item}
          close={() => edit(undefined)}
          saved={(updated) => {
            set(all.map((x) => (x.id === updated.id ? updated : x)))
            if (!item.settings) {
              search('')
              filter('')
              go(
                Math.floor(
                  all
                    .filter((x) => x.settings || x.id === updated.id)
                    .findIndex((x) => x.id === updated.id) / 10,
                ) + 1,
              )
            }
            edit(undefined)
          }}
        />
      )}
    </div>
  )
}
export function StudioQueue() {
  const [rows, set] = useState<DemoOrder[]>(),
    [page, go] = useState(1),
    [revision, reload] = useState(0),
    [filter, choose] = useState(''),
    [busy, sending] = useState(false),
    [error, fail] = useState('')
  useEffect(() => {
    const c = new AbortController()
    set(undefined)
    fail('')
    api
      .get<DemoOrder[]>('/studio/queue', {
        ...config,
        signal: c.signal,
        params: { page, work: filter || undefined },
      })
      .then((r) => {
        set(r.data)
        fail('')
      })
      .catch((e) => {
        if (!c.signal.aborted) fail(cartFailure(e).message)
      })
    return () => c.abort()
  }, [page, revision, filter])
  async function update(path: string, label: string) {
    if (!(await ask(label + '?'))) return
    sending(true)
    try {
      await api.patch('/studio/' + path, {}, config)
      notify('Đã cập nhật.')
    } catch (e) {
      notify(cartFailure(e).message)
    } finally {
      sending(false)
      reload((i) => i + 1)
    }
  }
  return (
    <div className="commerce studio-queue">
      <div className="linebar">
        <h1>Đơn hàng</h1>
        <span className="grow" />
        <button disabled={!rows && !error} onClick={() => reload((i) => i + 1)}>
          <RefreshCw />
          Làm mới
        </button>
      </div>
      <OrderTabs studio />

      <section className="rs-panel">
        <div className="rs-toolbar">
          <h2>Đơn căng vợt</h2>
          <div role="group" aria-label="Tiến độ căng">
            {Object.entries({ '': 'Tất cả', ...work }).map(([id, label]) => (
              <button
                key={id}
                data-work={id}
                aria-pressed={filter === id}
                onClick={() => {
                  choose(id)
                  go(1)
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {error || !rows?.length ? (
          <div className="rs-empty" role={error ? 'alert' : 'status'}>
            <i>
              {error ? (
                <AlertCircle />
              ) : !rows ? (
                <LoaderCircle className="rs-spinner" />
              ) : (
                <Inbox />
              )}
            </i>
            <b>
              {error
                ? 'Không tải được đơn hàng'
                : !rows
                  ? 'Đang tải đơn căng vợt…'
                  : filter
                    ? 'Không có đơn phù hợp'
                    : 'Chưa có đơn căng vợt'}
            </b>
            {error ? (
              <p>{error}</p>
            ) : (
              rows &&
              (filter ? (
                <button
                  onClick={() => {
                    choose('')
                    go(1)
                  }}
                >
                  Xem tất cả tiến độ
                </button>
              ) : (
                <p>Các đơn đặt từ Racket Studio sẽ xuất hiện tại đây.</p>
              ))
            )}
          </div>
        ) : (
          rows.map((o) => {
            const action = next[o.status],
              canWork = ['Đã xác nhận', 'Đang chuẩn bị'].includes(o.status)
            return (
              <details className="rs-order" key={o.id}>
                <summary>
                  <span>
                    <b>#{o.id}</b>
                    <small>{new Date(o.date).toLocaleDateString('vi-VN')}</small>
                  </span>
                  <span>
                    {o.name}
                    <small>{o.phone}</small>
                  </span>
                  <span className="rs-stages">
                    {Object.entries(work).map(([k, label]) => {
                      const quantity = o.items.reduce(
                        (n, line) => n + (line.work === k ? line.quantity : 0),
                        0,
                      )
                      return (
                        quantity > 0 && (
                          <small key={k} data-work={k}>
                            {label} · {quantity}
                          </small>
                        )
                      )
                    })}
                  </span>
                  <b>{money(o.total)}</b>
                  <OrderStatus status={o.status} />
                  <ChevronDown size={18} />
                </summary>
                <div className="rs-body">
                  <p>{[o.address, o.paymentStatus].filter(Boolean).join(' · ')}</p>
                  {o.note && <p>{o.note}</p>}
                  {o.items.map((l) => (
                    <div className="studio-task" key={l.key}>
                      {l.image && <img src={l.image} alt="" />}
                      <div className="grow">
                        <b>
                          {l.quantity} × {l.name} · {l.variant}
                        </b>
                        <small>{[l.sku, l.stringSku, l.gripSku].filter(Boolean).join(' / ')}</small>
                        <WorkSummary line={l} />
                      </div>
                      <b>{money(l.lineTotal ?? 0)}</b>
                      {canWork && l.work && l.work !== 'HOAN_THANH' && (
                        <button
                          className="solid"
                          disabled={busy}
                          onClick={() =>
                            update(
                              'queue/' +
                                o.id +
                                '/items/' +
                                l.key +
                                '?stage=' +
                                (l.work === 'CHO_CANG' ? 'DANG_CANG' : 'HOAN_THANH'),
                              'Cập nhật tiến độ ' + l.name,
                            )
                          }
                        >
                          {l.work === 'CHO_CANG' ? 'Bắt đầu căng' : 'Hoàn tất căng'}
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="linebar">
                    {(canWork || o.status === 'Chờ xác nhận') && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          update('orders/' + o.id + '?stage=DA_HUY', 'Hủy đơn ' + o.id)
                        }
                      >
                        Hủy đơn
                      </button>
                    )}
                    <span className="grow" />
                    {action &&
                      !(action[0] === 'THU_COD' && o.paymentStatus === 'Đã thanh toán') && (
                        <button
                          className="solid"
                          disabled={busy}
                          onClick={() =>
                            update(
                              'orders/' + o.id + '?stage=' + action[0],
                              action[1] + ' · ' + o.id,
                            )
                          }
                        >
                          {action[1]}
                        </button>
                      )}
                  </div>
                </div>
              </details>
            )
          })
        )}
        {(page > 1 || rows?.length === 20) && (
          <div className="rs-pages">
            <button disabled={page === 1} onClick={() => go(page - 1)}>
              <ChevronLeft />
              Trang trước
            </button>
            Trang {page}
            <button disabled={rows?.length !== 20} onClick={() => go(page + 1)}>
              Trang sau
              <ChevronRight />
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
