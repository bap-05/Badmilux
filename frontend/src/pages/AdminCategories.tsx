import { useState } from 'react'
import { ChevronRight, ChevronDown, Plus } from 'lucide-react'
import { useAdminData } from './adminData'
import { adminResources, type AdminRow } from '../mocks/admin'
import { ancestors, categoryKey } from './categoryTree'
import { DataTable } from '../components/ui'
import './BrandDialog.css'
import './BrandList.css'
export function CategoryTree() {
  const [rows, save] = useAdminData(categoryKey, adminResources['danh-muc'].rows)
  const [closed, collapse] = useState<string[]>([])
  const [draft, edit] = useState<AdminRow | null>(null)
  const [q, search] = useState('')
  const [word, type] = useState('')
  const original = rows.find((r) => r.id === draft?.id)
  const hiding = draft?.status === 'Ẩn' && original?.status !== 'Ẩn'
  const duplicate = rows.some(
    (r) => r.id !== draft?.id && r.name.toLowerCase() === draft?.name.trim().toLowerCase(),
  )
  function open(r: AdminRow) {
    edit(r)
    type('')
  }
  function branch(parent = '', depth = 0): AdminRow[] {
    return rows
      .filter((r) => (r.parent || '') === parent)
      .flatMap((r) => [r, ...(!q && closed.includes(r.id) ? [] : branch(r.id, depth + 1))])
  }
  const visible = branch().filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div className="brand-manager">
      <div className="admin-page-heading">
        <h1>Danh mục</h1>
        <button
          className="solid"
          onClick={() =>
            open({ id: 'C-' + crypto.randomUUID().slice(0, 8), name: '', status: 'Hiển thị' })
          }
        >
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
                  </div>
                </td>
              </tr>
            )
          })}
        </DataTable>
      </section>
      {draft && (
        <dialog
          className="catalog-popup"
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onCancel={() => edit(null)}
        >
          <form
            className="stack-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (!draft.name.trim() || duplicate || (hiding && word !== 'confirm')) return
              const next = {
                ...draft,
                name: draft.name.trim(),
                original: original?.original || original?.name || draft.name.trim(),
              }
              if (save(original ? rows.map((r) => (r.id === next.id ? next : r)) : [...rows, next]))
                edit(null)
            }}
          >
            <h2>{original ? 'Chỉnh sửa' : 'Thêm'} danh mục</h2>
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
                Toàn bộ danh mục con và sản phẩm bên trong sẽ bị ẩn. Nhập confirm để tiếp tục
                <input autoComplete="off" value={word} onChange={(e) => type(e.target.value)} />
              </label>
            )}
            <div className="linebar">
              <button type="button" onClick={() => edit(null)}>
                Hủy
              </button>
              <button className="solid" disabled={duplicate || (!!hiding && word !== 'confirm')}>
                {hiding ? 'Xác nhận ẩn' : 'Lưu danh mục'}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  )
}
