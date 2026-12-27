import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { Badge, DataTable } from '../components/ui'
import { fetchBrands, type CatalogBrand } from '../services/catalog'

export function AdminBrands() {
  const [result, setResult] = useState<CatalogBrand[] | 'error' | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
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

  const query = search.trim().toLocaleLowerCase('vi')
  const brands = Array.isArray(result)
    ? result.filter((brand) => brand.name.toLocaleLowerCase('vi').includes(query))
    : []

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Thương hiệu</h1>
          <p>Xem tên và logo đã lưu trong MySQL.</p>
        </div>
      </div>
      <section className="admin-panel">
        {result === null && <p role="status">Đang tải thương hiệu…</p>}
        {result === 'error' && <p role="alert">Chưa tải được thương hiệu. Hãy tải lại trang.</p>}
        {Array.isArray(result) && (
          <>
            <div className="admin-table-toolbar">
              <div>
                <Search size={18} />
                <input
                  aria-label="Tìm thương hiệu"
                  placeholder="Tìm thương hiệu…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <span>{brands.length} thương hiệu</span>
            </div>
            <DataTable headers={['Mã', 'Thương hiệu', 'Đường dẫn logo', 'Mô tả', 'Trạng thái']}>
              {brands.map((brand) => (
                <tr key={brand.id}>
                  <td className="row-id">{brand.id}</td>
                  <td>
                    <span className="cell-name">
                      {brand.logoUrl ? (
                        <img
                          className="brand-art"
                          alt=""
                          src={brand.logoUrl}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="initial">{brand.name[0]}</span>
                      )}
                      {brand.name}
                    </span>
                  </td>
                  <td className="brand-logo-url">{brand.logoUrl ?? '—'}</td>
                  <td>{brand.description ?? '—'}</td>
                  <td>
                    <Badge>{brand.active ? 'Hiển thị' : 'Ẩn'}</Badge>
                  </td>
                </tr>
              ))}
            </DataTable>
            {!brands.length && <p className="table-empty">Không tìm thấy thương hiệu phù hợp.</p>}
          </>
        )}
      </section>
    </>
  )
}
