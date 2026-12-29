import { OrderTabs, StudioQueue, StudioSettings } from './StudioQueue'
import { ProductFields } from './Specifications'
import { settings } from './brandSettings'
import { OrderEditor, StatusPicker, Contact } from './OrderEditor'
import { states as orderStates, stages, lines, labelStatus } from './orderFlow'
import { AdminImage, CoverPicker } from './AdminImages'
import { galleryOf, images as photos, productCover, useCatalog, variants } from './adminData'
import { AdminVariants } from './AdminVariants'
import { fetchCatalog, type CatalogProduct } from '../services/catalog'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ChevronLeft,
  ClipboardList, Clock3, Truck, Wallet,
  ChevronsUpDown,
  Columns3,
  Filter,
  Plus,
  Pencil,
  Trash2,
  Printer,
  ChevronRight,
  Check,
} from 'lucide-react'
import { adminResources, type AdminRow as Row } from '../mocks/admin'
import { products, brands, categories } from '../mocks/catalog'
import { ProductArt } from '../components/ProductArt'
import { money } from '../utils/format'
import { useLocalData } from '../hooks/useLocalData'

const available = (r: Row) =>
  variants(r)
    .filter((v) => v.active !== false)
    .reduce((sum, v) => sum + v.stock, 0)
const canSell = (r: Row) => available(r) > 1 || (r.status === 'Đang bán' && available(r) === 1)
const status = (r: Row) => (r.status === 'Đang bán' && available(r) <= 0 ? 'Hết hàng' : r.status)
function State({ value }: { value: string }) {
  return (
    <span
      className="state-chip"
      data-tone={
        ['Đang bán', 'Đã giao', 'Hoạt động'].includes(value)
          ? 'green'
          : value === 'Đang giao'
            ? 'blue'
            : ['Tạm ẩn', 'Đã hủy'].includes(value)
              ? 'red'
              : 'amber'
      }
    >
      {value}
    </span>
  )
}
function Picture({ r, index = 0 }: { r: Row; index?: number }) {
  const url = photos(r)[index]
  return url ? (
    <AdminImage src={url} alt={r.name} />
  ) : (
    <ProductArt product={products.find((p) => p.id === r.id)} category={r.category} />
  )
}
function Stats({ items, joined = false }: { items: (string | number)[][]; joined?: boolean }) {
  return (
    <div className={'stats ' + (joined ? 'joined' : '')}>
      {items.map(([title, value, note], index) => (
        <div key={title}>
          <span>{title}{joined && [<ClipboardList key="all"/>, <Clock3 key="pending"/>, <Truck key="shipping"/>, <Wallet key="paid"/>][index]}</span>
          <strong>{value}</strong>
          {note && <small>{note}</small>}
        </div>
      ))}
    </div>
  )
}
function Detail({
  item,
  row: r,
  order,
  back,
  edit,
  remove,
}: {
  item?: Row
  row: Row
  order: boolean
  back: () => void
  edit: () => void
  remove: () => void
}) {
  const [issue, setIssue] = useState('')
  const [categoryChoice, chooseCategory] = useState('')
  const [categoriesList] = useLocalData('badmilux-admin-danh-muc', adminResources['danh-muc'].rows)
  const [catalog, update] = useCatalog()
  const [draft, setDraft] = useState(productCover(r))
  const [editing, start] = useState(false)
  const [i, set] = useState(0),
    images = photos(r),
    p = products.find((x) => x.id === r.id)
  const [payments] = useLocalData('badmilux-admin-thanh-toan', adminResources['thanh-toan'].rows)
  const payment = payments.find((x) => x.order === r.id)
  return (
    <div className="record">
      <div className="linebar">
        <button aria-label="Quay lại" onClick={back}>
          <ChevronLeft />
        </button>
        {editing ? (
          <h1>Chỉnh sửa sản phẩm</h1>
        ) : (
          <>
            <div>
              <h1>{order ? 'Đơn hàng #' + r.id : r.name}</h1>
              <small>
                {order ? 'Ngày đặt · ' + r.date : r.brand + ' · /san-pham/' + (r.slug || r.id)}
              </small>
            </div>
            {order ? <StatusPicker row={r} /> : <State value={status(r)} />}
          </>
        )}
        <span className="grow" />
        {order ? (
          <button onClick={() => window.print()}>
            <Printer />
            In
          </button>
        ) : (
          <button aria-label="Xóa sản phẩm" onClick={remove}>
            <Trash2 />
          </button>
        )}
        {editing ? (
          <>
            <button onClick={() => start(false)}>Hủy</button>
            <button type="submit" form="inline-product" className="solid">
              Lưu sản phẩm
            </button>
          </>
        ) : (
          !order && (
            <button
              className="solid"
              onClick={() => {
                setDraft(productCover(r))
                start(true)
              }}
            >
              <Pencil />
              Chỉnh sửa
            </button>
          )
        )}
      </div>
      {order ? (
        <div className="split">
          <div>
            <section>
              <h2>Trạng thái giao hàng</h2>
              {!stages.includes(r.status) ? (
                <p>{r.status}</p>
              ) : (
                <div className="steps order-progress">
                  {stages.map((v, j) => (
                    <div key={v} className={j <= orderStates.indexOf(r.status) ? 'reached' : ''}>
                      <i>{j <= orderStates.indexOf(r.status) && <Check />}</i>
                      {v}
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section>
              <h2>Sản phẩm trong đơn</h2>
              {r.items ? (
                lines(r).map((line) => {
                  const product = catalog.find((x) => x.id === line.productId)
                  const variant =
                    product && line.sku && variants(product).find((v) => v.sku === line.sku)
                  const photo = variant && galleryOf(variant)[0]
                  return (
                    <div className="linebar" key={line.key}>
                      <span className="thumb">
                        {photo ? (
                          <AdminImage src={photo} alt={line.name || line.productId} />
                        ) : product ? (
                          <Picture r={product} />
                        ) : (
                          <ProductArt product={products.find((p) => p.id === line.productId)} />
                        )}
                      </span>
                      <div>
                        {line.name || line.productId}
                        <small>
                          {line.variant} · {line.sku} × {line.quantity}
                        </small>
                      </div>
                      <span className="grow" />
                      {money(line.lineTotal ?? 0)}
                    </div>
                  )
                })
              ) : item ? (
                <div className="linebar">
                  <span className="thumb">
                    <Picture r={item} />
                  </span>
                  <div>
                    {item.name}
                    <small>{item.brand}</small>
                  </div>
                  <span className="grow" />
                  {money(+r.total)}
                </div>
              ) : (
                <p>Chưa có dữ liệu chi tiết sản phẩm.</p>
              )}
            </section>
          </div>
          <div>
            <section>
              <h2>Tóm tắt đơn hàng</h2>
              <dl>
                <dt>Phương thức</dt>
                <dd>{r.payment || payment?.method || '—'}</dd>
                <dt>Thanh toán</dt>
                <dd>{r.paymentStatus || payment?.status || '—'}</dd>
                {r.refundDate && (
                  <>
                    <dt>Hoàn tiền</dt>
                    <dd>
                      {money(+r.refundAmount)} · {new Date(r.refundDate).toLocaleString('vi-VN')} ·{' '}
                      {r.refundReason}
                    </dd>
                  </>
                )}
                <dt>Phí giao hàng</dt>
                <dd>{r.shipping ? money(+r.shipping) : '—'}</dd>
                <dt>Tổng cộng</dt>
                <dd>
                  <strong>{money(+r.total)}</strong>
                </dd>
              </dl>
            </section>
            <section>
              <h2>Khách hàng</h2>
              <p>{r.name}</p>
              <Contact row={r} />
              <p>{r.address || 'Chưa có địa chỉ giao hàng'}</p>
            </section>
          </div>
        </div>
      ) : (
        <div className={editing ? 'split gallery product-edit' : 'split gallery'}>
          <div>
            {editing ? (
              <CoverPicker row={r} value={draft} change={setDraft} />
            ) : (
              <>
                {' '}
                <div className="hero-art">
                  <Picture r={r} index={i} />
                  {images.length > 1 && (
                    <>
                      <button
                        aria-label="Ảnh trước"
                        onClick={() => set((i + images.length - 1) % images.length)}
                      >
                        <ChevronLeft />
                      </button>
                      <button aria-label="Ảnh sau" onClick={() => set((i + 1) % images.length)}>
                        <ChevronRight />
                      </button>
                    </>
                  )}
                </div>
                <div className="linebar">
                  {images.map((url, j) => (
                    <button
                      className={'thumb ' + (i === j ? 'chosen' : '')}
                      key={url + j}
                      onClick={() => set(j)}
                    >
                      <Picture r={r} index={j} />
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div>
            {editing ? (
              <form
                id="inline-product"
                className="admin-panel"
                onInput={() => setIssue('')}
                onSubmit={(e) => {
                  e.preventDefault()
                  const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
                    string,
                    string
                  >
                  if (
                    (data.status === 'Đang bán' && !canSell(r)) ||
                    !data.name.trim() ||
                    catalog.some((x) => x.id !== r.id && (x.slug || x.id) === data.slug)
                  )
                    return setIssue('Kiểm tra tên sản phẩm, đường dẫn và điều kiện mở bán.')
                  if (
                    update(
                      catalog.map((x) =>
                        x.id === r.id
                          ? {
                              ...r,
                              ...data,

                              ...productCover({ ...r, ...draft }),
                            }
                          : x,
                      ),
                    )
                  ) {
                    set(0)
                    start(false)
                  }
                }}
              >
                <div className="pair">
                  <ProductIdentity row={r} />
                  {[
                    ['brand', 'Thương hiệu'],
                    ['category', 'Danh mục'],

                    ['status', 'Trạng thái'],
                  ].map(([k, label]) => (
                    <label key={k}>
                      {label}
                      <select
                        name={k}
                        defaultValue={r[k]}
                        onChange={(e) => {
                          if (k === 'category') chooseCategory(e.target.value)
                        }}
                      >
                        {[
                          ...new Set([
                            r[k],
                            ...(k === 'brand'
                              ? [...brands, ...settings().map((b) => b.name)]
                              : k === 'category'
                                ? categoriesList.map((c) => c.name)
                                : ['Tạm ẩn', 'Đang bán', 'Bản nháp']),
                          ]),
                        ].map((x) => (
                          <option
                            key={x}
                            disabled={k === 'status' && x === 'Đang bán' && !canSell(r)}
                          >
                            {x}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <ProductFields row={r} category={categoryChoice || r.category} />
                </div>
                {issue && (
                  <p className="form-issue" role="alert">
                    {issue}
                  </p>
                )}
                {!canSell(r) && <p>Cần ít nhất 2 sản phẩm trong kho để mở bán.</p>}
                <label>
                  Mô tả
                  <textarea
                    name="description"
                    rows={3}
                    defaultValue={r.description ?? p?.description}
                  />
                </label>
              </form>
            ) : (
              <>
                <Stats
                  joined
                  items={[
                    [
                      'Giá bán',
                      variants(r).some((v) => v.active !== false)
                        ? 'Từ ' + money(+r.price)
                        : 'Chưa có biến thể bán',
                    ],
                    ['Tồn kho', r.stock],
                    ['Thương hiệu', r.brand],
                    ['Danh mục', r.category],
                  ]}
                />
                <section>
                  <h2>Thông tin sản phẩm</h2>
                  <p>
                    Tồn kho: {available(r)} ·{' '}
                    <Link to={'/admin/kho?q=' + encodeURIComponent(r.name)}>
                      Cập nhật số lượng tại Kho hàng
                    </Link>
                  </p>
                  <div className="split">
                    <div>
                      <h3>Mô tả</h3>
                      <p>{r.description ?? p?.description ?? 'Chưa có mô tả'}</p>
                      <h3>Đặc điểm</h3>
                      <p>
                        {[p?.style, p?.balance, p?.flex, r.variants].filter(Boolean).join(' · ') ||
                          '—'}
                      </p>
                    </div>
                    <dl>
                      <dt>Đường dẫn</dt>
                      <dd>{r.slug || r.id}</dd>
                      <dt>Trọng lượng</dt>
                      <dd>{p?.weight || '—'}</dd>
                      <dt>Nhãn</dt>
                      <dd>{r.tag || '—'}</dd>
                      <dt>Nổi bật</dt>
                      <dd>{r.featured === '1' ? 'Có' : 'Không'}</dd>
                      {Object.entries(JSON.parse(r.specs || '{}')).map(([key, val]) => (
                        <div key={key}>
                          <dt>{key}</dt>
                          <dd>{String(val)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </section>
                <button onClick={edit}>Quản lý ảnh và thông tin đầy đủ</button>
              </>
            )}
          </div>
        </div>
      )}
      {!order && <AdminVariants product={r} />}
    </div>
  )
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 120)
    .replace(/^-|-$/g, '')
}
function ProductIdentity({ row }: { row?: Row }) {
  const [catalog] = useCatalog()
  const [live, setLive] = useState<CatalogProduct[]>([])
  const [name, setName] = useState(row?.name ?? '')
  const [custom, setCustom] = useState<string | undefined>(
    row?.slug ?? (row ? slugify(row.id) : undefined),
  )
  const slug = custom ?? slugify(name)
  const query = slugify(name)
  const others = catalog.filter((p) => p.id !== row?.id)
  const exists =
    others.some((p) => (p.slug || p.id) === slug) ||
    live.some((p) => p.id !== row?.id && p.id === slug)
  const valid = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
  const error = exists
    ? 'Đường dẫn đã được sử dụng.'
    : !valid
      ? 'Dùng chữ thường không dấu, số và dấu gạch ngang.'
      : ''
  useEffect(() => {
    if (!import.meta.env.VITE_API_BASE_URL) return
    const controller = new AbortController()
    fetchCatalog(controller.signal)
      .then(setLive)
      .catch(() => setLive([]))
    return () => controller.abort()
  }, [])
  const entries = others.map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    status: p.status,
    slug: p.slug || p.id,
    photo: photos(p)[0],
    local: true,
  }))
  for (const p of live)
    if (p.id !== row?.id && !catalog.some((x) => x.id === p.id))
      entries.push({
        id: p.id,
        name: p.name,
        brand: p.brand,
        status: 'Đang bán',
        slug: p.id,
        photo: p.images?.[0] || '',
        local: false,
      })
  const similar =
    query.length >= 2
      ? entries
          .filter((p) => slugify(p.name).includes(query) || p.slug === slug)
          .sort((a, b) => Number(slugify(b.name) === query) - Number(slugify(a.name) === query))
      : []
  return (
    <>
      <label>
        Tên sản phẩm
        <input
          name="name"
          required
          maxLength={255}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Đường dẫn sản phẩm
        <input
          name="slug"
          required
          maxLength={120}
          value={slug}
          placeholder="astrox-100"
          ref={(node) => {
            node?.setCustomValidity(error)
          }}
          onChange={(e) => setCustom(e.target.value.toLowerCase().trim())}
        />
      </label>
      <div className="slug-info">
        <div>
          <small>/san-pham/{slug}</small>
          <button type="button" onClick={() => setCustom(undefined)}>
            Tạo từ tên
          </button>
        </div>
        {slug && error && (
          <small role="alert" className="form-issue">
            {error}
          </small>
        )}
        {similar.length > 0 && (
          <aside>
            <strong>{similar.length} sản phẩm có tên hoặc đường dẫn tương tự</strong>
            {similar.map((p) => (
              <a
                key={p.id}
                target="_blank"
                rel="noreferrer"
                href={
                  p.local
                    ? '/admin/san-pham?id=' + encodeURIComponent(p.id)
                    : '/san-pham/' + encodeURIComponent(p.id)
                }
              >
                {p.photo && <AdminImage src={p.photo} alt="" />}
                <span>
                  {p.name}
                  <small>
                    {p.brand} · {p.status} · {p.slug}
                  </small>
                </span>
                Xem ↗
              </a>
            ))}
          </aside>
        )}
      </div>
    </>
  )
}
function ProductForm({
  row,
  back,
  submit,
}: {
  row?: Row
  back: () => void
  submit: (r: Row) => string | undefined
}) {
  const [slugError, setSlugError] = useState('')
  const [cover, pickCover] = useState(row ? productCover(row) : { coverVariant: '', coverUrl: '' })
  const [chosen, setChosen] = useState(row?.category || '')
  const [cats] = useLocalData('badmilux-admin-danh-muc', adminResources['danh-muc'].rows)
  const [labels] = useLocalData('badmilux-admin-thuong-hieu', adminResources['thuong-hieu'].rows)
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    if (!data.name.trim()) return
    const problem = submit({
      ...row,
      ...data,
      id: row?.id || 'SP-' + crypto.randomUUID().slice(0, 8),

      ...cover,
      price: row?.price || '0',
      stock: row?.stock ?? '0',
      status: !row
        ? 'Tạm ẩn'
        : (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'draft'
          ? 'Bản nháp'
          : data.status === 'Đang bán' && !canSell(row)
            ? row.status
            : data.status,
    })
    if (problem) setSlugError(problem)
  }
  return (
    <form className="record" onSubmit={save}>
      <div className="linebar">
        <button type="button" onClick={back} aria-label="Quay lại">
          <ChevronLeft />
        </button>
        <h1>{row ? 'Chỉnh sửa' : 'Thêm'} sản phẩm</h1>
        <span className="grow" />
        <button type="button" onClick={back}>
          Hủy
        </button>
        {row && <button value="draft">Lưu nháp</button>}
        <button className="solid">{row ? 'Lưu sản phẩm' : 'Tạo sản phẩm'}</button>
      </div>
      <div className="split">
        <div>
          <section>
            <h2>Thông tin sản phẩm</h2>
            <p>Tên, mã nhận diện và mô tả</p>
            <div className="pair">
              <ProductIdentity row={row} />
              {slugError && (
                <span role="alert" className="form-issue">
                  {slugError}
                </span>
              )}
              <ProductFields row={row} category={chosen || cats[0]?.name || categories[0]} />{' '}
            </div>
            <label>
              Mô tả
              <textarea
                rows={5}
                name="description"
                defaultValue={
                  row?.description ?? products.find((p) => p.id === row?.id)?.description
                }
              />
            </label>
          </section>
          <section>
            <h2>Hình ảnh sản phẩm</h2>
            {row ? (
              <CoverPicker row={row} value={cover} change={pickCover} />
            ) : (
              <p>Thêm ảnh vào biến thể sau khi tạo sản phẩm để chọn ảnh đại diện.</p>
            )}{' '}
          </section>
          <p>Quản lý biến thể và nhập kho sau khi lưu sản phẩm.</p>
        </div>
        <div>
          <section>
            <h2>Giá và tồn kho</h2>
            <p>Giá bán lấy từ biến thể đang hoạt động có giá thấp nhất.</p>{' '}
            <p>Tồn kho: {row?.stock ?? 0} · Cập nhật tại Kho hàng sau khi lưu.</p>
          </section>
          <section>
            <h2>Trạng thái</h2>
            <select
              name="status"
              aria-label="Trạng thái"
              disabled={!row}
              defaultValue={row?.status ?? 'Tạm ẩn'}
            >
              <option disabled={!row || !canSell(row)}>Đang bán</option>
              <option>Tạm ẩn</option>
              {row?.status === 'Hết hàng' && <option>Hết hàng</option>}
              {row && <option>Bản nháp</option>}
            </select>
            <p>Cần ít nhất 2 sản phẩm trong kho để mở bán.</p>
          </section>
          <section>
            <h2>Phân loại</h2>
            {['category', 'brand'].map((k, i) => (
              <label key={k}>
                {i ? 'Thương hiệu' : 'Danh mục'}
                <select
                  name={k}
                  defaultValue={row?.[k]}
                  onChange={(e) => {
                    if (!i) setChosen(e.target.value)
                  }}
                >
                  {[
                    ...new Set([
                      ...(i ? [...brands, ...settings().map((b) => b.name)] : []),
                      ...(i ? labels : cats).map((g) => g.name),
                      row?.[k],
                    ]),
                  ]
                    .filter(Boolean)
                    .map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                </select>
              </label>
            ))}
          </section>
        </div>
      </div>
    </form>
  )
}
export function AdminCommerce({
  kind,
  rows,
  save,

  remove,
}: {
  kind: keyof typeof adminResources
  rows: Row[]
  save: (r: Row[]) => boolean

  remove: (r: Row) => void
}) {
  const [catalog] = useCatalog(),
    summary = (r: Row) => catalog.find((x) => x.id === r.productId),
    order = kind === 'don-hang',
    [params, go] = useSearchParams(),
    row = rows.find((r) => r.id === params.get('id')),
    [q, search] = useState(params.get('q') || ''),
    [filter, setFilter] = useState(''),
    [category, setCategory] = useState(''),
    [brand, setBrand] = useState(''),
    [inventory, setInventory] = useState(''),
    [show, setShow] = useState(''),
    [hidden, hide] = useState<string[]>([]),
    [selected, select] = useState<string[]>([]),
    [sort, by] = useState(''),
    [limit, size] = useState(10),
    [page, jump] = useState(1)
  const columns = order
    ? ['id', 'name', 'total', 'date', 'status']
    : ['name', 'category', 'brand', 'price', 'stock', 'status']
  const names: Record<string, string> = {
    id: 'Mã đơn',
    name: order ? 'Khách hàng' : 'Sản phẩm',
    category: 'Danh mục',
    brand: 'Thương hiệu',
    price: 'Giá bán',
    stock: 'Tồn kho',
    status: 'Trạng thái',
    total: 'Tổng tiền',
    date: 'Ngày đặt',
  }
  const value = (r: Row, k: string) => (k === 'status' ? status(r) : r[k] || '')
  const key = sort.replace('-', ''),
    hits = rows
      .filter(
        (r) =>
          (!filter || status(r) === filter) &&
          (order ||
            ((!category || r.category === category) &&
              (!brand || r.brand === brand) &&
              (!inventory ||
                (inventory === 'empty' && +r.stock === 0) ||
                (inventory === 'low' && +r.stock > 0 && +r.stock < 15) ||
                (inventory === 'ready' && +r.stock >= 15)))) &&
          [r.id, r.slug, order ? summary(r)?.name : '', ...columns.map((k) => value(r, k))]
            .join(' ')
            .toLowerCase()
            .includes(q.toLowerCase()),
      )
      .sort((a, b) =>
        sort
          ? value(a, key).localeCompare(value(b, key), 'vi', { numeric: true }) *
            (sort.startsWith('-') ? -1 : 1)
          : 0,
      )
  const pages = Math.max(1, Math.ceil(hits.length / limit)),
    current = Math.min(page, pages),
    visible = hits.slice((current - 1) * limit, current * limit),
    all = visible.length > 0 && visible.every((r) => selected.includes(r.id)),
    active = columns.filter((k) => !hidden.includes(k)),
    count = (s: string) => rows.filter((r) => status(r) === s).length
  function back() {
    go({})
  }
  function edit(r: Row) {
    go({ id: r.id, edit: '1' })
  }
  if (order && params.get('studio') === 'settings') return <StudioSettings />
  if(order&&params.has('studio'))return <StudioQueue/>
  if (order && params.has('create') && !params.has('id')) return <OrderEditor />
  if (!order && params.has('edit'))
    return (
      <div className="commerce">
        <ProductForm
          row={row}
          back={back}
          submit={(r) => {
            if (rows.some((x) => x.id !== r.id && (x.slug || x.id) === r.slug))
              return 'Đường dẫn đã tồn tại.'
            if (!row) r.options = '[]'
            if (save(row ? rows.map((x) => (x.id === r.id ? r : x)) : [r, ...rows]))
              go({ id: r.id }, { replace: true })
          }}
        />
      </div>
    )
  if (row)
    return (
      <div className="commerce">
        <Detail
          key={row.id}
          item={summary(row)}
          row={row}
          order={order}
          back={back}
          edit={() => edit(row)}
          remove={() => remove(row)}
        />
      </div>
    )
  return (
    <div className="commerce">
      <div className="linebar">
        <h1>{adminResources[kind].title}</h1>

        <span className="grow" />
        <button className="solid" onClick={() => go(order ? { create: '1' } : { edit: '1' })}>
          <Plus />
          Thêm {adminResources[kind].singular}
        </button>
      </div>
      {order && <OrderTabs />}
      <Stats
        joined={order}
        items={
          order
            ? [
                ['Tổng đơn hàng', rows.length, 'Tất cả trạng thái'],
                ['Chờ xác nhận', count('Chờ xác nhận'), 'Cần tiếp nhận'],
                ['Đang giao', count('Đang giao'), 'Trên đường vận chuyển'],
                [
                  'Doanh thu',
                  money(rows.reduce((a, r) => (r.status === 'Hoàn thành' ? a + +r.total : a), 0)),
                  'Đơn hoàn thành',
                ],
              ]
            : [
                ['Tổng sản phẩm', rows.length, 'Trong danh mục'],
                ['Đang bán', count('Đang bán'), 'Còn hàng'],
                ['Tồn kho', rows.reduce((a, r) => a + +r.stock, 0), 'Đơn vị sản phẩm'],
                [
                  'Sắp hết hàng',
                  rows.filter((r) => +r.stock > 0 && +r.stock < 15).length,
                  'Dưới 15 sản phẩm',
                ],
              ]
        }
      />
      <section className={order ? 'grid-panel order-list' : 'grid-panel'}>
        <div className="linebar">
          {order && (
            <div className="segments order-segments">
              {['', ...orderStates].map((s) => (
                <button
                  key={s}
                  aria-pressed={filter === s}
                  onClick={() => {
                    setFilter(s)
                    jump(1)
                  }}
                >
                  {labelStatus(s) || 'Tất cả'}
                </button>
              ))}
            </div>
          )}
          <button style={order ? {order: 1} : undefined} onClick={() => setShow(show === 'filter' ? '' : 'filter')}>
            <Filter />
            Bộ lọc
          </button>
          <span className="grow" />
          <input
            aria-label="Tìm kiếm"
            placeholder={order ? 'Tìm đơn hàng…' : 'Tìm sản phẩm…'}
            value={q}
            onChange={(e) => {
              search(e.target.value)
              jump(1)
            }}
          />
          <button style={order ? {order: 2} : undefined} onClick={() => setShow(show === 'cols' ? '' : 'cols')}>
            <Columns3 />
            Cột
          </button>
        </div>
        {show === 'filter' && (
          <div className="linebar">
            {!order && (
              <>
                <select
                  aria-label="Lọc danh mục"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value)
                    jump(1)
                  }}
                >
                  <option value="">Tất cả danh mục</option>
                  {[...new Set(rows.map((r) => r.category))]
                    .filter(Boolean)
                    .sort()
                    .map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                </select>
                <select
                  aria-label="Lọc thương hiệu"
                  value={brand}
                  onChange={(e) => {
                    setBrand(e.target.value)
                    jump(1)
                  }}
                >
                  <option value="">Tất cả thương hiệu</option>
                  {[...new Set(rows.map((r) => r.brand))]
                    .filter(Boolean)
                    .sort()
                    .map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                </select>
                <select
                  aria-label="Lọc tồn kho"
                  value={inventory}
                  onChange={(e) => {
                    setInventory(e.target.value)
                    jump(1)
                  }}
                >
                  <option value="">Tất cả tồn kho</option>
                  <option value="empty">Hết hàng</option>
                  <option value="low">Còn 1–14</option>
                  <option value="ready">Từ 15 trở lên</option>
                </select>
              </>
            )}
            <select
              aria-label="Lọc trạng thái"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value)
                jump(1)
              }}
            >
              <option value="">Tất cả trạng thái</option>
              {(order ? orderStates : ['Đang bán', 'Tạm ẩn', 'Bản nháp', 'Hết hàng']).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              onClick={() => {
                search('')
                setCategory('')
                setBrand('')
                setInventory('')
                setFilter('')
                jump(1)
              }}
            >
              Đặt lại
            </button>
          </div>
        )}
        {show === 'cols' && (
          <div className="linebar">
            {columns.slice(1).map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(k)}
                  onChange={() =>
                    hide(hidden.includes(k) ? hidden.filter((c) => c !== k) : [...hidden, k])
                  }
                />{' '}
                {names[k]}
              </label>
            ))}
          </div>
        )}
        {selected.length > 0 && (
          <div className="linebar">
            Đã chọn {selected.length}
            <button onClick={() => select([])}>Bỏ chọn</button>
            <button
              onClick={() => {
                const targets = rows.filter((r) => selected.includes(r.id))
                const a = document.createElement('a')
                a.href = URL.createObjectURL(
                  new Blob([JSON.stringify(targets, null, 2)], { type: 'application/json' }),
                )
                a.download = kind + '.json'
                a.click()
                setTimeout(() => URL.revokeObjectURL(a.href), 1000)
              }}
            >
              Xuất dữ liệu
            </button>
          </div>
        )}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Chọn trang"
                    checked={all}
                    onChange={() =>
                      select(
                        all
                          ? selected.filter((x) => !visible.some((r) => r.id === x))
                          : [...new Set([...selected, ...visible.map((r) => r.id)])],
                      )
                    }
                  />
                </th>
                {active.map((k) => (
                  <th key={k} data-field={k}>
                    <button
                      onClick={() => {
                        by(sort === k ? '-' + k : k)
                        jump(1)
                      }}
                    >
                      {names[k]}
                      {key === k ? (
                        sort.startsWith('-') ? (
                          ' ↓'
                        ) : (
                          ' ↑'
                        )
                      ) : (
                        <ChevronsUpDown size={13} />
                      )}
                    </button>
                  </th>
                ))}
                {!order && <th />}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr
                  key={r.id}
                  className="click-row"
                  onClick={(e) => {
                    if (!(e.target as HTMLElement).closest('input,button,a,select,option'))
                      go({ id: r.id })
                  }}
                >
                  <td>
                    <input
                      type="checkbox"
                      aria-label={'Chọn ' + r.id}
                      checked={selected.includes(r.id)}
                      onChange={() =>
                        select(
                          selected.includes(r.id)
                            ? selected.filter((x) => x !== r.id)
                            : [...selected, r.id],
                        )
                      }
                    />
                  </td>
                  {active.map((k, j) => (
                    <td key={k} data-field={k}>
                      {j === 0 ? (
                        <button className="cell-name" onClick={() => go({ id: r.id })}>
                          {order ? (
                            '#' + r.id
                          ) : (
                            <>
                              <span className="thumb">
                                <Picture r={r} />
                              </span>
                              <span>
                                {r.name}
                                <small>{r.slug || r.id}</small>
                              </span>
                            </>
                          )}
                        </button>
                      ) : order && k === 'name' ? (
                        <div className="order-buyer">
                          <span aria-hidden="true">
                            {r.name?.trim().split(/\s+/).at(-1)?.[0]?.toUpperCase() || '?'}
                          </span>
                          <div>
                            {r.name}
                            {r.phone && <small>{r.phone}</small>}
                          </div>
                        </div>
                      ) : order && k === 'date' ? (
                        r.date?.split('-').reverse().join('/')
                      ) : k === 'status' ? (
                        order ? (
                          <StatusPicker row={r} />
                        ) : (
                          <State value={status(r)} />
                        )
                      ) : ['price', 'total'].includes(k) ? (
                        k === 'price' ? (
                          variants(r).some((v) => v.active !== false) ? (
                            'Từ ' + money(+r[k])
                          ) : (
                            '—'
                          )
                        ) : (
                          money(+r[k])
                        )
                      ) : (
                        value(r, k)
                      )}
                    </td>
                  ))}
                  {!order && (
                    <td>
                      <button aria-label={'Sửa ' + r.name} onClick={() => edit(r)}>
                        <Pencil />
                      </button>

                      <button
                        aria-label={'Xóa ' + r.name}
                        onClick={() => {
                          select(selected.filter((x) => x !== r.id))
                          remove(r)
                        }}
                      >
                        <Trash2 />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!hits.length && <p className="table-empty">Không tìm thấy kết quả.</p>}
        <div className="linebar">
          Số dòng
          <select
            aria-label="Số dòng"
            value={limit}
            onChange={(e) => {
              size(+e.target.value)
              jump(1)
            }}
          >
            {[5, 10, 20].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <span className="grow" />
          {hits.length} kết quả
          <button
            disabled={current === 1}
            aria-label="Trang trước"
            onClick={() => jump(current - 1)}
          >
            <ChevronLeft />
          </button>
          {current} / {pages}
          <button
            disabled={current === pages}
            aria-label="Trang sau"
            onClick={() => jump(current + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </section>
    </div>
  )
}
