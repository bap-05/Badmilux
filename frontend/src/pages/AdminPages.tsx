import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Banknote,
  ShoppingBag,
  UsersRound,
  Package,
  TriangleAlert,
  Plus,
  Pencil,
  Trash2,
  Search,
  Send,
  CheckCheck,
} from 'lucide-react'
import { adminResources, conversationSeeds, revenueData, type AdminRow } from '../mocks/admin'
import { products } from '../mocks/catalog'
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  Input,
  Modal,
  Pagination,
  Select,
  Tabs,
} from '../components/ui'
import { ProductArt } from '../components/ProductArt'
import { money } from '../utils/format'
import { useShop } from '../stores/shop'
import { useLocalData } from '../hooks/useLocalData'

export function DashboardPage() {
  const [period, setPeriod] = useState('7 ngày'),
    data = revenueData[period as keyof typeof revenueData],
    max = Math.max(...data.values) * 1.15
  const points = data.values
    .map((value, index) => `${45 + index * 105},${220 - (value / max) * 180}`)
    .join(' ')
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">WELCOME BACK, ADMIN</p>
          <h1>Một ngày mới. Một nhịp tiến mới.</h1>
          <p>Theo dõi hoạt động và quản lý cửa hàng của bạn.</p>
        </div>
        <Tabs options={['7 ngày', '30 ngày']} value={period} onChange={setPeriod} />
      </div>
      <div className="metric-grid">
        {[
          {
            label: "Doanh thu",
            value: money(data.values.reduce((a, b) => a + b, 0) * 1000000),
            change: 'Tổng trong kỳ',
            icon: Banknote,
          },
          {
            label: "Đơn hàng",
            value: period === '7 ngày' ? '128' : '542',
            change: '24 đơn chờ xử lý',
            icon: ShoppingBag,
          },
          {
            label: "Khách hàng",
            value: period === '7 ngày' ? '86' : '324',
            change: '32 khách hàng mới',
            icon: UsersRound,
          },
          {
            label: 'Sản phẩm',
            value: String(products.length),
            change: "Trong danh mục",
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
              <h2>Nhịp tăng trưởng</h2>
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
                  stroke="#e4e9e1"
                  strokeDasharray="4 5"
                />
                <text x="7" y={44 + i * 60} fontSize="12" fill="#68756d">
                  {Math.round((max * (3 - i)) / 3)}
                </text>
              </g>
            ))}
            <polygon points={`45,220 ${points} 675,220`} fill="url(#revenue-fill)" />
            <polyline
              points={points}
              stroke="#12372a"
              strokeWidth="3"
              fill="none"
              strokeLinejoin="round"
            />
            {data.values.map((value, index) => (
              <g key={index}>
                <circle
                  cx={45 + index * 105}
                  cy={220 - (value / max) * 180}
                  r="5"
                  fill="#12372a"
                  stroke="#fff"
                  strokeWidth="2"
                />
                <text x={45 + index * 105} y="252" textAnchor="middle" fontSize="12" fill="#68756d">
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
        <section className="admin-panel order-breakdown">
          <h2>Trạng thái đơn hàng</h2>
          <p>Phân bổ 128 đơn hàng</p>
          <div className="donut">
            <div>
              <strong>128</strong>
              <span>Đơn hàng</span>
            </div>
          </div>
          {[
            ['Đã giao', '76', '#12372a'],
            ['Đang giao', '28', '#c8f45d'],
            ['Chờ xử lý', '24', '#dfe7da'],
          ].map(([label, value, color]) => (
            <div className="breakdown-line" key={label}>
              <i style={{ background: color }} />
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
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
            {adminResources['don-hang'].rows.slice(0, 4).map((row) => (
              <tr key={row.id}>
                <td>
                  <Link to="/admin/don-hang">{row.id}</Link>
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
        <section className="admin-panel">
          <div className="panel-heading">
            <h2>
              <TriangleAlert size={18} /> Lưu ý tồn kho
            </h2>
            <Badge tone="warm">Mẫu</Badge>
          </div>
          {products
            .filter((product) => product.stock < 15)
            .slice(0, 3)
            .map((product) => (
              <div className="stock-item" key={product.id}>
                <ProductArt product={product} />
                <div>
                  <strong>{product.name}</strong>
                  <small>{product.brand}</small>
                </div>
                <span>Còn {product.stock}</span>
              </div>
            ))}
          <Link className="text-link" to="/admin/bien-the">
            Quản lý tồn kho
          </Link>
        </section>
      </div>
      <section className="admin-panel">
        <div className="panel-heading">
          <h2>Sản phẩm bán chạy</h2>
          <Link to="/admin/san-pham" className="text-link">
            Quản lý sản phẩm
          </Link>
        </div>
        <div className="bestseller-grid">
          {products.slice(0, 3).map((product, index) => (
            <div key={product.id}>
              <ProductArt product={product} />
              <div>
                <strong>{product.name}</strong>
                <small>{[42, 35, 28][index]} lượt bán</small>
                <span>{money(product.price)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
function ResourceTable({ resourceKey }: { resourceKey: string }) {
  const resource = adminResources[resourceKey],
    [rows, setRows] = useLocalData<AdminRow[]>(`badmilux-admin-${resourceKey}`, resource.rows)
  const [search, setSearch] = useState(''),
    [page, setPage] = useState(1),
    [editing, setEditing] = useState<AdminRow | null>(null),
    [open, setOpen] = useState(false),
    [deleting, setDeleting] = useState<AdminRow | null>(null)
  const notify = useShop((state) => state.notify),
    filtered = rows.filter((row) =>
      Object.values(row).join(' ').toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')),
    ),
    total = Math.ceil(filtered.length / 8),
    currentPage = Math.min(page, total || 1)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget),
      row: AdminRow = { id: editing?.id ?? `BL-${Date.now().toString(36).toUpperCase()}` }
    resource.fields.forEach((field) => (row[field.key] = String(data.get(field.key))))
    setRows(editing ? rows.map((item) => (item.id === editing.id ? row : item)) : [row, ...rows])
    setOpen(false)
    notify(`Đã ${editing ? 'cập nhật' : 'thêm'} ${resource.singular} trong dữ liệu`)
  }
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">WORKSPACE / {resourceKey.toUpperCase()}</p>
          <h1>{resource.title}</h1>
          <p>{resource.description}</p>
        </div>
        <Button
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          <Plus size={18} /> Thêm {resource.singular}
        </Button>
      </div>
      <section className="admin-panel">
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
                  {field.key === 'status' ? (
                    <Badge>{row[field.key]}</Badge>
                  ) : field.key === 'price' || field.key === 'total' ? (
                    money(Number(row[field.key]))
                  ) : (
                    row[field.key]
                  )}
                </td>
              ))}
              <td>
                <div className="table-actions">
                  <button
                    className="icon-btn"
                    aria-label={`Sửa ${row.name ?? row.id}`}
                    onClick={() => {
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
              </td>
            </tr>
          ))}
        </DataTable>
        {!filtered.length && <p className="table-empty">Không tìm thấy bản ghi phù hợp.</p>}
        <Pagination page={currentPage} total={total} onChange={setPage} />
      </section>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`${editing ? 'Chỉnh sửa' : 'Thêm'} ${resource.singular}`}
      >
        <form className="stack-form" onSubmit={submit} key={editing?.id ?? 'new'}>
          {resource.fields.map((field) =>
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
          )}
          <div className="button-row">
            <Button variant="secondary" type="button" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button type="submit">Lưu {resource.singular}</Button>
          </div>
          <small>Kiểm tra thông tin trước khi lưu thay đổi.</small>
        </form>
      </Modal>
      <Modal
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
  return resource && adminResources[resource] ? (
    <ResourceTable key={resource} resourceKey={resource} />
  ) : (
    <EmptyState title="Không tìm thấy mục quản trị" to="/admin" action="Về tổng quan" />
  )
}
export function ConversationsPage() {
  const [conversations, setConversations] = useLocalData(
      'badmilux-admin-conversations',
      conversationSeeds,
    ),
    [selected, setSelected] = useState(conversations[0].id),
    [message, setMessage] = useState(''),
    [query, setQuery] = useState(''),
    [resolved, setResolved] = useLocalData<string[]>('badmilux-admin-resolved', [])
  const current = conversations.find((item) => item.id === selected)!,
    notify = useShop((state) => state.notify)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!message.trim()) return
    setConversations(
      conversations.map((item) =>
        item.id === selected
          ? { ...item, messages: [...item.messages, { text: message.trim(), own: true }] }
          : item,
      ),
    )
    setMessage('')
  }
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">STAY CONNECTED</p>
          <h1>Hội thoại khách hàng.</h1>
          <p>Theo dõi và trả lời các cuộc trò chuyện với khách hàng.</p>
        </div>
      </div>
      <div className="admin-conversations">
        <aside>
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
                onClick={() => setSelected(item.id)}
              >
                <span className="avatar">{item.name.split(' ').at(-1)?.[0]}</span>
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.subject}</small>
                  <small>{resolved.includes(item.id) ? 'Đã giải quyết' : 'Đang mở'}</small>
                </span>
              </button>
            ))}
        </aside>
        <section>
          <div className="conversation-heading">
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
          <div className="admin-messages" aria-live="polite">
            {current.messages.map((item, index) => (
              <div key={index} className={item.own ? 'own' : ''}>
                <p>{item.text}</p>
                <small>{item.own ? "Bạn · Nhân viên" : current.name}</small>
              </div>
            ))}
          </div>
          <form onSubmit={submit}>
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
