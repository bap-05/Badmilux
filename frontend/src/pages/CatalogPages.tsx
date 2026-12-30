import { displayTags, playStyles, tagKey } from '../utils/productLabels'
import { hiddenCategories } from '../pages/categoryTree'
import { visibleProducts } from './brandSettings'
import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { Link, useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import {
  Crosshair,
  GitCompareArrows,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  SlidersHorizontal,
  X,
  Check,
} from 'lucide-react'
import { categories, products as rawProducts } from '../mocks/catalog'
import { ProductCard, type CardProduct } from '../components/ProductCard'
import { ProductArt } from '../components/ProductArt'
import { OfferPrice } from '../components/OfferPrice'
import {
  Badge,
  Breadcrumb,
  Button,
  Drawer,
  EmptyState,
  Input,
  Pagination,
  Select,
  Skeleton,
  Tabs,
} from '../components/ui'
import { FilterButton, type StoreOutletContext } from '../layouts/StoreLayout'
import {
  fetchCatalog,
  fetchCategoryNames,
  fetchProduct,
  productVisitId,
  recordProductView,
  type ProductDetail,
} from '../services/catalog'
import { useShop } from '../stores/shop'
import { addCartItem, useCartSaving } from '../stores/cart'
import { cartApiEnabled } from '../services/cart'
import { money } from '../utils/format'
import { offer, productOptions, usePromotion } from '../utils/promotions'
import { favoriteKey, defaultVariant, demoDetails, toCatalogCard } from '../utils/catalogCards'

function normalize(value: string) {
  return value
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}

export function CatalogPage({ search = false }: { search?: boolean }) {
  const [params, setParams] = useSearchParams()
  const category = params.get('category') ?? ''
  const { openRacketFinder } = useOutletContext<StoreOutletContext>()
  const showRacketFinder = !search && category === 'Vợt cầu lông'
  const campaign = usePromotion()
  const displayPrice = (product: CardProduct) =>
    cartApiEnabled ? product.price : offer(product, product.variantLabel, campaign).price
  const [filtersOpen, setFiltersOpen] = useState(false)
  const compare = useShop((state) => state.compare)
  const live = Boolean(import.meta.env.VITE_API_BASE_URL)
  const [result, setResult] = useState<{
    category: string
    products: CardProduct[] | 'unavailable'
  } | null>(null)
  const [categoryNames, setCategoryNames] = useState<string[]>([])
  const catalog = result?.category === category ? result.products : null
  useEffect(() => {
    if (!live) return
    const controller = new AbortController()
    fetchCatalog(controller.signal, category)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ category, products: data.map(toCatalogCard) })
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ category, products: 'unavailable' })
      })
    return () => controller.abort()
  }, [live, category])
  useEffect(() => {
    if (!live) return
    const controller = new AbortController()
    fetchCategoryNames(controller.signal)
      .then((names) => {
        if (!controller.signal.aborted) setCategoryNames(names)
      })
      .catch(() => {
        if (!controller.signal.aborted) setCategoryNames([])
      })
    return () => controller.abort()
  }, [live])
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [category])
  const entries = live
    ? Array.isArray(catalog)
      ? visibleProducts(catalog)
      : []
    : visibleProducts(rawProducts)
  const categoryOptions = live
    ? [...new Set([...categoryNames, ...entries.map((item) => item.category)])]
    : categories.filter((c) => !hiddenCategories().has(c))
  const brandOptions = [...new Set(entries.map((item) => item.brand))]
  const budgetMax = Math.max(
    6_000_000,
    ...entries.map((item) => Math.ceil(item.price / 100_000) * 100_000),
  )
  const query = params.get('q') ?? '',
    brand = params.get('brand') ?? '',
    collection = params.get('collection') ?? '',
    tag = tagKey(params.get('tag')),
    sort = params.get('sort') ?? 'featured',
    budget = Number(params.get('budget') ?? budgetMax)
  const availableTags = new Set(entries.map((p) => tagKey(p.tag)).filter(Boolean))
  if (tag) availableTags.add(tag)
  const tags = [...new Set([...displayTags.filter((t) => availableTags.has(t)), ...availableTags])]
  const styles = [
    ...new Set([...playStyles, ...entries.map((p) => p.style), collection].filter(Boolean)),
  ]
  const setFilter = (key: string, value: string) => {
    // Read the current URL so consecutive filter changes do not revive stale values.
    const next = new URLSearchParams(window.location.search)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('page')
    setParams(next)
  }
  const filtered = entries.filter(
    (product) =>
      (live || !category || category === product.category) &&
      (!brand || brand === product.brand) &&
      (!collection || collection === product.style) &&
      (!tag || tag === tagKey(product.tag)) &&
      displayPrice(product) <= budget &&
      normalize(`${product.name} ${product.brand} ${product.category}`).includes(normalize(query)),
  )
  filtered.sort((a, b) =>
    sort === 'price-asc'
      ? displayPrice(a) - displayPrice(b)
      : sort === 'price-desc'
        ? displayPrice(b) - displayPrice(a)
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
      <Select
        label="Lối chơi"
        value={collection}
        onChange={(event) => setFilter('collection', event.target.value)}
      >
        <option value="">Mọi lối chơi</option>
        {styles.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </Select>
      <Select
        label="Nhãn hiển thị"
        value={tag}
        onChange={(event) => setFilter('tag', event.target.value)}
      >
        <option value="">Tất cả nhãn</option>
        {tags.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </Select>
      <fieldset>
        <legend>Danh mục sản phẩm</legend>
        {['', ...categoryOptions].map((item) => (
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
        {['', ...brandOptions].map((item) => (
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
          max={budgetMax}
          step="100000"
          value={budget}
          onChange={(event) => setFilter('budget', event.target.value)}
        />
      </label>
    </div>
  )
  return (
    <div className="container page-space">
      <Breadcrumb
        items={
          category
            ? [
                { label: search ? 'Tìm kiếm' : 'Sản phẩm', to: search ? '/tim-kiem' : '/san-pham' },
                { label: category },
              ]
            : [{ label: search ? 'Tìm kiếm' : 'Sản phẩm' }]
        }
      />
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
          <div className={`catalog-toolbar${showRacketFinder ? ' catalog-toolbar--racket' : ''}`}>
            <span aria-live="polite">
              {live && catalog === null ? (
                'Đang tải sản phẩm…'
              ) : (
                <>
                  <strong>{filtered.length}</strong> sản phẩm
                </>
              )}
            </span>
            <FilterButton onClick={() => setFiltersOpen(true)} />
            {showRacketFinder && (
              <Button type="button" variant="secondary" className="catalog-racket-advice" onClick={openRacketFinder}>
                <Crosshair size={16} aria-hidden="true" /> Chưa biết chọn vợt nào?
              </Button>
            )}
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
              ['tag', tag],
            ]
              .filter(([, value]) => value)
              .map(([key, value]) => (
                <button key={key} onClick={() => setFilter(key, '')}>
                  {value}
                  <X size={13} />
                </button>
              ))}
          </div>
          {live && catalog === null ? (
            <Skeleton />
          ) : catalog === 'unavailable' ? (
            <EmptyState
              title="Chưa tải được danh mục"
              description="Hãy tải lại trang để thử lại."
            />
          ) : filtered.length ? (
            <div className="product-grid catalog-products">
              {filtered.slice((page - 1) * 9, page * 9).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <EmptyState
              title={
                category && entries.length === 0
                  ? 'Danh mục chưa có sản phẩm'
                  : 'Chưa tìm thấy sản phẩm phù hợp'
              }
              description={
                category && entries.length === 0
                  ? 'Bạn có thể chọn danh mục khác để tiếp tục xem.'
                  : 'Thử một từ khóa khác hoặc đặt lại bộ lọc.'
              }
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
  const { id } = useParams()
  const { key } = useLocation()
  if (!id) return <NotFoundPage />
  if (import.meta.env.VITE_API_BASE_URL) return <ApiProductPage key={`${id}:${key}`} slug={id} />

  const product = visibleProducts(rawProducts).find((item) => item.id === id)
  if (!product) return <NotFoundPage />
  return <ProductDetails key={`${id}:${key}`} product={demoDetails(product)} />
}

function ApiProductPage({ slug }: { slug: string }) {
  const [result, setResult] = useState<ProductDetail | 'not-found' | 'unavailable' | null>(null)
  const [viewFailed, setViewFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const visitId = productVisitId(slug)

    async function load() {
      let product: ProductDetail
      try {
        product = await fetchProduct(slug, signal)
      } catch (error) {
        if (!signal.aborted) {
          setResult(
            isAxiosError(error) && error.response?.status === 404 ? 'not-found' : 'unavailable',
          )
        }
        return
      }
      if (signal.aborted) return
      if (!visibleProducts([product]).length) {
        setResult('not-found')
        return
      }
      product = visibleProducts([product])[0]
      setResult(product)

      try {
        const views = await recordProductView(slug, visitId, signal)
        if (!signal.aborted) setResult({ ...product, views })
      } catch {
        if (!signal.aborted) setViewFailed(true)
      }
    }

    void load()
    return () => controller.abort()
  }, [slug])

  if (result === 'not-found') return <NotFoundPage />
  if (result === 'unavailable') {
    return (
      <div className="container page-space">
        <EmptyState title="Chưa tải được sản phẩm" description="Hãy tải lại trang để thử lại." />
      </div>
    )
  }
  if (!result)
    return (
      <div className="container page-space">
        <Skeleton />
      </div>
    )
  return <ProductDetails product={result} viewFailed={viewFailed} />
}

function ProductDetails({ product, viewFailed }: { product: ProductDetail; viewFailed?: boolean }) {
  const [params] = useSearchParams()
  const [variant, setVariant] = useState<number | null>(() =>
      params.has('variant') ? Number(params.get('variant')) : null,
    ),
    [quantity, setQuantity] = useState(1),
    [image, setImage] = useState(0),
    [tab, setTab] = useState('Câu chuyện sản phẩm')
  const { favorites, toggleFavorite, compare, toggleCompare } = useShop()
  const navigate = useNavigate()
  const saving = useCartSaving()
  const selected =
    product.variants.length === 1
      ? product.variants[0]
      : product.variants.find((item) => item.id === variant)
  const lowest = defaultVariant(product)
  const favorite = favoriteKey(product.id, selected?.id ?? lowest.id, lowest.id, favorites)
  const campaign = usePromotion()
  const gallery = selected?.images?.length ? selected.images : product.images
  const { style, balance, flex } = product.specifications
  const weight = selected?.weight ?? product.specifications.weight
  const demoProduct = visibleProducts(rawProducts).find((item) => item.id === product.id)
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'Sản phẩm', to: '/san-pham' }, { label: product.name }]} />
      <div className="product-detail">
        <div className="detail-gallery">
          <div className="detail-main-art">
            <Badge>{product.tag || 'COURT ESSENTIAL'}</Badge>
            {gallery?.[image] ? (
              <img className="product-art" src={gallery[image]} alt={product.name} />
            ) : (
              <ProductArt product={product} />
            )}
            <small>Khám phá thiết kế và màu sắc</small>
          </div>
          {gallery && gallery.length > 1 && (
            <div className="detail-thumbnails" aria-label="Ảnh sản phẩm">
              {gallery.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  aria-label={`Xem ảnh ${index + 1}`}
                  aria-pressed={index === image}
                  onClick={() => setImage(index)}
                >
                  <img src={url} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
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
          {product.views !== undefined && (
            <p aria-live="polite">{product.views.toLocaleString('vi-VN')} lượt xem</p>
          )}
          {viewFailed && <p role="status">Chưa cập nhật lượt xem. Hãy tải lại trang để thử lại.</p>}
          <p>{product.description}</p>
          <div className="detail-price">
            {!selected ? (
              <strong>
                {product.variants.some((item) => item.price !== lowest.price) && 'Từ '}
                {money(lowest.price)}
              </strong>
            ) : campaign && !cartApiEnabled ? (
              <OfferPrice
                product={{ ...product, price: selected.price }}
                variant={selected.label}
              />
            ) : !cartApiEnabled && product.views === undefined && demoProduct ? (
              <OfferPrice product={demoProduct} variant={selected.label} />
            ) : (
              <>
                <strong>{money(selected.price)}</strong>
                {selected.originalPrice > selected.price && (
                  <>
                    <del>{money(selected.originalPrice)}</del>
                    <Badge tone="lime">
                      −{Math.round((1 - selected.price / selected.originalPrice) * 100)}%
                    </Badge>
                  </>
                )}
              </>
            )}
          </div>
          <p className="stock">
            {!selected ? (
              'Chọn phiên bản để xem số lượng còn lại.'
            ) : selected.stock > 0 ? (
              <>
                <Check size={15} /> {selected.stock} sản phẩm trong kho
              </>
            ) : (
              'Hết hàng'
            )}
          </p>
          <div className="variant-picker">
            <span>
              {product.category === 'Giày cầu lông' || product.category === 'Trang phục'
                ? 'Kích thước'
                : 'Phiên bản'}
            </span>
            <div>
              {product.variants.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setVariant(item.id)
                    setQuantity(1)
                    setImage(0)
                  }}
                  className={selected?.id === item.id ? 'selected' : ''}
                  aria-pressed={selected?.id === item.id}
                >
                  {item.label}
                  {item.stock < 1 && ' · Hết hàng'}
                </button>
              ))}
            </div>
          </div>
          {(cartApiEnabled || demoProduct) && (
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
                  disabled={!selected || quantity >= selected.stock}
                  onClick={() => setQuantity(quantity + 1)}
                >
                  <Plus size={16} />
                </button>
              </div>
              <Button
                variant={cartApiEnabled ? 'secondary' : 'primary'}
                disabled={saving || !selected || selected.stock < quantity}
                onClick={() => selected && addCartItem(product.id, selected, quantity)}
              >
                <ShoppingBag size={18} /> Thêm vào giỏ hàng
              </Button>
            </div>
          )}
          {cartApiEnabled && (
            <Button
              className="full-width detail-buy-now"
              disabled={saving || !selected || selected.stock < quantity}
              onClick={() => {
                if (!useShop.getState().userId) return useShop.getState().requestAuth()
                if (selected)
                  navigate('/thanh-toan?variantId=' + selected.id + '&quantity=' + quantity)
              }}
            >
              Mua ngay
            </Button>
          )}
          <div className="detail-actions">
            <button
              aria-pressed={favorites.includes(favorite)}
              onClick={() => toggleFavorite(favorite)}
            >
              <Heart size={18} fill={favorites.includes(favorite) ? 'currentColor' : 'none'} />{' '}
              {favorites.includes(favorite) ? 'Đã yêu thích' : 'Yêu thích'}
            </button>
            {demoProduct && (
              <button
                aria-pressed={compare.includes(product.id)}
                onClick={() => toggleCompare(product.id)}
              >
                <GitCompareArrows size={18} />{' '}
                {compare.includes(product.id) ? 'Bỏ so sánh' : 'So sánh sản phẩm'}
              </button>
            )}
          </div>
          <div className="detail-specs">
            {[
              ['Trọng lượng', weight],
              ['Cân bằng', balance],
              ['Độ linh hoạt', flex],
            ]
              .filter(([, value]) => value)
              .map(([key, value]) => (
                <div key={key}>
                  <span>{key}</span>
                  <strong>{value}</strong>
                </div>
              ))}
          </div>
          <p className="demo-note">Chọn biến thể phù hợp với phong cách và sức tay của bạn.</p>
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
              'Phong cách': style,
              'Trọng lượng': weight,
              'Cân bằng': balance,
              'Độ linh hoạt': flex,
            })
              .filter(([, value]) => value)
              .map(([key, value]) => (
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
          {visibleProducts(rawProducts)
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
export function FavoritesPage({ inAccount = false }: { inAccount?: boolean }) {
  const favorites = useShop((state) => state.favorites)
  const live = !!import.meta.env.VITE_API_BASE_URL
  const [catalog, setCatalog] = useState<ProductDetail[] | null | false>(null)
  useEffect(() => {
    if (!live) return
    const controller = new AbortController()
    fetchCatalog(controller.signal)
      .then(setCatalog)
      .catch(() => {
        if (!controller.signal.aborted) setCatalog(false)
      })
    return () => controller.abort()
  }, [live])
  const cards: CardProduct[] = live
    ? visibleProducts(catalog || []).flatMap((p) =>
        p.variants
          .filter((v) =>
            favorites.includes(favoriteKey(p.id, v.id, defaultVariant(p).id, favorites)),
          )
          .map((v) => ({
            ...toCatalogCard(p),
            variantId: v.id,
            variantLabel: v.label,
            price: v.price,
            originalPrice: v.originalPrice,
            image: v.images?.[0] || p.images?.[0],
            showVariant: true,
            canQuickAdd: cartApiEnabled && p.variants.some((item) => item.stock > 0),
          })),
      )
    : visibleProducts(rawProducts).flatMap((p) =>
        productOptions(p.category).flatMap((label, i) =>
          favorites.includes(favoriteKey(p.id, i, 0, favorites))
            ? [{ ...p, variantLabel: label, variantId: i, showVariant: true }]
            : [],
        ),
      )

  return (
    <div className={inAccount ? 'account-favorites' : 'container page-space'}>
      {!inAccount && <Breadcrumb items={[{ label: 'Yêu thích' }]} />}
      <div className="page-heading">
        <p className="eyebrow">YOUR PERSONAL SELECTION</p>
        <h1>{inAccount ? 'Sản phẩm yêu thích' : 'Những lựa chọn dành riêng.'}</h1>
        <p>Lưu lại cảm hứng cho lần ra sân tiếp theo.</p>
      </div>
      {live && catalog === null ? (
        <p>Đang tải…</p>
      ) : catalog === false ? (
        <p>Chưa tải được danh sách yêu thích.</p>
      ) : cards.length ? (
        <div className="product-grid">
          {cards.map((p) => (
            <ProductCard key={p.id + '#' + p.variantId} product={p} />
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
    selected = visibleProducts(rawProducts).filter((product) => compare.includes(product.id))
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
              <OfferPrice product={product} />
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
