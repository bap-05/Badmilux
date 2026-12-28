import { ImageEditor } from './AdminImages'
import { brandKey, mergeBrands, settings, demoBrands, type Brand } from './brandSettings'
import './BrandDialog.css'
import { useEffect, useState } from 'react'
import { Search, Plus, Eye, EyeOff, Pencil, ExternalLink, Package } from 'lucide-react'
import './BrandList.css'
import { useCatalog } from './adminData'
import { DataTable } from '../components/ui'
import { fetchBrands, type CatalogBrand } from '../services/catalog'

export function AdminBrands() {
  const [result, setResult] = useState<CatalogBrand[] | 'error' | null>(
    import.meta.env.VITE_API_BASE_URL ? null : demoBrands,
  )
  const [editing, setEditing] = useState<Brand | null>(null)
  const [confirming, confirm] = useState(false)
  const [word, typeWord] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  function open(b: Brand) {
    setEditing(b)
    confirm(false)
    typeWord('')
    fail('')
  }
  const all = Array.isArray(result) ? mergeBrands(result) : []
  function save() {
    if (!editing || busy) return
    const name = editing.name.trim()
    if (
      !name ||
      all.some(
        (x) =>
          x.original !== editing.original &&
          [x.name, x.original].some((n) => n.toLowerCase() === name.toLowerCase()),
      )
    )
      return fail('Tên thương hiệu trống hoặc đã tồn tại.')
    if (!editing.active && all.find((x) => x.original === editing.original)?.active) {
      if (!confirming) {
        fail('')
        confirm(true)
        return
      }
      if (word !== 'confirm') return
    }
    try {
      localStorage.setItem(
        brandKey,
        JSON.stringify([
          ...settings().filter((x) => x.original !== editing.original),
          { ...editing, name, original: editing.original || name },
        ]),
      )
      setEditing(null)
    } catch {
      fail('Không thể lưu. Hãy thử logo nhỏ hơn hoặc kiểm tra bộ nhớ trình duyệt.')
    }
  }
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!import.meta.env.VITE_API_BASE_URL) {
      return
    }
    const controller = new AbortController()
    fetchBrands(controller.signal)
      .then((brands) => {
        if (!controller.signal.aborted) setResult(brands)
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult('error')
      })
    return () => controller.abort()
  }, [])

  const [catalog] = useCatalog()
  const [filter, setFilter] = useState(0)
  const active = all.filter((b) => b.active).length
  const query = search.trim().toLocaleLowerCase('vi')
  const brands = Array.isArray(result)
    ? all.filter(
        (brand) =>
          (filter === 0 || brand.active === (filter === 1)) &&
          brand.name.toLocaleLowerCase('vi').includes(query),
      )
    : []

  return (
    <div className="brand-manager">
      <div className="admin-page-heading">
        <div>
          <h1>Thương hiệu</h1>
          <p>Quản lý logo và hiển thị thương hiệu trên cửa hàng.</p>
        </div>
        <button
          className="solid"
          disabled={!Array.isArray(result)}
          onClick={() =>
            open({
              id: 'B-' + crypto.randomUUID().slice(0, 6),
              original: '',
              name: '',
              description: '',
              logoUrl: null,
              active: true,
            })
          }
        >
          <Plus size={17} /> Thêm thương hiệu
        </button>
      </div>
      {editing && (
        <dialog
          className="catalog-popup"
          aria-label={
            confirming ? 'Xác nhận ẩn' : editing.original ? 'Sửa thương hiệu' : 'Thêm thương hiệu'
          }
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onCancel={() => setEditing(null)}
        >
          <form
            className="stack-form"
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
          >
            {confirming ? (
              <>
                <h2>Ẩn thương hiệu {editing.name}?</h2>
                <p>
                  Toàn bộ sản phẩm và biến thể của {editing.original} sẽ bị ẩn khỏi danh mục cửa
                  hàng trên trình duyệt này. Dữ liệu kho vẫn được giữ nguyên.
                </p>
                <label>
                  Nhập <strong>confirm</strong> để tiếp tục
                  <input
                    autoComplete="off"
                    value={word}
                    onChange={(e) => typeWord(e.target.value)}
                  />
                </label>
              </>
            ) : (
              <>
                <h2>{editing.original ? 'Sửa thương hiệu' : 'Thêm thương hiệu'}</h2>
                <label>
                  Tên thương hiệu
                  <input
                    required
                    maxLength={150}
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </label>
                <label>
                  Mô tả
                  <textarea
                    value={editing.description || ''}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  />
                </label>
                <ImageEditor
                  single
                  items={editing.logoUrl ? [editing.logoUrl] : []}
                  busy={busy}
                  wait={wait}
                  change={(a) => setEditing({ ...editing, logoUrl: a[0] || null })}
                />
                <label>
                  Trạng thái
                  <select
                    value={editing.active ? 'Hiển thị' : 'Ẩn'}
                    onChange={(e) =>
                      setEditing({ ...editing, active: e.target.value === 'Hiển thị' })
                    }
                  >
                    <option>Hiển thị</option>
                    <option>Ẩn</option>
                  </select>
                </label>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="linebar">
              <button type="button" onClick={() => setEditing(null)}>
                Hủy
              </button>
              <button className="solid" disabled={busy || (confirming && word !== 'confirm')}>
                {confirming ? 'Xác nhận ẩn' : 'Lưu thương hiệu'}
              </button>
            </div>
          </form>
        </dialog>
      )}
      <section className="admin-panel">
        {result === null && <p role="status">Đang tải thương hiệu…</p>}
        {result === 'error' && <p role="alert">Chưa tải được thương hiệu. Hãy tải lại trang.</p>}
        {Array.isArray(result) && (
          <>
            <div className="brand-tools">
              <div className="brand-tabs">
                {['Tất cả', 'Đang hiển thị', 'Đã ẩn'].map((label, i) => (
                  <button key={label} aria-pressed={filter === i} onClick={() => setFilter(i)}>
                    {label} <span>{[all.length, active, all.length - active][i]}</span>
                  </button>
                ))}
              </div>
              <label className="brand-search">
                <Search size={17} />
                <input
                  type="search"
                  aria-label="Tìm thương hiệu"
                  placeholder="Tìm thương hiệu…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
            </div>
            <DataTable headers={['Thương hiệu', 'Sản phẩm', 'Logo', 'Trạng thái', 'Thao tác']}>
              {brands.map((b) => (
                <tr key={b.id}>
                  <td>
                    <div className="brand-info">
                      <div className="brand-mark">
                        {b.logoUrl ? <img alt="" src={b.logoUrl} /> : b.name[0]}
                      </div>
                      <div>
                        <strong>{b.name}</strong>
                        <small>
                          Mã {b.id}
                          {b.description && ' · ' + b.description}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="brand-count">
                      <Package size={16} />
                      {catalog.filter((p) => p.brand === b.original || p.brand === b.name).length}
                    </span>
                  </td>
                  <td>
                    {b.logoUrl && /^(https?:[/][/]|[/][^/])/i.test(b.logoUrl) ? (
                      <a className="brand-count" target="_blank" rel="noreferrer" href={b.logoUrl}>
                        Xem logo <ExternalLink size={14} />
                      </a>
                    ) : b.logoUrl ? (
                      'Ảnh từ máy'
                    ) : (
                      'Chưa có'
                    )}
                  </td>
                  <td>
                    <span className="brand-state" data-active={b.active}>
                      {b.active ? 'Hiển thị' : 'Đã ẩn'}
                    </span>
                  </td>
                  <td>
                    <div className="brand-actions">
                      <button onClick={() => open(b)}>
                        <Pencil size={15} />
                        Sửa
                      </button>
                      <button
                        onClick={() => {
                          open({ ...b, active: !b.active })
                          confirm(b.active)
                        }}
                      >
                        {b.active ? <EyeOff size={15} /> : <Eye size={15} />}
                        {b.active ? 'Ẩn' : 'Hiện lại'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
            {!brands.length && <p className="table-empty">Không tìm thấy thương hiệu phù hợp.</p>}
            <footer>
              {brands.length} / {all.length} thương hiệu · Thay đổi được lưu trên trình duyệt này
            </footer>
          </>
        )}
      </section>
    </div>
  )
}
