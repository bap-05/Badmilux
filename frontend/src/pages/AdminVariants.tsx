import './BrandDialog.css'
import './StockHistory.css'
import { AdminImage, ImageEditor } from './AdminImages'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  attributes,
  productCover,
  galleryOf,
  variants,
  useCatalog,
  type Variant,
} from './adminData'
import { money } from '../utils/format'
import { History, Package, Pencil, Plus, X } from 'lucide-react'
import type { AdminRow as Row } from '../mocks/admin'
import { ProductArt } from '../components/ProductArt'

export function AdminVariants({
  product,
  warehouse = false,
}: {
  product?: Row
  warehouse?: boolean
}) {
  const [catalog, save] = useCatalog(),
    [params] = useSearchParams()
  const [q, search] = useState(params.get('q') || ''),
    [filter, setFilter] = useState(''),
    [draft, choose] = useState<{ r: Row; v: Variant } | null>(null)
  const [historyOpen, showHistory] = useState(false)
  const [issue, error] = useState('')
  const [busy, wait] = useState(false)
  const r = draft?.r,
    v = draft?.v
  const list = (product ? [product] : catalog).flatMap((r) => variants(r).map((v) => ({ r, v })))
  const visible = list.filter(
    ({ r, v }) =>
      [r.name, r.id, r.brand, v.sku, ...v.attrs]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (!filter || (filter === 'low' ? v.stock < 15 : r.category === filter)),
  )
  const [operation, setOperation] = useState('Nhập hàng')
  const [quantity, setQuantity] = useState('')
  const delta =
    operation === 'Kiểm kê'
      ? Number(quantity) - (v?.stock ?? 0)
      : Number(quantity) * (operation === 'Nhập hàng' ? 1 : -1)
  function closeForm() {
    setOperation('Nhập hàng')
    setQuantity('')
    error('')
    choose(null)
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!v || !r || busy) return
    const data = new FormData(e.currentTarget),
      val = (k: string) => String(data.get(k) || '').trim()
    const options = variants(r)
    const updated = { ...v, history: [...v.history] }
    if (warehouse) {
      const qty = Number(val('qty'))
      if (!Number.isSafeInteger(qty) || qty < 0) return error('Số lượng không hợp lệ.')
      if (delta + v.stock > 2147483647) return error('Số lượng vượt giới hạn.')
      if (!delta) return error('Số lượng chưa thay đổi.')
      if (!Number.isSafeInteger(delta + v.stock) || delta + v.stock < 0)
        return error('Không thể xuất vượt số lượng trong kho.')
      updated.stock += delta
      updated.history.unshift({
        date: new Date().toLocaleString('vi-VN'),
        delta,
        note: [operation, v.stock + ' → ' + updated.stock, val('note')].filter(Boolean).join(' · '),
      })
    } else {
      updated.sku = val('sku')
      updated.attrs = data.getAll('attrs').map((x) => String(x).trim())
      updated.price = +val('price')
      updated.originalPrice = val('originalPrice') ? Number(val('originalPrice')) : updated.price
      if (updated.originalPrice < updated.price)
        return error('Giá gốc phải lớn hơn hoặc bằng giá bán.')
      updated.active = val('active') === '1'
      updated.specs = val('specs')
      updated.name = val('variantName') || val('sku')
      if (!updated.sku || updated.attrs.some((x) => !x))
        return error('Điền đầy đủ thuộc tính và SKU.')
      if (
        catalog.some((x) =>
          variants(x).some(
            (y) => y.id !== v.id && y.sku.toLowerCase() === updated.sku.toLowerCase(),
          ),
        )
      )
        return error('SKU đã tồn tại.')
      if (
        options.some(
          (x) =>
            x.id !== v.id && x.attrs.join().toLowerCase() === updated.attrs.join().toLowerCase(),
        )
      )
        return error('Đã có biến thể này.')
    }
    const next = v.id
      ? options.map((x) => (x.id === v.id ? updated : x))
      : [...options, { ...updated, id: crypto.randomUUID() }]
    if (!warehouse && galleryOf(updated).length > 4) return error('Tối đa 4 ảnh mỗi biến thể.')
    const cover = productCover(r)
    const removed = cover.coverVariant === v.id && !galleryOf(updated).includes(cover.coverUrl)
    if (removed && r.status === 'Đang bán' && !next.some((item) => galleryOf(item).length))
      return error('Hãy thêm ảnh thay thế trước khi xóa ảnh cuối cùng.')
    const active = next.filter((x) => x.active !== false)
    const available = active.reduce((sum, item) => sum + item.stock, 0)
    const status =
      r.status === 'Đang bán' && available === 0
        ? 'Hết hàng'
        : r.status === 'Hết hàng' && available > 0
          ? 'Tạm ẩn'
          : r.status
    if (
      save(
        catalog.map((x) =>
          x.id === r.id
            ? {
                ...x,
                ...(removed || !cover.coverUrl
                  ? productCover({ ...r, options: JSON.stringify(next) })
                  : cover),
                status,
                price: String(active.length ? Math.min(...active.map((x) => x.price)) : 0),
                stock: String(next.reduce((a, b) => a + b.stock, 0)),
                options: JSON.stringify(next),
              }
            : x,
        ),
      )
    )
      closeForm()
  }
  return (
    <section className={'inventory ' + (product ? '' : 'admin-panel')}>
      {warehouse && (
        <div className="linebar stock-switch">
          <button aria-pressed={!historyOpen} onClick={() => showHistory(false)}>
            <Package size={16} /> Tồn kho
          </button>
          <button aria-pressed={historyOpen} onClick={() => showHistory(true)}>
            <History size={16} /> Lịch sử kho
          </button>
        </div>
      )}
      {historyOpen ? (
        <StockHistory list={list} />
      ) : (
        <>
          <div className="linebar">
            <h2>
              {warehouse ? 'Tồn kho' : 'Biến thể sản phẩm'} · {visible.length}
            </h2>
            <span className="grow" />
            {product ? (
              <button
                className="solid"
                onClick={() =>
                  choose({
                    r: product,
                    v: {
                      id: '',
                      sku: '',
                      price: +product.price,
                      stock: 0,
                      held: 0,
                      attrs: [],
                      photo: '',
                      history: [],
                    },
                  })
                }
              >
                <Plus />
                Thêm biến thể
              </button>
            ) : (
              <Link to="/admin/san-pham">Quản lý trong Sản phẩm →</Link>
            )}
          </div>
          {!product && (
            <div className="linebar">
              <input
                placeholder="Tên sản phẩm, SKU, màu…"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <select
                aria-label="Lọc biến thể"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">Tất cả danh mục</option>
                <option value="low">Sắp hết hàng</option>
                {[...new Set(catalog.map((x) => x.category))].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </div>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {['Sản phẩm', 'Biến thể', 'Giá', 'Tồn kho', 'Thao tác'].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map(({ r, v }) => (
                  <tr key={v.id}>
                    <td>
                      <Link className="cell-name" to={'/admin/san-pham?id=' + r.id}>
                        {v.photo ? (
                          <AdminImage src={v.photo} alt="" />
                        ) : (
                          <ProductArt category={r.category} />
                        )}
                        <span>
                          {r.name}
                          <small>{v.sku}</small>
                        </span>
                      </Link>
                    </td>
                    <td>
                      {v.name && <strong>{v.name}</strong>}
                      <div>{v.attrs.join(' · ')}</div>
                      {v.active === false && <small>Tạm ẩn</small>}
                    </td>
                    <td>{money(v.price)}</td>
                    <td>
                      <span
                        className="state-chip"
                        data-tone={v.stock === 0 ? 'red' : v.stock < 15 ? 'amber' : 'green'}
                      >
                        {v.stock}
                        {!v.stock ? ' · Hết hàng' : v.stock < 15 ? ' · Thấp' : ''}
                      </span>
                    </td>
                    <td>
                      <button
                        className={warehouse ? 'stock-update' : undefined}
                        onClick={() => choose({ r, v })}
                        aria-label={(warehouse ? 'Cập nhật số lượng ' : 'Sửa ') + v.sku}
                      >
                        {warehouse ? 'Cập nhật số lượng' : <Pencil size={16} />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {v && r && (
        <dialog
          className={warehouse ? 'side-form stock-dialog' : 'side-form variant-dialog'}
          ref={(el) => {
            if (el && !el.open) el.showModal()
          }}
          onCancel={(e) => {
            if (busy) e.preventDefault()
            else closeForm()
          }}
        >
          <form onSubmit={submit} onInput={() => error('')}>
            <header>
              <div>
                <small>
                  {warehouse ? 'Cập nhật số lượng' : v.id ? 'Chỉnh sửa biến thể' : 'Thêm biến thể'}
                </small>
                <h2>{r.name}</h2>
              </div>
              <button type="button" disabled={busy} aria-label="Đóng" onClick={() => closeForm()}>
                <X />
              </button>
            </header>
            {warehouse && <p>{v.sku}</p>}
            {warehouse && v.photo && <AdminImage src={v.photo} alt={r.name} />}
            {warehouse ? (
              <>
                <p>
                  {v.attrs.join(' · ')} · Tồn kho: <strong>{v.stock}</strong>
                </p>
                <label>
                  Loại giao dịch
                  <select
                    name="type"
                    value={operation}
                    onChange={(e) => {
                      setOperation(e.target.value)
                      setQuantity('')
                      error('')
                    }}
                  >
                    <option>Nhập hàng</option>
                    <option>Xuất thủ công</option>
                    <option>Kiểm kê</option>
                  </select>
                </label>
                <label>
                  {operation === 'Kiểm kê'
                    ? 'Tồn kho sau kiểm kê'
                    : operation === 'Nhập hàng'
                      ? 'Số lượng nhập thêm'
                      : 'Số lượng xuất'}
                  <input
                    type="number"
                    name="qty"
                    value={quantity}
                    onChange={(e) => {
                      setQuantity(e.target.value)
                      error('')
                    }}
                    required
                    min={operation === 'Kiểm kê' ? 0 : 1}
                    max={operation === 'Xuất thủ công' ? v.stock : 2147483647}
                    placeholder="Nhập số lượng"
                  />
                </label>
                <small aria-live="polite">
                  {quantity && 'Tồn kho sau cập nhật ' + (v.stock + delta) + '. '}
                  {operation === 'Xuất thủ công' &&
                    'Chỉ dùng cho hàng hỏng, mất hoặc trả nhà cung cấp. Đơn đã xác nhận tự trừ kho.'}
                </small>
                <label>
                  Lý do
                  <input name="note" maxLength={255} placeholder="Ghi chú giao dịch" />
                </label>
              </>
            ) : (
              <div className="variant-body">
                <ImageEditor
                  items={galleryOf(v)}
                  busy={busy}
                  wait={wait}

                  change={(gallery) => choose({ r, v: { ...v, gallery, photo: gallery[0] || '' } })}
                />
                <div>
                  <label>
                    Tên biến thể
                    <input
                      name="variantName"
                      defaultValue={v.name || v.attrs.join(' · ')}
                      maxLength={100}
                    />
                  </label>
                  <label>
                    Trạng thái
                    <select name="active" defaultValue={v.active === false ? '0' : '1'}>
                      <option value="1">Hoạt động</option>
                      <option value="0">Tạm ẩn</option>
                    </select>
                  </label>
                  <label>
                    Thông số riêng
                    <input name="specs" defaultValue={v.specs} />
                  </label>
                  <label>
                    Giá gốc
                    <input
                      type="number"
                      name="originalPrice"
                      min="0"
                      placeholder="Mặc định bằng giá bán"
                      defaultValue={v.originalPrice}
                    />
                  </label>
                  <label>
                    SKU
                    <input name="sku" maxLength={80} required defaultValue={v.sku} />
                  </label>
                  {(attributes[r.category] || ['Màu sắc', 'Kích thước']).map((a, i) => (
                    <label key={a}>
                      {a}
                      <input name="attrs" required defaultValue={v.attrs[i]} />
                    </label>
                  ))}
                  <label>
                    Giá bán
                    <input type="number" min="0" name="price" defaultValue={v.price} required />
                  </label>
                  <p>Thay đổi số lượng trong mục Kho hàng.</p>
                </div>
              </div>
            )}
            {issue && (
              <p className="form-issue" role="alert">
                {issue}
              </p>
            )}
            <button className="solid" disabled={busy}>
              Lưu thay đổi
            </button>
            {warehouse && (
              <>
                <h3>Lịch sử nhập xuất</h3>
                {v.history.map((h, i) => (
                  <p key={i}>
                    {h.date} · {h.delta > 0 ? '+' : ''}
                    {h.delta} · {h.note}
                  </p>
                ))}
              </>
            )}
          </form>
        </dialog>
      )}
    </section>
  )
}

// Older demo entries store a Vietnamese local date and time.
function movementTime(date: string) {
  const match = date.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (!match) return 0
  const time = date.match(/(\d{1,2}):(\d{2}):(\d{2})/)
  return new Date(
    +match[3],
    +match[2] - 1,
    +match[1],
    Number(time?.[1] || 0),
    Number(time?.[2] || 0),
    Number(time?.[3] || 0),
  ).getTime()
}
function StockHistory({ list }: { list: { r: Row; v: Variant }[] }) {
  const [query, search] = useState(''),
    [kind, filter] = useState(''),
    [from, start] = useState(''),
    [to, end] = useState('')
  const [selected, pick] = useState('')
  const [limit, setLimit] = useState(20)
  const rows = list
    .flatMap(({ r, v }) => {
      let balance = v.stock
      return v.history.map(({ date, note, delta }, i) => {
        const after = balance
        balance -= delta
        const [action, ...parts] = note.split(' · ')
        const order = note.startsWith('Đơn ')
        const type =
          date === 'Khởi tạo'
            ? 'Đầu kỳ'
            : order
              ? delta > 0
                ? 'Hoàn kho'
                : 'Xuất theo đơn'
              : action === 'Nhập'
                ? 'Nhập hàng'
                : action === 'Xuất'
                  ? 'Xuất thủ công'
                  : action === 'Đặt số lượng'
                    ? 'Kiểm kê'
                    : action
        const reason = order || !parts[0]?.includes(' → ') ? note : parts.slice(1).join(' · ')
        return {
          r,
          v,
          after,
          before: balance,
          date,
          delta,
          type,
          reason,
          time: movementTime(date),
          key: JSON.stringify([r.id, v.id, i]),
        }
      })
    })
    .sort((a, b) => b.time - a.time)
  const detail = rows.find((x) => x.key === selected)
  const shown = rows.filter(
    (x) =>
      (!kind || kind === x.type) &&
      (!from || x.time >= Date.parse(from + 'T00:00:00')) &&
      (!to || (x.time && x.time <= Date.parse(to + 'T23:59:59.999'))) &&
      [x.r.name, x.v.sku, ...x.v.attrs, x.reason]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  return (
    <div className="stock-history">
      <div className="linebar" onChange={() => setLimit(20)}>
        <input
          type="search"
          aria-label="Tìm lịch sử kho"
          placeholder="Sản phẩm, SKU, mã đơn, lý do…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Loại giao dịch kho"
          value={kind}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Tất cả giao dịch</option>
          {[...new Set(rows.map((x) => x.type))].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <label>
          Từ ngày{' '}
          <input type="date" value={from} max={to} onChange={(e) => start(e.target.value)} />
        </label>
        <label>
          Đến ngày <input type="date" value={to} min={from} onChange={(e) => end(e.target.value)} />
        </label>
        <button
          onClick={() => {
            search('')
            filter('')
            start('')
            end('')
            setLimit(20)
          }}
        >
          Đặt lại
        </button>
      </div>
      <div className="linebar">
        <strong aria-live="polite">{shown.length} giao dịch</strong>
        <small>
          {from && to && from > to
            ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'
            : 'Mới nhất trước · Dữ liệu mô phỏng trên trình duyệt'}
        </small>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {[
                'Thời gian',
                'Sản phẩm / SKU',
                'Giao dịch',
                'Trước',
                'Thay đổi',
                'Sau',
                'Lý do / Mã đơn',
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, limit).map((x) => (
              <tr key={x.key} onClick={() => pick(x.key)}>
                <td>{x.date}</td>
                <td>
                  <button className="movement-open" onClick={() => pick(x.key)}>
                    {x.r.name} ↗
                  </button>
                  <br />
                  <small>
                    {x.v.sku} · {x.v.attrs.join(' · ')}
                  </small>
                </td>
                <td>{x.type}</td>
                <td>{x.before}</td>
                <td>
                  <strong className={x.delta < 0 ? 'outgoing' : 'incoming'}>
                    {x.delta > 0 ? '+' : ''}
                    {x.delta}
                  </strong>
                </td>
                <td>
                  <strong>{x.after}</strong>
                </td>
                <td>{x.reason || '—'}</td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={7}>Không tìm thấy giao dịch phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {detail && (
        <dialog
          aria-label="Chi tiết giao dịch kho"
          className="catalog-popup"
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onCancel={() => pick('')}
        >
          <div className="linebar">
            <h2>Chi tiết giao dịch kho</h2>
            <span className="grow" />
            <button aria-label="Đóng" onClick={() => pick('')}>
              <X size={17} />
            </button>
          </div>
          <div className="movement-product">
            {detail.v.photo && <AdminImage src={detail.v.photo} alt="" />}
            <div>
              <strong>{detail.r.name}</strong>
              <p>{detail.v.sku}</p>
              {detail.v.attrs.join(' · ')}
            </div>
          </div>
          <div className="movement-stats">
            <div>
              Trước<strong>{detail.before}</strong>
            </div>
            <div>
              Thay đổi
              <strong className={detail.delta < 0 ? 'outgoing' : 'incoming'}>
                {detail.delta > 0 ? '+' : ''}
                {detail.delta}
              </strong>
            </div>
            <div>
              Sau<strong>{detail.after}</strong>
            </div>
          </div>
          <dl>
            <dt>Giao dịch</dt>
            <dd>{detail.type}</dd>
            <dt>Thời gian</dt>
            <dd>{detail.date}</dd>
            <dt>Lý do / Mã đơn</dt>
            <dd>{detail.reason || '—'}</dd>
          </dl>
          <Link to={'/admin/san-pham?id=' + encodeURIComponent(detail.r.id)}>Xem sản phẩm →</Link>
        </dialog>
      )}
      {limit < shown.length && (
        <button onClick={() => setLimit(limit + 20)}>Xem thêm ({shown.length - limit})</button>
      )}
    </div>
  )
}
