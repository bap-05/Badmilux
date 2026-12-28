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
import { Pencil, Plus, X } from 'lucide-react'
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
  function closeForm() {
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
      const delta =
        val('type') === 'Đặt số lượng'
          ? qty - v.stock
          : +val('qty') * (val('type') === 'Nhập' ? 1 : -1)
      if (!delta) return error('Số lượng chưa thay đổi.')
      if (!Number.isSafeInteger(delta + v.stock) || delta + v.stock < 0)
        return error('Không thể xuất vượt số lượng trong kho.')
      updated.stock += delta
      updated.history.unshift({
        date: new Date().toLocaleString('vi-VN'),
        delta,
        note: val('note') || val('type'),
      })
    } else {
      updated.sku = val('sku')
      updated.attrs = data.getAll('attrs').map((x) => String(x).trim())
      updated.price = +val('price')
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
    const available = next.reduce((sum, item) => sum + item.stock, 0)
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
                <td>{v.attrs.join(' · ')}</td>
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
                  <select name="type">
                    <option>Đặt số lượng</option>
                    <option>Nhập</option>
                    <option>Xuất</option>
                  </select>
                </label>
                <label>
                  Số lượng
                  <input type="number" name="qty" required min="0" placeholder="Nhập số lượng" />
                </label>
                <label>
                  Lý do
                  <input name="note" placeholder="Ví dụ: Kiểm kê" />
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
                    SKU
                    <input name="sku" required defaultValue={v.sku} />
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
