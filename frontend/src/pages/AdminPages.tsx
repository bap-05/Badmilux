import {PaymentMethods} from './AdminPaymentMethods'
import { ProductArt } from '../components/ProductArt'
import { products as storeProducts } from '../mocks/catalog'
import { productOptions, campaignState, usePromotion } from '../utils/promotions'
import { TicketPercent, CalendarDays } from 'lucide-react'
import { ImageEditor, AdminImage } from './AdminImages'
import { AdminVariants } from './AdminVariants'
import { AdminBanner } from './AdminBanner'
import { AdminBrands } from './AdminBrands'
import { catalogMediaUrl } from '../utils/catalogMedia'
import { Alerts, Emails, useReadNotes, chatNote, useMailbox, type Chat } from './AdminInbox'
import { useCatalog, useAdminData, variants, imageFile, images } from './adminData'
import { useSearchParams } from 'react-router-dom'
import { AdminCommerce } from './AdminCommerce'
import { useState, type FormEvent } from 'react'
import { Link, useParams, useLocation, useOutletContext } from 'react-router-dom'
import {
  Banknote,
  ShoppingBag,
  UsersRound,
  Package,
  Download,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  Search,
  Send,
  CheckCheck,
} from 'lucide-react'
import { adminResources, conversationSeeds, type AdminRow } from '../mocks/admin'
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  Input,
  Modal,
  Pagination,
  Select,
} from '../components/ui'
import { money } from '../utils/format'
import { useShop } from '../stores/shop'
import { useLocalData } from '../hooks/useLocalData'

