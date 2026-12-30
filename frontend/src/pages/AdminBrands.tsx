import { ImageEditor } from './AdminImages'
import { useAdminCatalog, type AdminBrand } from '../services/adminCatalog'
import { productError } from '../services/adminProducts'
import { DeleteCatalogEntry } from './DeleteCatalogEntry'
import './BrandDialog.css'
import { X } from 'lucide-react'
import { useState } from 'react'
import { Search, Plus, Eye, EyeOff, Pencil, ExternalLink, Package } from 'lucide-react'
import './BrandList.css'
import { DataTable } from '../components/ui'

export function AdminBrands() {
  const {
    entries: all,
    loading,
    error: loadError,
    reload,
    save: saveBrand,
    remove,
  } = useAdminCatalog('brands')
  const [editing, setEditing] = useState<AdminBrand | null>(null)
  const [confirming, confirm] = useState(false)
  const [word, typeWord] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  function open(b: AdminBrand) {
    setEditing(b)
    confirm(false)
    typeWord('')
    fail('')
  }
  async function save() {
    if (!editing || busy) return
    const name = editing.name.trim()
    if (
      !name ||
      all.some((x) => x.id !== editing.id && x.name.toLowerCase() === name.toLowerCase())
    )
      return fail('Tên thương hiệu trống hoặc đã tồn tại.')
    if (!editing.active && all.find((x) => x.id === editing.id)?.active) {
      if (!confirming) {
        fail('')
        confirm(true)
        return
      }
      if (word !== 'confirm') return
    }
    wait(true)
    fail('')
    try {
      await saveBrand(editing.id, {
        name,
        logoUrl: editing.logoUrl,
        active: editing.active,
        description: editing.description,
      })
      setEditing(null)
      setSearch('')
      setFilter(0)
    } catch (err) {
      fail(productError(err))
    } finally {
      wait(false)
    }
  }
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState(0)
  const active = all.filter((b) => b.active).length
  const query = search.trim().toLocaleLowerCase('vi')
  const brands = all.filter(
    (brand) =>
      (filter === 0 || brand.active === (filter === 1)) &&
      brand.name.toLocaleLowerCase('vi').includes(query),
  )

  return (
    <div className="brand-manager">
      <div className="admin-page-heading">
        <div>
          <h1>Thương hiệu</h1>
          <p>Quản lý logo và hiển thị thương hiệu trên cửa hàng.</p>
        </div>
        <button
          className="solid"
          disabled={loading || !!loadError}
          onClick={() =>
            open({
              id: 0,
              productCount: 0,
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
          className="catalog-popup catalog-editor"
          aria-label={
            confirming ? 'Xác nhận ẩn' : editing.id ? 'Sửa thương hiệu' : 'Thêm thương hiệu'
          }
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onCancel={(e) => (busy ? e.preventDefault() : setEditing(null))}
        >
          <form
            className="catalog-form"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <button
              className="catalog-close"
              aria-label="Đóng"
              type="button"
              disabled={busy}
              onClick={() => setEditing(null)}
            >
              <X size={18} />
            </button>
            {confirming ? (
              <>
                <h2>Ẩn thương hiệu {editing.name}?</h2>
                <p>
                  Toàn bộ sản phẩm và biến thể của {editing.name} sẽ bị ẩn trên cửa hàng. Dữ liệu
                  kho vẫn được giữ nguyên.
                </p>
                <label>
                  <span>
                    Nhập <strong>confirm</strong> để tiếp tục
                  </span>
                  <input
                    autoComplete="off"
                    value={word}
                    onChange={(e) => typeWord(e.target.value)}
                  />
                </label>
              </>
            ) : (
              <>
                <h2>{editing.id ? 'Sửa thương hiệu' : 'Thêm thương hiệu'}</h2>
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
                    rows={3}
                    placeholder="Nhập mô tả (tùy chọn)"
                    value={editing.description || ''}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  />
                </label>
                <ImageEditor
                  single
                  remote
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
              <button type="button" disabled={busy} onClick={() => setEditing(null)}>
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
        {loading && <p role="status">Đang tải thương hiệu…</p>}
        {loadError && (
          <p role="alert">
            {loadError} <button onClick={() => void reload()}>Thử lại</button>
          </p>
        )}
        {!loading && !loadError && (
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
                      {b.productCount}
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
                      <DeleteCatalogEntry name={b.name} remove={() => remove(b.id)} />
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
            {!brands.length && <p className="table-empty">Không tìm thấy thương hiệu phù hợp.</p>}
            <footer>
              {brands.length} / {all.length} thương hiệu
            </footer>
          </>
        )}
      </section>
    </div>
  )
}
