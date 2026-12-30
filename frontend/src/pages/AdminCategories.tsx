import { X } from 'lucide-react'
import { useState } from 'react'
import { ChevronRight, ChevronDown, Plus } from 'lucide-react'
import { useAdminCatalog } from '../services/adminCatalog'
import { productError } from '../services/adminProducts'
import type { AdminRow } from '../mocks/admin'
import { ancestors } from './categoryTree'
import { DeleteCatalogEntry } from './DeleteCatalogEntry'
import { DataTable } from '../components/ui'
import './BrandDialog.css'
import './BrandList.css'
export function CategoryTree() {
  const { entries, save, remove, loading, error, reload } = useAdminCatalog('categories')
  const rows: AdminRow[] = entries.map((entry) => ({
    id: String(entry.id),
    name: entry.name,
    status: entry.active ? 'Hiển thị' : 'Ẩn',
    parent: String(entry.parentId ?? ''),
    description: entry.description ?? '',
  }))
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const [closed, collapse] = useState<string[]>([])
  const [draft, edit] = useState<AdminRow | null>(null)
  const [q, search] = useState('')
  const [word, type] = useState('')
  const original = rows.find((r) => r.id === draft?.id)
  const hiding = draft?.status === 'Ẩn' && original?.status === 'Hiển thị'
  const duplicate = rows.some(
    (r) => r.id !== draft?.id && r.name.toLowerCase() === draft?.name.trim().toLowerCase(),
  )
  function open(r: AdminRow) {
    edit(r)
    setIssue('')
    type('')
  }
  function branch(parent = ''): AdminRow[] {
    return rows
      .filter((r) => (r.parent || '') === parent)
      .flatMap((r) => [r, ...(!q && closed.includes(r.id) ? [] : branch(r.id))])
  }
  if (loading) return <p role="status">Đang tải danh mục…</p>
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={() => void reload()}>Thử lại</button>
      </p>
    )
  const visible = branch().filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div className="brand-manager">
      <div className="admin-page-heading">
        <h1>Danh mục</h1>
        <button className="solid" onClick={() => open({ id: '', name: '', status: 'Hiển thị' })}>
          <Plus size={16} />
          Thêm danh mục
        </button>
      </div>
      <section className="admin-panel">
        <div className="brand-tools">
          <label className="brand-search">
            <input
              type="search"
              placeholder="Tìm danh mục…"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {visible.length} danh mục
        </div>
        <DataTable headers={['Tên danh mục', 'Mô tả', 'Trạng thái', 'Thao tác']}>
          {visible.map((r) => {
            const path = ancestors(r, rows)
            const inherited = rows.some((p) => path.has(p.id) && p.status === 'Ẩn')
            const hasChildren = rows.some((p) => p.parent === r.id)
            return (
              <tr key={r.id}>
                <td>
                  <div className="brand-info" style={{ paddingLeft: path.size * 24 }}>
                    {hasChildren ? (
                      <button
                        disabled={!!q}
                        aria-label={'Thu gọn hoặc mở ' + r.name}
                        aria-expanded={!closed.includes(r.id)}
                        onClick={() =>
                          collapse(
                            closed.includes(r.id)
                              ? closed.filter((id) => id !== r.id)
                              : [...closed, r.id],
                          )
                        }
                      >
                        {closed.includes(r.id) ? (
                          <ChevronRight size={14} />
                        ) : (
                          <ChevronDown size={14} />
                        )}
                      </button>
                    ) : (
                      <span style={{ width: 44 }} />
                    )}
                    <strong>{r.name}</strong>
                  </div>
                </td>
                <td>{r.description || '—'}</td>
                <td>
                  <span className="brand-state" data-active={!inherited && r.status !== 'Ẩn'}>
                    {inherited ? 'Ẩn theo danh mục cha' : r.status}
                  </span>
                </td>
                <td>
                  <div className="brand-actions">
                    <button onClick={() => open(r)}>Sửa</button>
                    <button
                      onClick={() => open({ ...r, status: r.status === 'Ẩn' ? 'Hiển thị' : 'Ẩn' })}
                    >
                      {r.status === 'Ẩn' ? 'Hiện lại' : 'Ẩn'}
                    </button>
                    <DeleteCatalogEntry name={r.name} remove={() => remove(Number(r.id))} />
                  </div>
                </td>
              </tr>
            )
          })}
        </DataTable>
        {!visible.length && <p className="table-empty">Không tìm thấy danh mục phù hợp.</p>}
      </section>
      {draft && (
        <dialog
          className="catalog-popup catalog-editor"
          aria-labelledby="category-title"
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onCancel={(e) => (busy ? e.preventDefault() : edit(null))}
        >
          <form
            className="catalog-form"
            onInput={() => setIssue('')}
            onSubmit={async (e) => {
              e.preventDefault()
              if (busy || !draft.name.trim() || duplicate || (hiding && word !== 'confirm')) return
              setBusy(true)
              try {
                await save(Number(draft.id), {
                  name: draft.name.trim(),
                  parentId: Number(draft.parent) || null,
                  description: draft.description || null,
                  active: draft.status !== 'Ẩn',
                })
                collapse([])
                search('')
                edit(null)
              } catch (err) {
                setIssue(productError(err))
              } finally {
                setBusy(false)
              }
            }}
          >
            <button
              className="catalog-close"
              aria-label="Đóng"
              type="button"
              disabled={busy}
              onClick={() => edit(null)}
            >
              <X size={18} />
            </button>
            <h2 id="category-title">{original ? 'Chỉnh sửa' : 'Thêm'} danh mục</h2>
            <label>
              Tên danh mục
              <input
                required
                maxLength={150}
                value={draft.name}
                onChange={(e) => edit({ ...draft, name: e.target.value })}
              />
            </label>
            {duplicate && <small role="alert">Tên danh mục đã tồn tại.</small>}
            <label>
              Danh mục cha
              <select
                value={draft.parent || ''}
                onChange={(e) => edit({ ...draft, parent: e.target.value })}
              >
                <option value="">Không có · Danh mục gốc</option>
                {rows
                  .filter((r) => r.id !== draft.id && !ancestors(r, rows).has(draft.id))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Mô tả
              <textarea
                rows={3}
                placeholder="Nhập mô tả (tùy chọn)"
                value={draft.description || ''}
                onChange={(e) => edit({ ...draft, description: e.target.value })}
              />
            </label>
            <label>
              Trạng thái
              <select
                value={draft.status}
                onChange={(e) => {
                  type('')
                  edit({ ...draft, status: e.target.value })
                }}
              >
                <option>Hiển thị</option>
                <option>Ẩn</option>
              </select>
            </label>
            {hiding && (
              <label>
                <span>
                  Toàn bộ danh mục con và sản phẩm bên trong sẽ bị ẩn. Nhập <strong>confirm</strong>{' '}
                  để tiếp tục
                </span>
                <input autoComplete="off" value={word} onChange={(e) => type(e.target.value)} />
              </label>
            )}
            {issue && (
              <p role="alert" className="form-issue">
                {issue}
              </p>
            )}
            <div className="linebar">
              <button type="button" disabled={busy} onClick={() => edit(null)}>
                Hủy
              </button>
              <button
                className="solid"
                disabled={
                  busy || !draft.name.trim() || duplicate || (!!hiding && word !== 'confirm')
                }
              >
                {hiding ? 'Xác nhận ẩn' : 'Lưu danh mục'}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  )
}
