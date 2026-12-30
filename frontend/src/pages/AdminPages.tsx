import { deletePromotion, promotionError, savePromotion, useAdminPromotions } from '../services/adminPromotions'
import { CategoryTree } from './AdminCategories'
import { orderStatusLabels, useAdminOverview } from '../services/adminOverview'
import { ChatComposer } from '../components/ChatComposer'
import { useRef, useLayoutEffect } from 'react'
import { PaymentMethods } from './AdminPaymentMethods'
import { useEffect } from 'react'
import { fetchCatalog, type CatalogProduct } from '../services/catalog'
import './PromotionPicker.css'
import { ProductArt } from '../components/ProductArt'
import { products as storeProducts } from '../mocks/catalog'
import { productOptions, campaignState, usePromotion } from '../utils/promotions'
import { X as CloseRank, Maximize2, TicketPercent, CalendarDays } from 'lucide-react'
import { ImageEditor, AdminImage } from './AdminImages'
import { AdminVariants } from './AdminVariants'
import { AdminBanner } from './AdminBanner'
import { AdminBrands } from './AdminBrands'
import { catalogMediaUrl } from '../utils/catalogMedia'
import { Alerts, Emails, useReadNotes, chatNote, useMailbox, type Chat } from './AdminInbox'
import { useCatalog, useAdminData, images } from './adminData'
import { useSearchParams } from 'react-router-dom'
import { AdminCommerce } from './AdminCommerce'
import { productError, useAdminProducts } from '../services/adminProducts'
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
  const [exporting, setExporting] = useState(false)
  async function download() {
    if (!overview || exporting) return
    setExporting(true)
    try {
      const { downloadRevenue } = await import('../utils/revenueExcel')
      await downloadRevenue(start, end, overview.buckets)
    } catch {
      useShop.getState().notify('Không thể xuất tệp Excel. Vui lòng thử lại.')
    } finally {
      setExporting(false)
    }
  }
  const localDay = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  const today = new Date(localDay + 'T12:00:00')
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
  const userId = useShop((state) => state.userId)
  const query = useAdminOverview(start, end, valid, userId)
  const overview = query.data
  const buckets = overview?.buckets ?? []
  const tasks = [
    ['don-hang', 'Chờ xác nhận', overview?.tasks.orders, ShoppingBag],
    ['kho', 'Sắp hết hàng', overview?.tasks.stock, Package],
    ['thanh-toan', 'Chờ thanh toán', overview?.tasks.payments, Banknote],
    ['hoi-thoai', 'Hội thoại mở', overview?.tasks.chats, UsersRound],
  ] as const
  const data = {
    labels: buckets.map((b) => b.key.slice(5).split('-').reverse().join('/')),
    values: buckets.map((b) => b.value / 1000000),
  }
  const max = Math.max(1, ...data.values) * 1.15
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
          <Button disabled={!valid || !overview || query.isError || exporting} onClick={download}>
            <Download size={16} />
            {exporting ? 'Đang tạo Excel…' : 'Xuất báo cáo Excel'}
          </Button>
        </div>
      </div>
      {valid && query.isError && (
        <div className="admin-panel" role="alert">
          Không thể tải số liệu tổng quan. <Button onClick={() => query.refetch()}>Thử lại</Button>
        </div>
      )}
      {valid && query.isLoading && <p role="status">Đang tải số liệu tổng quan…</p>}
      {valid && overview && !query.isError && (
        <>
          <div className="metric-grid">
            {[
              {
                label: 'Doanh thu',
                value: money(overview.revenue),
                change: 'Theo ngày thu tiền · loại giao dịch đã hoàn',
                icon: Banknote,
              },
              {
                label: 'Đơn hàng',
                value: overview.orders,
                change: 'Trong kỳ',
                icon: ShoppingBag,
              },
              {
                label: 'Khách hàng',
                value: overview.customers,
                change: 'Đã mua hàng',
                icon: UsersRound,
              },
              {
                label: 'Giá trị đơn TB',
                value: money(overview.average),
                change: 'Trên mỗi đơn đã thu tiền',
                icon: Package,
              },
            ].map((item) => (
              <div className="metric-card" key={item.label}>
                <div>
                  <span>{item.label}</span>
                  <item.icon size={21} />
                </div>
                <strong>{item.value}</strong>
                <small>{item.change}</small>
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
                      {((max * (3 - i)) / 3).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}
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
          <div className="dashboard-bottom" style={{ gridTemplateColumns: '1fr' }}>
            <section className="admin-panel">
              <div className="panel-heading">
                <h2>Đơn hàng gần đây</h2>
                <Link className="text-link" to="/admin/don-hang">
                  Xem tất cả
                </Link>
              </div>
              <DataTable headers={['Mã đơn', 'Khách hàng', 'Giá trị', 'Trạng thái']}>
                {overview.recent.length === 0 && (
                  <tr>
                    <td colSpan={4}>Chưa có đơn hàng trong kỳ.</td>
                  </tr>
                )}
                {overview.recent.map((row) => (
                  <tr key={row.id}>
                    <td>{row.code}</td>
                    <td>{row.name}</td>
                    <td>{money(Number(row.total))}</td>
                    <td>
                      <Badge>{orderStatusLabels[row.status] ?? row.status}</Badge>
                    </td>
                  </tr>
                ))}
              </DataTable>
            </section>
          </div>
          <div className="rank-panels">
            {(['sold', 'views', 'likes'] as const).map((metric) => {
              const rows = overview.ranking
                .filter((r) => r[metric] > 0)
                .sort((a, b) => b[metric] - a[metric])
                .map((r, i) => ({
                  product: { id: String(r.id), name: r.name, brand: r.brand, photo: r.photo || '' },
                  count: r[metric],
                  rank: i + 1,
                }))
              return <RankingPanel key={metric} metric={metric} rows={rows} />
            })}
          </div>
        </>
      )}
    </>
  )
}

const rankLabels = {
  sold: ['Sản phẩm bán chạy', 'Đã bán', 'Trong kỳ đã chọn'],
  views: ['Sản phẩm được xem nhiều', 'Lượt xem', 'Tổng lượt xem · Danh mục trực tuyến'],
  likes: ['Sản phẩm được yêu thích nhất', 'Lượt thích', 'Tổng lượt lưu biến thể của khách hàng'],
}
function RankingPanel({
  metric,
  rows,
}: {
  metric: keyof typeof rankLabels
  rows: { product: AdminRow; count: number; rank: number }[]
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const [title, label, note] = rankLabels[metric]
  const matches = rows.filter(({ product: p }) =>
    [p.name, p.brand, p.sku, p.id].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  function list(items: typeof rows, detail = false) {
    return (
      <table className="ranking-list">
        <thead>
          <tr>
            <th>Hạng</th>
            <th>Sản phẩm</th>
            <th>{label}</th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ product: p, count, rank }) => {
            const photo = catalogMediaUrl(p.photo)
            return (
              <tr key={p.id}>
                <td>{rank}</td>
                <td>
                  <Link className="rank-link" to={'/admin/san-pham?id=' + encodeURIComponent(p.id)}>
                    {photo && <AdminImage src={photo} alt="" />}
                    <span>
                      {p.name}
                      {detail && (
                        <small>
                          {p.brand} · {p.sku || p.id}
                        </small>
                      )}
                    </span>
                  </Link>
                </td>
                <td>{count.toLocaleString('vi-VN')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  }
  return (
    <section className="admin-panel">
      <h2>{title}</h2>
      <small>{note}</small>
      {rows.length ? list(rows.slice(0, 5)) : <p>{metric === 'sold'
        ? 'Chưa có sản phẩm nào được thanh toán trong kỳ này. Hãy thử chọn khoảng ngày khác.'
        : metric === 'likes'
          ? 'Chưa có khách hàng nào lưu sản phẩm vào danh sách yêu thích.'
          : 'Chưa có lượt xem sản phẩm.'}</p>}
      {rows.length > 0 && (
        <button
          className="rank-open"
          aria-haspopup="dialog"
          onClick={() => {
            setQuery('')
            dialog.current?.showModal()
          }}
        >
          <Maximize2 size={15} />
          Xem tất cả ({rows.length})
        </button>
      )}
      <dialog className="rank-dialog" aria-label={title} ref={dialog}>
        <div className="rank-head">
          <div>
            <h2>{title}</h2>
            <small>{note}</small>
          </div>
          <button aria-label="Đóng" onClick={() => dialog.current?.close()}>
            <CloseRank size={18} />
          </button>
        </div>
        <input
          type="search"
          aria-label="Tìm trong bảng xếp hạng"
          placeholder="Tìm tên sản phẩm, thương hiệu hoặc SKU…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="rank-scroll">
          {matches.length ? list(matches, true) : <p>Không tìm thấy sản phẩm.</p>}
        </div>
        <div className="rank-end">
          <span aria-live="polite">
            {matches.length} / {rows.length} sản phẩm
          </span>
          <button className="solid" onClick={() => dialog.current?.close()}>
            Thu gọn
          </button>
        </div>
      </dialog>
    </section>
  )
}
function ProductTable() {
  const { rows, loading, error, reload, removeProduct } = useAdminProducts()
  const [params, go] = useSearchParams()
  const [deleting, setDeleting] = useState<AdminRow | null>(null)
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  const notify = useShop((s) => s.notify)

  async function confirmDelete() {
    if (!deleting || busy) return
    setBusy(true)
    try {
      await removeProduct(deleting.id)
      setDeleting(null)
      if (params.has('id')) go({}, { replace: true })
      notify('Đã xóa sản phẩm')
    } catch (err) {
      setIssue(productError(err))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <p>Đang tải sản phẩm…</p>
  if (error)
    return (
      <p role="alert">
        {productError(error)} <button onClick={() => void reload()}>Thử lại</button>
      </p>
    )
  return (
    <>
      <AdminCommerce
        kind="san-pham"
        rows={rows}
        remove={(row) => {
          setIssue('')
          setDeleting(row)
        }}
      />
      <Modal
        className="admin-modal"
        open={!!deleting}
        onClose={() => !busy && setDeleting(null)}
        title="Xóa sản phẩm?"
      >
        <p>
          Bạn muốn xóa <strong>{deleting?.name}</strong> khỏi cơ sở dữ liệu?
        </p>
        {issue && (
          <p role="alert" className="form-issue">
            {issue}
          </p>
        )}
        <div className="button-row">
          <Button variant="secondary" disabled={busy} onClick={() => setDeleting(null)}>
            Giữ lại
          </Button>
          <Button disabled={busy} onClick={confirmDelete}>
            Xác nhận xóa
          </Button>
        </div>
      </Modal>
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
    [localRows, setRows] = useAdminData<AdminRow[]>(`badmilux-admin-${resourceKey}`, resource.rows)
  const promo = resourceKey === 'khuyen-mai'
  const livePromotions = useAdminPromotions(promo, useShop(state => state.userId))
  const rows = promo ? livePromotions.data ?? [] : localRows
  const { confirmOrder } = useMailbox()
  const currentRole = useOutletContext<string>()
  const readonly = resourceKey === 'thanh-toan'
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
  const brandLogo = (r: AdminRow) =>
    catalogMediaUrl(
      r.logo ??
        (r.name === 'Kawasaki' ? '/admin/Kawasaki.png' : undefined) ??
        (['Yonex', 'Mizuno', 'Li-Ning', 'Victor'].includes(r.name)
          ? '/admin/' + r.name + '.svg'
          : ''),
    )
  const submit = async (event: FormEvent<HTMLFormElement>) => {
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
      if (data.get('problem')) return notify(String(data.get('problem')))
      row.limits = String(data.get('limits') || '{}')
      row.kind = String(data.get('kind'))
      row.scope = String(data.get('scope'))
      row.selected = String(data.get('selected'))
      row.value = String(data.get('value') ?? '')
      row.start = String(data.get('start'))
      row.overrides = String(data.get('overrides') || '{}')
      if (!(Date.parse(row.start) < Date.parse(row.end)))
        return notify('Thời điểm kết thúc phải sau thời điểm bắt đầu.')
      wait(true)
      try {
        await savePromotion(row, Boolean(editing))
        await livePromotions.refetch()
        setOpen(false)
        notify('Đã lưu khuyến mãi.')
      } catch (err) {
        notify(promotionError(err))
      } finally {
        wait(false)
      }
      return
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
  if (resourceKey === 'thanh-toan')
    return (
      <>
        <div className="admin-page-heading">
          <h1>Thanh toán</h1>
        </div>
        <PaymentMethods canManage={['Admin chính', 'Admin tạm thời'].includes(currentRole)} />
      </>
    )
  return (
    <>
      {resourceKey === 'don-hang' ? (
        <AdminCommerce kind={resourceKey} rows={rows} remove={setDeleting} />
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
                        <strong className="promo-rate">
                          {row.kind === 'SO_TIEN' ? money(Number(row.value)) : row.value ? row.value + '%' : 'Theo sản phẩm'}
                        </strong>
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
            {promo && livePromotions.isLoading && <p role="status">Đang tải khuyến mãi…</p>}
            {promo && livePromotions.isError && <p role="alert">Không thể tải khuyến mãi. <button onClick={() => livePromotions.refetch()}>Thử lại</button></p>}
            {(!promo || livePromotions.isSuccess) && !filtered.length && <p className="table-empty">Không tìm thấy bản ghi phù hợp.</p>}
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
            disabled={busy}
            onClick={async () => {
              if (promo && deleting) {
                wait(true)
                try {
                  await deletePromotion(deleting.id)
                  await livePromotions.refetch()
                } catch (err) {
                  notify(promotionError(err))
                  return
                } finally {
                  wait(false)
                }
              } else setRows(rows.filter((item) => item.id !== deleting?.id))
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
  if (resource === 'san-pham')
    return <ProductTable key={new URLSearchParams(location.search).get('q')} />
  if (resource === 'danh-muc') return <CategoryTree />
  if (resource === 'thuong-hieu') return <AdminBrands />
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
    [query, setQuery] = useState(''),
    [resolved, setResolved] = useLocalData<string[]>('badmilux-admin-resolved', [])
  const current = conversations.find((item) => item.id === selected)!,
    notify = useShop((state) => state.notify)
  const log = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [selected, current.messages.length])
  function deliver(text: string, image?: string, ai = false) {
    return setConversations(
      conversations.map((c) =>
        c.id === selected ? { ...c, messages: [...c.messages, { own: true, text, image, ai }] } : c,
      ),
    )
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
          <div ref={log} className="admin-messages" aria-live="polite">
            {current.messages.map((item, index) => (
              <div key={index} className={item.own ? 'own' : ''}>
                {item.image && <AdminImage src={item.image} width="125" alt="Ảnh đính kèm" />}
                {item.text && <p>{item.text}</p>}
                <small>
                  {item.own ? (item.ai ? 'AI mô phỏng' : 'Nhân viên · Đã đọc (mẫu)') : current.name}
                </small>
              </div>
            ))}
          </div>
          <ChatComposer admin key={selected} send={deliver} />
        </section>
      </div>
    </>
  )
}

function PromotionFields({ row }: { row: AdminRow | null }) {
  const [values, setValues] = useState<Record<string, string>>(row ?? {})
  const [scope, setScope] = useState(row?.scope || 'all')
  const unit = values.kind === 'SO_TIEN' ? '₫' : '%'
  const listOnly = scope === 'list'
  const [search, find] = useState('')
  const [rules, setRules] = useState<Record<string, number>>(() =>
    JSON.parse(row?.overrides || '{}'),
  )
  const [limits, setLimits] = useState<Record<string, number>>(() =>
    JSON.parse(row?.limits || '{}'),
  )
  function quantityPicker(key: string, label: string) {
    const limited = limits[key] !== undefined
    return (
      <div className="promo-limit">
        <select
          aria-label={'Phạm vi số lượng ' + label}
          value={limited ? 'limited' : 'all'}
          onChange={(e) => {
            const next = { ...limits }
            if (e.target.value === 'all') delete next[key]
            else next[key] = 1
            setLimits(next)
          }}
        >
          <option value="all">Toàn bộ tồn kho</option>
          <option value="limited">Giới hạn số lượng</option>
        </select>
        {limited && (
          <label>
            <input
              aria-label={'Số lượng ' + label}
              type="number"
              required
              min={1}
              max={999999}
              value={limits[key] || ''}
              onChange={(e) => setLimits({ ...limits, [key]: Number(e.target.value) })}
            />{' '}
            cái
          </label>
        )}
      </div>
    )
  }
  const [focused, setFocused] = useState('')
  const [picked, setPicked] = useState<string[]>(
    () =>
      JSON.parse(row?.selected || 'null') ?? [
        ...new Set(Object.keys(rules).map((key) => JSON.parse(key)[0] as string)),
      ],
  )
  const [catalog] = useCatalog()
  const [live, setLive] = useState<CatalogProduct[]>()
  const [failed, setFailed] = useState(false)
  const useApi = Boolean(import.meta.env.VITE_API_BASE_URL)
  useEffect(() => {
    if (!useApi) return
    const controller = new AbortController()
    fetchCatalog(controller.signal)
      .then(setLive)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [useApi])
  const options = useApi
    ? (live ?? []).map((p) => ({
        ...p,
        photo: p.images?.[0] || p.variants[0]?.images?.[0],
        price: p.variants[0].price,
      }))
    : storeProducts.map((p) => {
        const item = catalog.find((r) => r.id === p.id)
        return {
          ...p,
          photo: item && images(item)[0],
          variants: productOptions(p.category).map((label) => ({ label, price: p.price })),
        }
      })
  const matches = options.filter((p) =>
    [p.name, p.brand, p.id, p.category]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  )
  const common = values.value ?? '10'
  const keyFor = (id: string, label = '') => JSON.stringify([id, label])
  function toggle(id: string) {
    if (!picked.includes(id)) {
      setFocused('')
      setPicked([id, ...picked])
      document.querySelector('.promo-selected')?.scrollTo(0, 0)
      return
    }
    setLimits(
      Object.fromEntries(Object.entries(limits).filter(([key]) => JSON.parse(key)[0] !== id)),
    )
    if (focused === id) setFocused('')
    setPicked(picked.filter((x) => x !== id))
    setRules(Object.fromEntries(Object.entries(rules).filter(([key]) => JSON.parse(key)[0] !== id)))
  }
  function changeRate(key: string, value: string) {
    const next = { ...rules }
    if (value === '') delete next[key]
    else next[key] = Number(value)
    setRules(next)
  }
  const missing =
    listOnly &&
    !common &&
    picked.some(
      (id) =>
        rules[keyFor(id)] === undefined &&
        options
          .find((p) => p.id === id)
          ?.variants.some((v) => rules[keyFor(id, v.label)] === undefined),
    )
  const problem = Object.values(limits).some((q) => !Number.isInteger(q) || q < 1 || q > 999999)
    ? 'Kiểm tra lại số lượng giới hạn.'
    : listOnly && !picked.length
      ? 'Chọn ít nhất một sản phẩm.'
      : missing
        ? 'Nhập mức chung hoặc đặt mức riêng cho từng sản phẩm.'
        : ''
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
          <b>{common ? common + unit : 'Theo sản phẩm'}</b>
          <code>{values.code || 'MÃ ƯU ĐÃI'}</code>
        </div>
      </div>
      <Select label="Loại ưu đãi" name="kind" value={values.kind || 'PHAN_TRAM'}
        onChange={e => setValues({ ...values, kind: e.target.value })}>
        <option value="PHAN_TRAM">Giảm theo phần trăm</option>
        <option value="SO_TIEN">Giảm số tiền cố định (VND)</option>
      </Select>
      <div className="promo-scope"  role="group" aria-label="Phạm vi áp dụng">
        <button type="button" aria-pressed={!listOnly} onClick={() => setScope('all')}>
          Toàn cửa hàng
        </button>
        <button type="button" aria-pressed={listOnly} onClick={() => setScope('list')}>
          Chỉ sản phẩm đã chọn
        </button>
      </div>
      <Input
        label="Bắt đầu"
        name="start"
        type="datetime-local"
        step="1"
        required
        defaultValue={row?.start}
      />
      {adminResources['khuyen-mai'].fields.map((f) => {
        const props = {
          name: f.key,
          label:
            f.key === 'value'
              ? listOnly
                ? 'Giảm chung cho danh sách (' + unit + ') · Tùy chọn'
                : 'Giảm toàn cửa hàng (' + unit + ')'
              : f.label,
          required: f.key !== 'value' || !listOnly,
          value:
            f.key === 'end' && values.end?.length === 10
              ? values.end + 'T23:59'
              : (values[f.key] ?? f.options?.[0] ?? (f.key === 'value' ? '10' : '')),
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
            setValues({ ...values, [f.key]: e.target.value }),
        }
        return f.options ? (
          <Select key={f.key} {...props}>
            {f.options.filter(x => x !== 'Kết thúc').map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        ) : (
          <Input
            key={f.key}
            {...props}
            step={f.key === 'end' ? 1 : undefined}
            type={f.key === 'end' ? 'datetime-local' : f.type || 'text'}
            placeholder={
              (
                { name: 'Ví dụ: Ưu đãi đầu mùa', code: 'VD: BADMI20', value: 'VD: 20' } as Record<
                  string,
                  string
                >
              )[f.key]
            }
            min={f.key === 'value' ? 1 : undefined}
            max={f.key === 'value' && unit === '%' ? 100 : undefined}
          />
        )
      })}
      <section className="promo-overrides">
        <input type="hidden" name="scope" value={scope} />
        <input type="hidden" name="selected" value={JSON.stringify(picked)} />
        <input type="hidden" name="limits" value={JSON.stringify(limits)} />
        <div className="promo-picker">
          <div className="promo-library">
            <h3>
              {listOnly ? 'Chọn sản phẩm áp dụng' : 'Tùy chỉnh từng sản phẩm'} · {picked.length}
            </h3>
            <Input
              label="Tìm sản phẩm"
              placeholder="Tên, thương hiệu hoặc danh mục"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
            <div className="promo-products" role="group" aria-label="Chọn sản phẩm">
              {matches.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  aria-pressed={picked.includes(p.id)}
                  onClick={() => toggle(p.id)}
                >
                  <span className="promo-photo">
                    {p.photo ? (
                      <AdminImage src={p.photo} alt="" loading="lazy" />
                    ) : (
                      <ProductArt category={p.category} color={p.color} accent={p.accent} />
                    )}
                  </span>
                  <small>{picked.includes(p.id) ? '✓ Đã chọn' : p.brand}</small>
                  <strong>{p.name}</strong>
                  <span>{money(p.price)}</span>
                </button>
              ))}
              {!matches.length && (
                <p>
                  {failed
                    ? 'Không tải được danh mục.'
                    : useApi && !live
                      ? 'Đang tải…'
                      : 'Không tìm thấy sản phẩm.'}
                </p>
              )}
            </div>
          </div>
          <div className="promo-selected">
            <h3>Đã chọn · {picked.length}</h3>
            {!picked.length && <p>Chọn ảnh sản phẩm để đặt mức giảm và số lượng.</p>}
            <small>Để trống để dùng mức chung. Nhập 0 để giữ giá gốc.</small>
            <div className="picked-products">
              {picked.map((id, index) => {
                const p = options.find((x) => x.id === id)
                const key = keyFor(id)
                const effective = rules[key] ?? Number(common)
                const excluded = rules[key] === 0
                const name = p?.name || id
                function percent(label: string, k: string, inherited: string) {
                  return (
                    <label className="inline-discount">
                      <span>{label}</span>
                      <input
                        aria-label={name + ' · ' + label}
                        type="number"
                        min="0"
                        max={unit === '%' ? 100 : undefined}
                        placeholder={inherited}
                        value={rules[k] ?? ''}
                        onChange={(event) => changeRate(k, event.target.value)}
                      />
                      %
                    </label>
                  )
                }
                return (
                  <article key={id} className="discount-card" style={{ order: index * 2 }}>
                    <div className="promo-photo">
                      {p?.photo ? (
                        <AdminImage src={p.photo} alt="" />
                      ) : (
                        <ProductArt category={p?.category} />
                      )}
                      <button type="button" aria-label={'Gỡ ' + name} onClick={() => toggle(id)}>
                        ×
                      </button>
                    </div>
                    <strong>{name}</strong>
                    {percent('Chung', key, common)}
                    {!excluded &&
                      p?.variants.map((v) => (
                        <div key={v.label}>
                          {percent(v.label, keyFor(id, v.label), String(effective))}
                        </div>
                      ))}
                    {excluded ? (
                      <small>Không giảm</small>
                    ) : (
                      <button
                        className="limit-toggle"
                        type="button"
                        aria-expanded={focused === id}
                        onClick={() => setFocused(focused === id ? '' : id)}
                      >
                        {focused === id ? 'Thu gọn' : 'Số lượng'}
                      </button>
                    )}
                  </article>
                )
              })}
              {picked
                .filter((id) => id === focused && rules[keyFor(id)] !== 0)
                .map((id) => {
                  const p = options.find((x) => x.id === id)
                  if (!p) return null
                  const rowEnd = Math.ceil((picked.indexOf(id) + 1) / 4) * 4
                  return (
                    <article
                      key={id + '-limit'}
                      className="promo-item"
                      style={{ order: rowEnd * 2 - 1 }}
                    >
                      <header>
                        <strong>{p.name} · Số lượng áp dụng</strong>
                        <button type="button" onClick={() => setFocused('')}>
                          Đóng
                        </button>
                      </header>
                      <small>Chung cho mọi biến thể</small>
                      {quantityPicker(keyFor(id), p.name)}
                      {p.variants.map((v) => {
                        const key = keyFor(id, v.label)
                        const rate = rules[key] ?? rules[keyFor(id)] ?? Number(common)
                        return (
                          rate > 0 && (
                            <div key={key} className="promo-sku">
                              <div className="promo-choice">
                                <strong>
                                  {v.label} · {rate}%
                                </strong>
                                <span>{money(v.price - Math.round((v.price * rate) / 100))}</span>
                              </div>
                              {quantityPicker(key, v.label)}
                            </div>
                          )
                        )
                      })}
                    </article>
                  )
                })}
            </div>
          </div>
        </div>{' '}
        {problem && <p role="alert">{problem}</p>}
        <input type="hidden" name="problem" value={problem} />
        <input type="hidden" name="overrides" value={JSON.stringify(rules)} />
      </section>
    </div>
  )
}
