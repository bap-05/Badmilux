import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  GitCompareArrows,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  SlidersHorizontal,
  X,
  Check,
} from 'lucide-react'
import { brands, categories, products } from '../mocks/catalog'
import { ProductCard } from '../components/ProductCard'
import { ProductArt } from '../components/ProductArt'
import {
  Badge,
  Breadcrumb,
  Button,
  Drawer,
  EmptyState,
  Input,
  Pagination,
  Select,
  Tabs,
} from '../components/ui'
import { FilterButton } from '../layouts/StoreLayout'
import { useShop } from '../stores/shop'
import { money } from '../utils/format'

function normalize(value: string) {
  return value
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}
export function CatalogPage({ search = false }: { search?: boolean }) {
  const [params, setParams] = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const compare = useShop((state) => state.compare)
  const query = params.get('q') ?? '',
    category = params.get('category') ?? '',
    brand = params.get('brand') ?? '',
    collection = params.get('collection') ?? '',
    sort = params.get('sort') ?? 'featured',
    budget = Number(params.get('budget') ?? 6000000)
  const setFilter = (key: string, value: string) => {
    // Read the current URL so consecutive filter changes do not revive stale values.
    const next = new URLSearchParams(window.location.search)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('page')
    setParams(next)
  }
  const filtered = products.filter(
    (product) =>
      (!category || category === product.category) &&
      (!brand || brand === product.brand) &&
      (!collection || collection === product.style) &&
      product.price <= budget &&
      normalize(`${product.name} ${product.brand} ${product.category}`).includes(normalize(query)),
  )
  filtered.sort((a, b) =>
    sort === 'price-asc'
      ? a.price - b.price
      : sort === 'price-desc'
        ? b.price - a.price
        : sort === 'name'
          ? a.name.localeCompare(b.name)
          : 0,
  )
  const totalPages = Math.ceil(filtered.length / 9),
    page = Math.max(1, Math.min(Number(params.get('page') ?? 1) || 1, totalPages || 1))
  const filters = (
    <div className="filter-content">
      <div className="filter-heading">
        <h3>
          <SlidersHorizontal size={18} /> Bộ lọc
        </h3>
        <button className="text-link" onClick={() => setParams(query ? { q: query } : {})}>
          Đặt lại
        </button>
      </div>
      <fieldset>
        <legend>Danh mục sản phẩm</legend>
        {['', ...categories].map((item) => (
          <label className="check-field" key={item}>
            <input
              type="radio"
              name={filtersOpen ? 'category-mobile' : 'category'}
              checked={category === item}
              onChange={() => setFilter('category', item)}
            />
            <span>{item || 'Tất cả sản phẩm'}</span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Thương hiệu</legend>
        {['', ...brands].map((item) => (
          <label className="check-field" key={item}>
            <input
              type="radio"
              name={filtersOpen ? 'brand-mobile' : 'brand'}
              checked={brand === item}
              onChange={() => setFilter('brand', item)}
            />
            <span>{item || 'Tất cả thương hiệu'}</span>
          </label>
        ))}
      </fieldset>
      <label className="field">
        <span>Ngân sách tối đa</span>
        <strong>{money(budget)}</strong>
        <input
          type="range"
          min="200000"
          max="6000000"
          step="100000"
          value={budget}
          onChange={(event) => setFilter('budget', event.target.value)}
        />
      </label>
      <Select
        label="Lối chơi"
        value={collection}
        onChange={(event) => setFilter('collection', event.target.value)}
      >
        <option value="">Mọi lối chơi</option>
        {['Tấn công', 'Phòng thủ', 'Toàn diện', 'Người mới'].map((item) => (
          <option key={item}>{item}</option>
        ))}
      </Select>
    </div>
  )
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: search ? 'Tìm kiếm' : 'Sản phẩm' }]} />
      <div className="catalog-intro">
        <p className="eyebrow">THE BADMILUX COLLECTION</p>
        <h1>
          {search
            ? 'Tìm đúng điều bạn cần.'
            : category ||
              (collection
                ? `Dành cho lối chơi ${collection.toLowerCase()}.`
                : 'Người đồng đội tiếp theo.')}
        </h1>
        <p>Được lựa chọn cho từng phong cách. Sẵn sàng cùng bạn ra sân.</p>
      </div>
      {search && (
        <div className="catalog-search">
          <Input
            label="Tìm kiếm sản phẩm"
            placeholder="Tên sản phẩm hoặc thương hiệu…"
            value={query}
            onChange={(event) => setFilter('q', event.target.value)}
          />
        </div>
      )}
      <div className="catalog-layout">
        <aside className="desktop-filters">{filters}</aside>
        <div>
          <div className="catalog-toolbar">
            <span>
              <strong>{filtered.length}</strong> sản phẩm
            </span>
            <FilterButton onClick={() => setFiltersOpen(true)} />
            <Select
              label="Sắp xếp"
              value={sort}
              onChange={(event) => setFilter('sort', event.target.value)}
            >
              <option value="featured">Nổi bật</option>
              <option value="price-asc">Giá tăng dần</option>
              <option value="price-desc">Giá giảm dần</option>
              <option value="name">Tên A–Z</option>
            </Select>
          </div>
          <div className="active-filters">
            {[
              ['category', category],
              ['brand', brand],
              ['collection', collection],
            ]
              .filter(([, value]) => value)
              .map(([key, value]) => (
                <button key={key} onClick={() => setFilter(key, '')}>
                  {value}
                  <X size={13} />
                </button>
              ))}
          </div>
          {filtered.length ? (
            <div className="product-grid catalog-products">
              {filtered.slice((page - 1) * 9, page * 9).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Chưa tìm thấy người đồng đội phù hợp"
              description="Thử một từ khóa khác hoặc đặt lại bộ lọc."
            />
          )}
          <Pagination
            page={page}
            total={totalPages}
            onChange={(value) => {
              const next = new URLSearchParams(params)
              next.set('page', String(value))
              setParams(next)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          />
        </div>
      </div>
      <Drawer open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Tìm lựa chọn phù hợp">
        {filters}
        <Button className="full-width" onClick={() => setFiltersOpen(false)}>
          Xem {filtered.length} sản phẩm
        </Button>
      </Drawer>
      {compare.length > 0 && (
        <div className="compare-bar">
          <GitCompareArrows size={18} />
          <span>{compare.length}/3 sản phẩm</span>
          <Link to="/so-sanh" className="btn btn-primary">
            So sánh ngay
          </Link>
        </div>
      )}
    </div>
  )
}

export function ProductPage() {
  const { id } = useParams(),
    product = products.find((item) => item.id === id)
  const [variant, setVariant] = useState(''),
    [quantity, setQuantity] = useState(1),
    [tab, setTab] = useState('Câu chuyện sản phẩm')
  const { addToCart, favorites, toggleFavorite, compare, toggleCompare } = useShop()
  if (!product) return <NotFoundPage />
  const variants =
    product.category === 'Vợt cầu lông'
      ? ['4U / G5', '3U / G5']
      : product.category === 'Giày cầu lông'
        ? ['38', '39', '40', '41', '42']
        : product.category === 'Trang phục'
          ? ['S', 'M', 'L', 'XL']
          : ['Tiêu chuẩn']
  const selected = variants.includes(variant) ? variant : variants[0]
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'Sản phẩm', to: '/san-pham' }, { label: product.name }]} />
      <div className="product-detail">
        <div className="detail-gallery">
          <div className="detail-main-art">
            <Badge>{product.tag || 'COURT ESSENTIAL'}</Badge>
            <ProductArt product={product} />
            <small>Khám phá thiết kế và màu sắc</small>
          </div>
          <div className="gallery-caption">
            <span>BADMILUX / PRODUCT STUDY</span>
            <span>{product.brand}</span>
          </div>
        </div>
        <div className="detail-info">
          <p className="eyebrow">
            {product.brand} / {product.category}
          </p>
          <h1>{product.name}</h1>
          <p>{product.description}</p>
          <div className="detail-price">
            <strong>{money(product.price)}</strong>
            <del>{money(product.originalPrice)}</del>
            <Badge tone="lime">
              −{Math.round((1 - product.price / product.originalPrice) * 100)}%
            </Badge>
          </div>
          <p className="stock">
            <Check size={15} /> {product.stock} sản phẩm trong kho
          </p>
          <div className="variant-picker">
            <span>
              {product.category === 'Giày cầu lông' || product.category === 'Trang phục'
                ? 'Kích thước'
                : 'Phiên bản'}
            </span>
            <div>
              {variants.map((item) => (
                <button
                  key={item}
                  onClick={() => setVariant(item)}
                  className={selected === item ? 'selected' : ''}
                  aria-pressed={selected === item}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="detail-buy">
            <div className="quantity">
              <button
                aria-label="Giảm số lượng"
                disabled={quantity === 1}
                onClick={() => setQuantity(quantity - 1)}
              >
                <Minus size={16} />
              </button>
              <span>{quantity}</span>
              <button
                aria-label="Tăng số lượng"
                disabled={quantity >= product.stock}
                onClick={() => setQuantity(quantity + 1)}
              >
                <Plus size={16} />
              </button>
            </div>
            <Button onClick={() => addToCart(product.id, selected, 0, quantity)}>
              <ShoppingBag size={18} /> Thêm vào giỏ hàng
            </Button>
          </div>
          <div className="detail-actions">
            <button
              aria-pressed={favorites.includes(product.id)}
              onClick={() => toggleFavorite(product.id)}
            >
              <Heart size={18} fill={favorites.includes(product.id) ? 'currentColor' : 'none'} />{' '}
              {favorites.includes(product.id) ? 'Đã yêu thích' : 'Yêu thích'}
            </button>
            <button
              aria-pressed={compare.includes(product.id)}
              onClick={() => toggleCompare(product.id)}
            >
              <GitCompareArrows size={18} />{' '}
              {compare.includes(product.id) ? 'Bỏ so sánh' : 'So sánh sản phẩm'}
            </button>
          </div>
          <div className="detail-specs">
            {[
              ['Trọng lượng', product.weight],
              ['Cân bằng', product.balance],
              ['Độ linh hoạt', product.flex],
            ].map(([key, value]) => (
              <div key={key}>
                <span>{key}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <p className="demo-note">
            Chọn biến thể phù hợp với phong cách và sức tay của bạn.
          </p>
        </div>
      </div>
      <section className="detail-description">
        <Tabs
          options={['Câu chuyện sản phẩm', 'Thông số chi tiết', 'Giao hàng & đổi trả']}
          value={tab}
          onChange={setTab}
        />
        {tab === 'Câu chuyện sản phẩm' ? (
          <div>
            <h2>Cảm nhận khác biệt trong từng đường cầu.</h2>
            <p>
              {product.description} Mỗi lựa chọn tốt bắt đầu từ việc hiểu cách bạn chơi. Khám phá tư
              vấn chọn vợt để tìm sự kết hợp phù hợp với trình độ, thể lực và mục tiêu của bạn.
            </p>
          </div>
        ) : tab === 'Thông số chi tiết' ? (
          <dl className="spec-list">
            {Object.entries({
              'Thương hiệu': product.brand,
              'Danh mục': product.category,
              'Phong cách': product.style,
              'Trọng lượng': product.weight,
              'Cân bằng': product.balance,
              'Độ linh hoạt': product.flex,
            }).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>
            Tìm hiểu thông tin giao hàng và điều kiện đổi trả trước khi đặt hàng.{' '}
            <Link className="text-link" to="/lien-he">
              Xem thông tin hỗ trợ
            </Link>
          </p>
        )}
      </section>
      <section className="section">
        <div className="section-heading">
          <h2>Cùng bạn hoàn thiện cuộc chơi.</h2>
          <Link className="text-link" to="/san-pham">
            Xem bộ sưu tập
          </Link>
        </div>
        <div className="product-grid">
          {products
            .filter((item) => item.id !== product.id)
            .slice(0, 4)
            .map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
        </div>
      </section>
    </div>
  )
}
export function FavoritesPage() {
  const favorites = useShop((state) => state.favorites)
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'Yêu thích' }]} />
      <div className="page-heading">
        <p className="eyebrow">YOUR PERSONAL SELECTION</p>
        <h1>Những lựa chọn dành riêng.</h1>
        <p>Lưu lại cảm hứng cho lần ra sân tiếp theo.</p>
      </div>
      {favorites.length ? (
        <div className="product-grid">
          {products
            .filter((product) => favorites.includes(product.id))
            .map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
        </div>
      ) : (
        <EmptyState title="Danh sách yêu thích đang chờ bạn" />
      )}
    </div>
  )
}
export function ComparePage() {
  const { compare, toggleCompare } = useShop(),
    selected = products.filter((product) => compare.includes(product.id))
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'So sánh' }]} />
      <div className="page-heading">
        <p className="eyebrow">FIND YOUR ADVANTAGE</p>
        <h1>Đặt lựa chọn lên bàn cân.</h1>
        <p>So sánh tối đa 3 sản phẩm. Khám phá sự khác biệt theo từng lối chơi.</p>
      </div>
      {selected.length ? (
        <div className="comparison-grid">
          {selected.map((product) => (
            <div className="comparison-card" key={product.id}>
              <button
                className="icon-btn comparison-remove"
                onClick={() => toggleCompare(product.id)}
                aria-label={`Bỏ ${product.name}`}
              >
                <X size={18} />
              </button>
              <ProductArt product={product} />
              <p className="eyebrow">{product.brand}</p>
              <h2>{product.name}</h2>
              <strong>{money(product.price)}</strong>
              <svg
                className="radar"
                viewBox="0 0 240 210"
                role="img"
                aria-label={`Sức mạnh ${product.power}, kiểm soát ${product.control}, tốc độ ${product.speed}`}
              >
                <polygon points="120,25 215,180 25,180" fill="none" stroke="#cbd5c7" />
                <polygon points="120,65 174,155 66,155" fill="none" stroke="#dce3d8" />
                <polygon
                  points={`120,${130 - product.power} ${120 + product.control * 0.95},${130 + product.control * 0.5} ${120 - product.speed * 0.95},${130 + product.speed * 0.5}`}
                  fill="#c8f45d66"
                  stroke="#12372a"
                  strokeWidth="2"
                />
                <text x="120" y="15" textAnchor="middle">
                  Sức mạnh
                </text>
                <text x="199" y="203" textAnchor="middle">
                  Kiểm soát
                </text>
                <text x="40" y="203" textAnchor="middle">
                  Tốc độ
                </text>
              </svg>
              <dl className="spec-list">
                {[
                  ['Lối chơi', product.style],
                  ['Trọng lượng', product.weight],
                  ['Cân bằng', product.balance],
                  ['Độ linh hoạt', product.flex],
                  ['Sức mạnh', String(product.power)],
                  ['Kiểm soát', String(product.control)],
                  ['Tốc độ', String(product.speed)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <Link className="btn btn-primary full-width" to={`/san-pham/${product.id}`}>
                Khám phá sản phẩm
              </Link>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="Chưa có sản phẩm để so sánh"
          description="Dùng nút so sánh trên thẻ sản phẩm để thêm lựa chọn của bạn."
        />
      )}
    </div>
  )
}
export function NotFoundPage() {
  return (
    <div className="container not-found">
      <span>404</span>
      <p className="eyebrow">OUT OF COURT</p>
      <h1>Đường cầu này ra ngoài sân rồi.</h1>
      <p>Trang bạn tìm không tồn tại. Hãy trở về để tiếp tục cuộc chơi.</p>
      <Link className="btn btn-primary" to="/">
        Về trang chủ
      </Link>
    </div>
  )
}