export function DashboardPage() {
  const [orders] = useLocalData('badmilux-admin-don-hang', adminResources['don-hang'].rows)
  const [stock] = useCatalog()
  const [payments] = useLocalData('badmilux-admin-thanh-toan', adminResources['thanh-toan'].rows)
  const [resolved] = useLocalData<string[]>('badmilux-admin-resolved', [])
  const tasks = [
    [
      'don-hang',
      'Chờ xác nhận',
      orders.filter((r) => r.status === 'Chờ xác nhận').length,
      ShoppingBag,
    ],
    [
      'kho',
      'Sắp hết hàng',
      stock.filter((r) => variants(r).some((v) => v.stock - v.held < 15)).length,
      Package,
    ],
    [
      'thanh-toan',
      'Chờ thanh toán',
      payments.filter((r) => r.status === 'Chờ xử lý').length,
      Banknote,
    ],
    [
      'hoi-thoai',
      'Hội thoại mở',
      conversationSeeds.filter((r) => !resolved.includes(r.id)).length,
      UsersRound,
    ],
  ] as const
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(
        ['\ufeffMốc,Doanh thu (VND)\n' + buckets.map((b) => b.key + ',' + b.value).join('\n')],
        { type: 'text/csv;charset=utf-8' },
      ),
    )
    a.download = 'Badmilux-' + start + '_' + end + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const today = new Date()
  const dateKey = (date: Date) =>
    [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-')
  const endToday = dateKey(today)
  const daysAgo = (offset: number) =>
    dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset))
  const [period, setPeriod] = useState('Tuần này')
  const [from, setFrom] = useState(daysAgo((today.getDay() + 6) % 7)),
    [until, setUntil] = useState(endToday)
  const custom = period === 'Lựa chọn thời gian'
  const starts: Record<string, string> = {
    'Tuần này': daysAgo((today.getDay() + 6) % 7),
    'Tháng này': daysAgo(today.getDate() - 1),
  }
  const start = custom ? from : starts[period],
    end = custom ? until : endToday
  const valid = Boolean(start && end && start <= end && end <= endToday)
  const selected = orders
    .filter((o) => valid && o.date >= start && o.date <= end)
    .sort((a, b) => b.date.localeCompare(a.date))
  const sales = selected.filter((o) => o.status !== 'Đã hủy')
  const total = sales.reduce((sum, o) => sum + Number(o.total), 0)
  const first = Date.parse(start),
    day = 86400000
  const days = valid ? Math.round((Date.parse(end) - first) / day) + 1 : 0
  const width = Math.max(1, Math.ceil(days / 7))
  const buckets = Array.from({ length: Math.ceil(days / width) }, (_, index) => {
    const key = new Date(first + index * width * day).toISOString().slice(0, 10)
    return { key, value: 0 }
  })
  sales.forEach((o) => {
    const bucket = buckets[Math.floor((Date.parse(o.date) - first) / day / width)]
    if (bucket) bucket.value += Number(o.total)
  })
  const data = {
    labels: buckets.map((b) => b.key.slice(5).split('-').reverse().join('/')),
    values: buckets.map((b) => b.value / 1000000),
  }
  const max = Math.max(1, ...data.values) * 1.15
  const ranking = stock.map((p) => {
    const seed = Array.from(p.id).reduce((hash, c) => (hash * 31 + c.charCodeAt(0)) >>> 0, 7)
    const cycle = (n: number) => Math.floor(n / 7) * 21 + ((n % 7) * ((n % 7) - 1)) / 2
    const offset = valid ? Math.floor(first / day) + 10000000 + (seed % 7) : 0
    return {
      p,
      sold: sales.filter((o) => o.productId === p.id).length,
      views: days * (1 + (seed % 13)) + cycle(offset + days) - cycle(offset),
    }
  })
  const points = data.values
    .map(
      (value, index) =>
        `${45 + (index * 630) / Math.max(1, data.values.length - 1)},${220 - (value / max) * 180}`,
    )
    .join(' ')
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Tổng quan</h1>
        </div>
        <div className="period">
          <div role="group" aria-label="Khoảng thời gian" className="range-buttons">
            {[...Object.keys(starts), 'Lựa chọn thời gian'].map((label) => (
              <button key={label} aria-pressed={period === label} onClick={() => setPeriod(label)}>
                {label}
              </button>
            ))}
          </div>

          <label>
            Từ ngày{' '}
            <input
              type="date"
              max={endToday}
              readOnly={!custom}
              value={start}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            Đến ngày{' '}
            <input
              type="date"
              min={start}
              max={endToday}
              readOnly={!custom}
              value={end}
              onChange={(e) => setUntil(e.target.value)}
            />
          </label>
          {!valid && <span role="alert">Chọn khoảng ngày hợp lệ đến hôm nay.</span>}
          <Button disabled={!valid} onClick={download}>
            <Download size={16} />
            Xuất báo cáo
          </Button>
        </div>
      </div>
      <div className="metric-grid">
        {[
          {
            label: 'Doanh thu',
            value: money(total),
            change: 'Tổng trong kỳ',
            icon: Banknote,
          },
          {
            label: 'Đơn hàng',
            value: sales.length,
            change: 'Trong kỳ',
            icon: ShoppingBag,
          },
          {
            label: 'Khách hàng',
            value: new Set(sales.map((o) => o.email || o.name)).size,
            change: 'Đã mua hàng',
            icon: UsersRound,
          },
          {
            label: 'Giá trị đơn TB',
            value: money(
              Math.round(
                (data.values.reduce((a, b) => a + b, 0) * 1000000) / Math.max(1, sales.length),
              ),
            ),
            change: 'Trên mỗi đơn',
            icon: Package,
          },
        ].map((item, i) => (
          <div className="metric-card" key={item.label}>
            <div>
              <span>{item.label}</span>
              <item.icon size={21} />
            </div>
            <strong>{item.value}</strong>
            <small>{item.change}</small>
            <svg aria-hidden="true" viewBox="0 0 200 32" preserveAspectRatio="none">
              <path
                d={
                  [
                    'M0 27 Q25 7 42 18 T80 16 T126 12 T165 10 T200 3',
                    'M0 26 L32 15 L60 20 L92 8 L120 16 L160 5 L180 9 L200 2',
                    'M0 28 Q15 10 35 21 T80 14 T130 15 Q155 25 170 12 T200 12',
                    'M0 22 L20 26 L54 11 L83 19 L100 9 L134 15 L180 3 L200 7',
                  ][i]
                }
                stroke="currentColor"
                fill="none"
                strokeWidth="2"
              />
            </svg>
          </div>
        ))}
      </div>
      <div className="dashboard-middle">
        <section className="admin-panel revenue-panel">
          <div className="panel-heading">
            <div>
              <h2>Biểu đồ doanh thu</h2>
              <p>Doanh thu · Triệu đồng</p>
            </div>
            <Badge>Doanh thu</Badge>
          </div>
          <svg
            viewBox="0 0 740 270"
            className="revenue-chart"
            role="img"
            aria-label={`Biểu đồ doanh thu ${period}`}
          >
            <defs>
              <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#c8f45d" stopOpacity=".4" />
                <stop offset="1" stopColor="#c8f45d" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <line
                  x1="45"
                  y1={40 + i * 60}
                  x2="700"
                  y2={40 + i * 60}
                  stroke="var(--border)"
                  strokeDasharray="4 5"
                />
                <text x="7" y={44 + i * 60} fontSize="12" fill="var(--muted)">
                  {Math.round((max * (3 - i)) / 3)}
                </text>
              </g>
            ))}
            <polygon points={`45,220 ${points} 675,220`} fill="url(#revenue-fill)" />
            <polyline
              points={points}
              stroke="var(--line)"
              strokeWidth="3"
              fill="none"
              strokeLinejoin="round"
            />
            {data.values.map((value, index) => (
              <g key={index}>
                <circle
                  cx={45 + (index * 630) / Math.max(1, data.values.length - 1)}
                  cy={220 - (value / max) * 180}
                  r="5"
                  fill="var(--line)"
                  stroke="#fff"
                  strokeWidth="2"
                >
                  <title>{money(value * 1000000)}</title>
                </circle>
                <text
                  x={45 + (index * 630) / Math.max(1, data.values.length - 1)}
                  y="252"
                  textAnchor="middle"
                  fontSize="12"
                  fill="var(--muted)"
                >
                  {data.labels[index]}
                </text>
              </g>
            ))}
          </svg>
          <details className="chart-data">
            <summary>Xem dữ liệu biểu đồ</summary>
            <DataTable headers={['Mốc thời gian', 'Triệu đồng']}>
              {data.values.map((value, index) => (
                <tr key={index}>
                  <td>{data.labels[index]}</td>
                  <td>{value}</td>
                </tr>
              ))}
            </DataTable>
          </details>
        </section>
        <section className="admin-panel queue">
          <h2>Cần xử lý</h2>
          {tasks.map(([key, label, count, Icon]) => (
            <Link key={key} to={'/admin/' + key}>
              <Icon size={19} />
              {label}
              <strong>{count}</strong>
              <ChevronRight size={16} />
            </Link>
          ))}
        </section>
      </div>
      <div className="dashboard-bottom">
        <section className="admin-panel">
          <div className="panel-heading">
            <h2>Đơn hàng gần đây</h2>
            <Link className="text-link" to="/admin/don-hang">
              Xem tất cả
            </Link>
          </div>
          <DataTable headers={['Mã đơn', 'Khách hàng', 'Giá trị', 'Trạng thái']}>
            {selected.slice(0, 4).map((row) => (
              <tr key={row.id}>
                <td>
                  <Link to={'/admin/don-hang?id=' + row.id}>{row.id}</Link>
                </td>
                <td>{row.name}</td>
                <td>{money(Number(row.total))}</td>
                <td>
                  <Badge>{row.status}</Badge>
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
      </div>
      <div className="dashboard-bottom">
        {(['sold', 'views'] as const).map((metric) => {
          const top = ranking
            .filter((r) => r[metric] > 0)
            .sort((a, b) => b[metric] - a[metric])
            .slice(0, 5)
          return (
            <section className="admin-panel" key={metric}>
              <h2>{metric === 'sold' ? 'Sản phẩm bán chạy' : 'Sản phẩm được xem nhiều'}</h2>
              {metric === 'views' && <small>Lượt xem mô phỏng</small>}
              {top.length ? (
                <DataTable headers={['Sản phẩm', metric === 'sold' ? 'Đơn mua' : 'Lượt xem']}>
                  {top.map((r) => (
                    <tr key={r.p.id}>
                      <td>
                        <Link to={'/admin/san-pham?id=' + encodeURIComponent(r.p.id)}>
                          {r.p.name}
                        </Link>
                      </td>
                      <td>{r[metric].toLocaleString('vi-VN')}</td>
                    </tr>
                  ))}
                </DataTable>
              ) : (
                <p>Chưa có dữ liệu trong kỳ.</p>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}
function ResourceTable({
  resourceKey,
  warehouse = false,
}: {
  resourceKey: string
  warehouse?: boolean
}) {
  const resource = adminResources[resourceKey],
    [stored, write] = useAdminData<AdminRow[]>(`badmilux-admin-${resourceKey}`, resource.rows)
  const [catalog, writeProducts] = useCatalog()
  const [rows, setRows] =
    resourceKey === 'san-pham' ? ([catalog, writeProducts] as const) : ([stored, write] as const)
  const { confirmOrder } = useMailbox()
  const currentRole=useOutletContext<string>(); const readonly=resourceKey==='thanh-toan'
  const [search, setSearch] = useState(new URLSearchParams(useLocation().search).get('q') || ''),
    [page, setPage] = useState(1),
    [logo, setLogo] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [editing, setEditing] = useState<AdminRow | null>(null),
    [open, setOpen] = useState(false),
    [deleting, setDeleting] = useState<AdminRow | null>(null)
  const notify = useShop((state) => state.notify),
    filtered = rows.filter((row) =>
      Object.values(row).join(' ').toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')),
    ),
    total = Math.ceil(filtered.length / 8),
    currentPage = Math.min(page, total || 1)
  usePromotion()
  const promo = resourceKey === 'khuyen-mai'
  const brandLogo = (r: AdminRow) =>
    catalogMediaUrl(
      r.logo ??
        (r.name === 'Kawasaki' ? '/admin/Kawasaki.png' : undefined) ??
        (['Yonex', 'Mizuno', 'Li-Ning', 'Victor'].includes(r.name) ? '/admin/' + r.name + '.svg' : ''),
    )
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget),
      row: AdminRow = {
        ...editing,
        id: editing?.id ?? `BL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      }
    if (busy) return
    if (resourceKey === 'thuong-hieu') row.logo = logo[0] || ''
    resource.fields.forEach((field) => (row[field.key] = String(data.get(field.key))))
    if (promo) {
      row.start = String(data.get('start'))
      row.overrides = String(data.get('overrides') || '{}')
      if (!(Date.parse(row.start) < Date.parse(row.end)))
        return notify('Thời điểm kết thúc phải sau thời điểm bắt đầu.')
      const conflict = rows.find(
        (r) => r.id !== row.id && r.start && r.start < row.end && row.start < r.end,
      )
      if (conflict) return notify('Trùng lịch với chương trình ' + conflict.name)
    }
    if (resourceKey === 'don-hang')
      for (const k of ['email', 'phone', 'address', 'productId']) row[k] = String(data.get(k) || '')
    if (
      !setRows(editing ? rows.map((item) => (item.id === editing.id ? row : item)) : [row, ...rows])
    )
      return
    if (resourceKey === 'don-hang' && editing?.status !== row.status) confirmOrder(row)
    setOpen(false)
    notify(`Đã ${editing ? 'cập nhật' : 'thêm'} ${resource.singular} trong dữ liệu`)
  }
  if(resourceKey==='thanh-toan')return <><div className="admin-page-heading"><h1>Thanh toán</h1></div><PaymentMethods canManage={['Admin chính','Admin tạm thời'].includes(currentRole)}/></>
  return (
    <>
      {resourceKey === 'san-pham' || resourceKey === 'don-hang' ? (
        <AdminCommerce
          kind={resourceKey}
          rows={rows}
          save={setRows}
          onOrder={(r) => {
            setEditing(r)
            setOpen(true)
          }}
          remove={setDeleting}
        />
      ) : (
        <>
          <div className="admin-page-heading">
            <div>
              <p className="eyebrow">WORKSPACE / {resourceKey.toUpperCase()}</p>
              <h1>{warehouse ? 'Kho hàng' : resource.title}</h1>
              <p>
                {warehouse
                  ? 'Kiểm tra và điều chỉnh số lượng theo SKU. Cảnh báo khi còn dưới 15 sản phẩm.'
                  : resource.description}
              </p>
            </div>
            {!readonly && (
              <Button
                onClick={() => {
                  setLogo([])
                  setEditing(null)
                  setOpen(true)
                }}
              >
                <Plus size={18} /> Thêm {resource.singular}
              </Button>
            )}
          </div>
          <section className={promo ? 'admin-panel promo-panel' : 'admin-panel'}>
            <div className="admin-table-toolbar">
              <div>
                <Search size={18} />
                <input
                  aria-label={`Tìm ${resource.singular}`}
                  placeholder={`Tìm ${resource.singular}…`}
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setPage(1)
                  }}
                />
              </div>
              <span>{filtered.length} bản ghi</span>
            </div>
            <DataTable headers={['Mã', ...resource.fields.map((field) => field.label), 'Thao tác']}>
              {filtered.slice((currentPage - 1) * 8, currentPage * 8).map((row) => (
                <tr key={row.id}>
                  <td className="row-id">{row.id}</td>
                  {resource.fields.map((field) => (
                    <td key={field.key}>
                      {promo && field.key === 'code' ? (
                        <code className="promo-code">{row.code}</code>
                      ) : promo && field.key === 'value' ? (
                        <strong className="promo-rate">{row.value}%</strong>
                      ) : promo && field.key === 'end' ? (
                        new Date(row.end).toLocaleString('vi-VN')
                      ) : promo && field.key === 'name' ? (
                        <span className="promo-name">
                          <TicketPercent size={20} />
                          {row.name}
                        </span>
                      ) : promo && field.key === 'status' ? (
                        <span className="promo-state" data-status={campaignState(row)}>
                          {campaignState(row)}
                        </span>
                      ) : warehouse && field.key === 'stock' && Number(row.stock) < 15 ? (
                        <Badge tone="warm">{row.stock} · Sắp hết</Badge>
                      ) : field.key === 'status' ? (
                        <Badge>{row[field.key]}</Badge>
                      ) : field.key === 'price' || field.key === 'total' ? (
                        money(Number(row[field.key]))
                      ) : resourceKey === 'thuong-hieu' && field.key === 'name' ? (
                        <span className="cell-name">
                          {brandLogo(row) ? (
                            <AdminImage className="brand-art" alt="" src={brandLogo(row)} />
                          ) : (
                            <span className="initial">{row.name[0]}</span>
                          )}
                          {row.name}
                        </span>
                      ) : (
                        row[field.key]
                      )}
                    </td>
                  ))}
                  <td>
                    {!readonly && (
                      <div className="table-actions">
                        <button
                          className="icon-btn"
                          aria-label={`Sửa ${row.name ?? row.id}`}
                          onClick={() => {
                            setLogo(brandLogo(row) ? [brandLogo(row)] : [])
                            setEditing(row)
                            setOpen(true)
                          }}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          className="icon-btn"
                          aria-label={`Xóa ${row.name ?? row.id}`}
                          onClick={() => setDeleting(row)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
            {!filtered.length && <p className="table-empty">Không tìm thấy bản ghi phù hợp.</p>}
            <Pagination page={currentPage} total={total} onChange={setPage} />
          </section>
        </>
      )}
      <Modal
        className="admin-modal"
        open={open}
        onClose={() => setOpen(false)}
        title={`${editing ? 'Chỉnh sửa' : 'Thêm'} ${resource.singular}`}
      >
        <form className="stack-form" onSubmit={submit} key={editing?.id ?? 'new'}>
          {resourceKey === 'thuong-hieu' && (
            <ImageEditor single items={logo} change={setLogo} busy={busy} wait={wait} />
          )}
          {resourceKey === 'don-hang' && (
            <>
              <Input
                name="email"
                label="Email nhận xác nhận"
                type="email"
                defaultValue={editing?.email}
              />
              <Select name="productId" label="Sản phẩm" defaultValue={editing?.productId || ''}>
                <option value="">Chưa chọn</option>
                {catalog.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Input name="phone" label="Điện thoại" defaultValue={editing?.phone} />
              <Input name="address" label="Địa chỉ giao hàng" defaultValue={editing?.address} />
            </>
          )}
          {promo ? (
            <PromotionFields row={editing} />
          ) : (
            resource.fields.map((field) =>
              field.type === 'select' ? (
                <Select
                  key={field.key}
                  label={field.label}
                  name={field.key}
                  defaultValue={editing?.[field.key] ?? field.options?.[0]}
                  required
                >
                  {field.options?.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </Select>
              ) : (
                <Input
                  key={field.key}
                  label={field.label}
                  name={field.key}
                  type={field.type ?? 'text'}
                  defaultValue={editing?.[field.key]}
                  required
                  min={field.type === 'number' ? 0 : undefined}
                  max={field.key === 'value' ? 100 : undefined}
                  step={field.type === 'number' ? 1 : undefined}
                />
              ),
            )
          )}
          <div className="button-row">
            <Button variant="secondary" type="button" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button disabled={busy} type="submit">
              Lưu {resource.singular}
            </Button>
          </div>
          {!promo && <small>Kiểm tra thông tin trước khi lưu thay đổi.</small>}
        </form>
      </Modal>
      <Modal
        className="admin-modal"
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Xóa ${resource.singular}?`}
      >
        <p>
          Bạn đang xóa bản ghi <strong>{deleting?.name ?? deleting?.id}</strong> khỏi danh sách.
        </p>
        <div className="button-row">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Giữ lại
          </Button>
          <Button
            onClick={() => {
              setRows(rows.filter((item) => item.id !== deleting?.id))
              setDeleting(null)
              notify('Đã xóa bản ghi')
            }}
          >
            Xác nhận xóa
          </Button>
        </div>
      </Modal>
    </>
  )
}
export function AdminResourcePage() {
  const { resource } = useParams()
  const location = useLocation()
  if (resource === 'thuong-hieu' && import.meta.env.VITE_API_BASE_URL) return <AdminBrands />
  if (resource === 'banner') return <AdminBanner />
  if (resource === 'email') return <Emails />
  if (resource === 'thong-bao') return <Alerts page />
  if (resource === 'kho' || resource === 'bien-the')
    return (
      <div className="commerce">
        <AdminVariants key={resource + location.search} warehouse={resource === 'kho'} />
      </div>
    )
  return resource && Object.hasOwn(adminResources, resource) ? (
    <ResourceTable
      key={resource + (new URLSearchParams(location.search).get('q') || '')}
      resourceKey={resource}
    />
  ) : (
    <EmptyState title="Không tìm thấy mục quản trị" to="/admin" action="Về tổng quan" />
  )
}
export function ConversationsPage() {
  const [params, go] = useSearchParams()
  const [catalog] = useCatalog()
  const { orders } = useMailbox()
  const [read, mark] = useReadNotes()
  const [product, pick] = useState(catalog[0]?.id || '')
  const [qty, num] = useState(1)
  const [modes, changeMode] = useAdminData<Record<string, boolean>>('badmilux-admin-modes', {})
  const [conversations, setConversations] = useAdminData<Chat[]>(
      'badmilux-admin-conversations',
      conversationSeeds,
    ),
    selected = conversations.find((c) => c.id === params.get('id'))?.id || conversations[0].id,
    [message, setMessage] = useState(''),
    [query, setQuery] = useState(''),
    [resolved, setResolved] = useLocalData<string[]>('badmilux-admin-resolved', [])
  const current = conversations.find((item) => item.id === selected)!,
    notify = useShop((state) => state.notify)
  function deliver(text: string, image?: string, ai = false) {
    if (
      setConversations(
        conversations.map((c) =>
          c.id === selected
            ? { ...c, messages: [...c.messages, { own: true, text, image, ai }] }
            : c,
        ),
      )
    )
      setMessage('')
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (message.trim()) deliver(message.trim())
  }
  const suggestion = catalog.find((x) => x.id === product)
  const related = orders.filter((o) => o.name === current.name)

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">STAY CONNECTED</p>
          <h1>Tin nhắn</h1>
          <p>Theo dõi và trả lời các cuộc trò chuyện với khách hàng.</p>
        </div>
      </div>
      <div className="admin-conversations">
        <aside>
          <h2>Tin nhắn</h2>
          <Input
            label="Tìm hội thoại"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tên khách hàng…"
          />
          {conversations
            .filter((item) => item.name.toLowerCase().includes(query.toLowerCase()))
            .map((item) => (
              <button
                key={item.id}
                className={selected === item.id ? 'selected' : ''}
                onClick={() => {
                  go({ id: item.id })
                  if (!read.includes(chatNote(item))) mark([...read, chatNote(item)])
                }}
              >
                <span className="avatar">{item.name.split(' ').at(-1)?.[0]}</span>
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.subject}</small>
                  {!item.messages.at(-1)?.own && !read.includes(chatNote(item)) && (
                    <strong>● Chưa đọc</strong>
                  )}
                  <small>{resolved.includes(item.id) ? 'Đã giải quyết' : 'Đang mở'}</small>
                </span>
              </button>
            ))}
        </aside>
        <section>
          <div className="conversation-heading">
            <span className="initial">{current.name.split(' ').at(-1)?.[0]}</span>
            <div>
              <h2>{current.name}</h2>
              <span>{current.subject}</span>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                setResolved(
                  resolved.includes(selected)
                    ? resolved.filter((id) => id !== selected)
                    : [...resolved, selected],
                )
                notify('Đã cập nhật trạng thái hội thoại')
              }}
            >
              <CheckCheck size={17} />
              {resolved.includes(selected) ? 'Mở lại' : 'Đánh dấu đã xử lý'}
            </Button>
          </div>
          <details className="support">
            <summary>
              Khách hàng · {modes[selected] ? 'AI' : 'Nhân viên'} · Đề xuất đơn hàng
            </summary>
            <p>
              {current.name} · {related[0]?.phone || 'Chưa có số điện thoại'} ·{' '}
              {related[0]?.email || 'Chưa có email'}
            </p>
            {related.map((o) => (
              <Link key={o.id} to={'/admin/don-hang?id=' + o.id}>
                {o.id} · {o.status} →{' '}
              </Link>
            ))}
            <div className="linebar">
              <button
                onClick={() => {
                  const enabled = !modes[selected]
                  if (changeMode({ ...modes, [selected]: enabled }) && enabled) {
                    const order = related[0]
                    const match = catalog.find((x) =>
                      current.subject.toLowerCase().includes(x.name.toLowerCase()),
                    )
                    if (order && current.subject.includes('giao hàng'))
                      deliver(
                        'Đơn ' +
                          order.id +
                          ' hiện có trạng thái ' +
                          order.status +
                          '. Bạn cần hỗ trợ thêm về giao hàng không?',
                        undefined,
                        true,
                      )
                    else if (match)
                      deliver(
                        match.name +
                          ' có giá ' +
                          money(+match.price) +
                          '. Bạn muốn tư vấn thêm về phiên bản nào?',
                        images(match)[0],
                        true,
                      )
                    else
                      deliver(
                        'Chào ' +
                          current.name +
                          '! Bạn muốn tìm sản phẩm theo tầm giá hay cần hỗ trợ đơn hàng?',
                        undefined,
                        true,
                      )
                  }
                }}
              >
                Chuyển sang {modes[selected] ? 'nhân viên' : 'AI mô phỏng'}
              </button>
            </div>
            <div className="linebar">
              <select value={product} onChange={(e) => pick(e.target.value)}>
                {catalog.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                aria-label="Số lượng"
                type="number"
                min="1"
                value={qty}
                onChange={(e) => num(+e.target.value)}
              />
              {suggestion && (
                <>
                  <button
                    onClick={() =>
                      deliver(
                        'Gợi ý · ' + suggestion.name + ' · ' + money(+suggestion.price),
                        images(suggestion)[0],
                      )
                    }
                  >
                    Gợi ý sản phẩm
                  </button>
                  <button
                    disabled={!Number.isInteger(qty) || qty < 1 || qty > +suggestion.stock}
                    onClick={() =>
                      deliver(
                        'Đề xuất đơn hàng · ' +
                          qty +
                          ' × ' +
                          suggestion.name +
                          ' · ' +
                          money(qty * +suggestion.price) +
                          ' · Chờ xác nhận',
                        images(suggestion)[0],
                      )
                    }
                  >
                    Gửi đề xuất
                  </button>
                </>
              )}
            </div>
          </details>
          <div className="admin-messages" aria-live="polite">
            {current.messages.map((item, index) => (
              <div key={index} className={item.own ? 'own' : ''}>
                {item.image && <AdminImage src={item.image} width="125" alt="Ảnh đính kèm" />}
                <p>{item.text}</p>
                <small>
                  {item.own ? (item.ai ? 'AI mô phỏng' : 'Nhân viên · Đã đọc (mẫu)') : current.name}
                </small>
              </div>
            ))}
          </div>
          <form onSubmit={submit}>
            <label className="attach">
              + Ảnh
              <input
                hidden
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  try {
                    deliver('Ảnh đính kèm', await imageFile(f))
                  } catch {
                    alert('Ảnh không hợp lệ')
                  }
                }}
              />
            </label>
            <input
              aria-label="Nội dung trả lời"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Viết phản hồi…"
              required
            />
            <Button type="submit">
              <Send size={17} /> Gửi
            </Button>
          </form>
        </section>
      </div>
    </>
  )
}

function PromotionFields({ row }: { row: AdminRow | null }) {
  const [values, setValues] = useState<Record<string, string>>(row ?? {})
  const [search, find] = useState(''),
    [id, pick] = useState(''),
    [variant, choose] = useState('')
  const [rules, setRules] = useState<Record<string, number>>(() =>
    JSON.parse(row?.overrides || '{}'),
  )
  const [catalog] = useCatalog()
  const covers = new Map(catalog.map((p) => [p.id, images(p)[0]]))
  const matches = storeProducts.filter((p) =>
    [p.name, p.brand, p.id, p.category]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  )
  const product = storeProducts.find((p) => p.id === id),
    ruleKey = JSON.stringify([id, variant])
  return (
    <div className="promo-fields">
      <div className="promo-ticket">
        <div>
          <small>
            <TicketPercent size={17} /> {values.status || 'Đang áp dụng'}
          </small>
          <strong>{values.name || 'Tên chương trình'}</strong>
          <small>
            <CalendarDays size={15} />
            {values.end
              ? 'Đến ' + new Date(values.end).toLocaleString('vi-VN')
              : 'Chưa chọn ngày kết thúc'}
          </small>
        </div>
        <div>
          <b>{values.value ?? '10'}%</b>
          <code>{values.code || 'MÃ ƯU ĐÃI'}</code>
        </div>
      </div>
      <Input
        label="Bắt đầu"
        name="start"
        type="datetime-local"
        required
        defaultValue={row?.start}
      />
      {adminResources['khuyen-mai'].fields.map((f) => {
        const props = {
          name: f.key,
          label: f.key === 'value' ? 'Giảm mặc định toàn cửa hàng (%)' : f.label,
          required: true,
          value:
            f.key === 'end' && values.end?.length === 10
              ? values.end + 'T23:59'
              : (values[f.key] ?? f.options?.[0] ?? (f.key === 'value' ? '10' : '')),
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
            setValues({ ...values, [f.key]: e.target.value }),
        }
        return f.options ? (
          <Select key={f.key} {...props}>
            {f.options.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        ) : (
          <Input
            key={f.key}
            {...props}
            type={f.key === 'end' ? 'datetime-local' : f.type || 'text'}
            placeholder={
              (
                { name: 'Ví dụ: Ưu đãi đầu mùa', code: 'VD: BADMI20', value: 'VD: 20' } as Record<
                  string,
                  string
                >
              )[f.key]
            }
            min={f.key === 'value' ? 0 : undefined}
            max={f.key === 'value' ? 100 : undefined}
          />
        )
      })}
      <section className="promo-overrides">
        <h3>Mức giảm riêng</h3>
        <Input label="Tìm sản phẩm" value={search} onChange={(e) => find(e.target.value)} />
        <div className="promo-products" role="group" aria-label="Chọn sản phẩm">
          {matches.map((p) => {
            const photo = covers.get(p.id)
            return (
              <button
                type="button"
                key={p.id}
                aria-pressed={id === p.id}
                onClick={() => {
                  pick(p.id)
                  choose('')
                }}
              >
                <span className="promo-photo">
                  {photo ? (
                    <AdminImage src={photo} alt="" loading="lazy" />
                  ) : (
                    <ProductArt product={p} />
                  )}
                </span>
                <small>{p.brand}</small>
                <strong>{p.name}</strong>
                <span>{money(p.price)}</span>
              </button>
            )
          })}
          {!matches.length && <p>Không tìm thấy sản phẩm.</p>}
        </div>
        {product && (
          <>
            <strong>{product.name}</strong>
            <Select label="Biến thể" value={variant} onChange={(e) => choose(e.target.value)}>
              <option value="">Tất cả biến thể</option>
              {productOptions(product.category).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </Select>
            <Input
              label="Giảm riêng (%)"
              type="number"
              min={0}
              max={100}
              placeholder="Dùng mức mặc định"
              value={rules[ruleKey] ?? ''}
              onChange={(e) => {
                const next = { ...rules }
                if (e.target.value === '') delete next[ruleKey]
                else next[ruleKey] = Number(e.target.value)
                setRules(next)
              }}
            />
          </>
        )}
        {Object.entries(rules).map(([key, value]) => {
          const [pid, v] = JSON.parse(key)
          return (
            <p key={key}>
              {storeProducts.find((p) => p.id === pid)?.name} · {v || 'Tất cả biến thể'} · {value}%{' '}
              <button
                type="button"
                onClick={() => {
                  const next = { ...rules }
                  delete next[key]
                  setRules(next)
                }}
              >
                Gỡ
              </button>
            </p>
          )
        })}
        <input type="hidden" name="overrides" value={JSON.stringify(rules)} />
      </section>
    </div>
  )
}
