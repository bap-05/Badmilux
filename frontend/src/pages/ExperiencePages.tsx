import { Fee, useRates } from '../components/ServiceFees'
import { visibleProducts } from './brandSettings'
import { StudioPicker } from './StudioPicker'
import { useEffect, useRef, useState } from 'react'
import { fetchCatalog, type CatalogProduct } from '../services/catalog'
import { addCartItem, useCartSaving } from '../stores/cart'
import { cartApiEnabled } from '../services/cart'
import { Link, useNavigate } from 'react-router-dom'
import { useShop } from '../stores/shop'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  RotateCcw,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react'
import { products } from '../mocks/catalog'
import {
  advisorSteps,
  findRackets,
  toRacketProfile,
  type RacketProfile,
} from '../services/racketFinder'
import { Breadcrumb, Button } from '../components/ui'
import { ProductArt } from '../components/ProductArt'
import { ProductCard, type CardProduct } from '../components/ProductCard'
import { toCatalogCard } from '../utils/catalogCards'
import { money } from '../utils/format'
import { offer, usePromotion } from '../utils/promotions'

const levelDescriptions = [
  'Đang làm quen với các cú đánh cơ bản.',
  'Ra sân đều đặn và đã có lối chơi riêng.',
  'Thường tham gia giao lưu hoặc thi đấu.',
]

const racketCategory = 'Vợt cầu lông'
const racketPriceRanges = {
  under_1500: [0, 1_499_999],
  '1500_to_3000': [1_500_000, 2_999_999],
  '3000_to_4500': [3_000_000, 4_500_000],
  over_4500: [4_500_001, Infinity],
}

export function AdvisorPage() {
  const [step, setStep] = useState(0),
    [answers, setAnswers] = useState<number[]>([]),
    [profile, setProfile] = useState<RacketProfile>(),
    [result, setResult] = useState<CardProduct[] | 'error'>()
  const live = Boolean(import.meta.env.VITE_API_BASE_URL)
  const campaign = usePromotion()
  const reducedMotion = useReducedMotion()
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  const done = Boolean(profile)
  const question = advisorSteps[step]
  const lastStep = step === advisorSteps.length - 1
  const choose = (index: number) =>
    setAnswers((items) => {
      const copy = [...items]
      copy[step] = index
      return copy
    })
  function submit() {
    setResult(undefined)
    setProfile(toRacketProfile(answers))
  }

  useEffect(() => {
    const heading = resultsHeading.current
    if (done && heading) {
      heading.focus({ preventScroll: true })
      heading.scrollIntoView({ block: 'start' })
    }
  }, [done])

  useEffect(() => {
    if (!live || !profile) return
    const controller = new AbortController()
    const [minimum, maximum] = racketPriceRanges[profile.price]
    Promise.all([
      findRackets(profile, controller.signal),
      fetchCatalog(controller.signal, racketCategory),
    ])
      .then(([suggestions, catalog]) => {
        if (controller.signal.aborted) return
        const bySlug = new Map(visibleProducts(catalog).map((product) => [product.id, product]))
        setResult(
          suggestions.products.flatMap((suggestion) => {
            const product = bySlug.get(suggestion.slug)
            const variant = product?.variants.find((item) => item.sku === suggestion.sku)
            if (
              !product ||
              !variant ||
              variant.stock <= 0 ||
              variant.price < minimum ||
              variant.price > maximum
            )
              return []
            const weight = variant.weight ?? product.specifications.weight ?? ''
            return [
              {
                ...toCatalogCard(product),
                image: variant.images?.[0] ?? suggestion.image ?? product.images?.[0],
                variantId: variant.id,
                variantLabel: variant.label,
                showVariant: true,
                price: variant.price,
                originalPrice: variant.originalPrice,
                weight: variant.label.split(' / ').includes(weight) ? '' : weight,
                style: variant.specifications?.style ?? product.specifications.style ?? '',
              },
            ]
          }),
        )
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult('error')
      })
    return () => controller.abort()
  }, [live, profile])

  let recommendations = Array.isArray(result) ? result : []
  if (profile && !live) {
    const [minimum, maximum] = racketPriceRanges[profile.price]
    recommendations = visibleProducts(products)
      .filter((product) => {
        const price = offer(product, undefined, campaign).price
        return (
          product.category === racketCategory &&
          product.stock > 0 &&
          price >= minimum &&
          price <= maximum
        )
      })
      .map((product) => ({
        product,
        score:
          (product.style === advisorSteps[1].options[answers[1]] ? 6 : 0) +
          (profile.level === 'beginner' && product.flex === 'Dẻo' ? 7 : 0) +
          (profile.wrist === 'assisted' && product.flex !== 'Cứng' ? 5 : 0) +
          (profile.game === 'doubles' ? product.speed / 20 : product.power / 20),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ product }) => product)
  }
  const loading = live && result === undefined
  const racketCatalogLink = '/san-pham?category=' + encodeURIComponent(racketCategory)

  return (
    <div className="container page-space advisor-shell">
      <Breadcrumb items={[{ label: 'Tư vấn chọn vợt' }]} />
      {done ? (
        <div className="advisor-outcome">
          <header className="advisor-summary">
            <h1 ref={resultsHeading} tabIndex={-1}>
              Kết quả tư vấn
            </h1>
            <div className="answer-chips">
              {advisorSteps.map(({ id, label, options }, index) => (
                <span key={id}>
                  <span>{label}</span>
                  {options[answers[index]]}
                </span>
              ))}
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                setProfile(undefined)
                setStep(0)
              }}
            >
              <RotateCcw size={17} /> Điều chỉnh lựa chọn
            </Button>
          </header>
          <section
            className="advisor-results"
            aria-labelledby="advisor-results-title"
            aria-busy={loading}
          >
            <div className="advisor-results-heading">
              <h2 id="advisor-results-title">Vợt đề xuất</h2>
              <Link className="text-link" to={racketCatalogLink}>
                Xem tất cả vợt
              </Link>
            </div>
            {loading ? (
              <p className="advisor-result-message" role="status">
                Đang tìm vợt còn hàng trong tầm giá bạn chọn…
              </p>
            ) : result === 'error' ? (
              <div className="advisor-result-message">
                <p role="alert">Chưa tải được danh sách vợt. Bạn thử lại nhé.</p>
                <Button variant="secondary" onClick={submit}>
                  Thử lại
                </Button>
              </div>
            ) : recommendations.length ? (
              <div className="product-grid three-columns">
                {recommendations.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="advisor-result-message">
                <p role="status">Chưa có vợt còn hàng trong tầm giá bạn chọn.</p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setProfile(undefined)
                    setStep(advisorSteps.length - 1)
                  }}
                >
                  Đổi tầm giá
                </Button>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="advisor-page">
          <div className="advisor-intro">
            <div className="advisor-intro-copy">
              <h1>
                Chọn vợt <span>hợp lối chơi</span>
              </h1>
              <p>
                Trả lời {advisorSteps.length} câu để tìm vợt phù hợp với trình độ, lực cổ tay và tầm
                giá của bạn.
              </p>
            </div>
            <div className="advisor-art" aria-hidden="true">
              <ProductArt color="#dae5a3" accent="#d8fb7a" stringColor="#b5d383" />
            </div>
          </div>
          <div className="advisor-steps">
            <div className="step-top">
              <span aria-live="polite">
                Câu {step + 1} / {advisorSteps.length}
              </span>
              <span>{question.label}</span>
            </div>
            <div className="progress-track" aria-hidden="true">
              {advisorSteps.map(({ id }, index) => (
                <span
                  key={id}
                  data-state={index === step ? 'current' : index < step ? 'complete' : 'upcoming'}
                />
              ))}
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={reducedMotion ? false : { opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reducedMotion ? {} : { opacity: 0, x: -12 }}
                transition={{ duration: reducedMotion ? 0 : 0.18 }}
              >
                <h2 id="advisor-question">{question.title}</h2>
                <div className="advisor-options" role="group" aria-labelledby="advisor-question">
                  {question.options.map((option, index) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={answers[step] === index}
                      aria-labelledby={step === 0 ? `advisor-option-${index}` : undefined}
                      aria-describedby={
                        step === 0 ? `advisor-option-description-${index}` : undefined
                      }
                      onClick={() => choose(index)}
                    >
                      <span className="advisor-option-copy">
                        <strong id={step === 0 ? `advisor-option-${index}` : undefined}>
                          {option}
                        </strong>
                        {step === 0 && (
                          <small id={`advisor-option-description-${index}`}>
                            {levelDescriptions[index]}
                          </small>
                        )}
                      </span>
                      <span className="advisor-option-mark" aria-hidden="true">
                        {answers[step] === index && <Check size={14} strokeWidth={2.7} />}
                      </span>
                    </button>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>
            <div className="step-actions">
              <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>
                <ArrowLeft size={17} aria-hidden="true" /> Quay lại
              </Button>
              <Button
                disabled={answers[step] === undefined}
                onClick={() => (lastStep ? submit() : setStep(step + 1))}
              >
                {lastStep ? 'Xem đề xuất' : 'Tiếp tục'} <ArrowRight size={17} aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function BuilderPage() {
  const [catalog, set] = useState<CatalogProduct[]>(),
    [error, fail] = useState(false)
  useEffect(() => {
    const c = new AbortController()
    fetchCatalog(c.signal)
      .then(set)
      .catch(() => {
        if (!c.signal.aborted) fail(true)
      })
    return () => c.abort()
  }, [])
  if (error || !cartApiEnabled)
    return (
      <p className="container page-space" role="alert">
        Cần kết nối kho sản phẩm để tạo thiết kế. Vui lòng tải lại trang.
      </p>
    )
  if (!catalog) return <p className="container page-space">Đang tải mẫu vợt…</p>
  return <Builder catalog={catalog} />
}
function Builder({ catalog }: { catalog: CatalogProduct[] }) {
  const navigate = useNavigate()
  const [id, select] = useState(''),
    [vid, version] = useState(0),
    [sid, string] = useState(0),
    [gid, grip] = useState(0)
  const [tension, setTension] = useState(10.5),
    [note, setNote] = useState('')
  const saving = useCartSaving()
  const { rates } = useRates()
  if (!rates)
    return (
      <p className="container page-space">
        {rates === null ? 'Không tải được giá công. Vui lòng tải lại trang.' : 'Đang tải giá công…'}
      </p>
    )
  const rackets = catalog.filter(
    (p) =>
      p.category === 'Vợt cầu lông' &&
      ['muc_cang_min_kg', 'muc_cang_max_kg'].every((k) => p.specifications[k] != null),
  )
  if (!rackets.length)
    return (
      <div className="container page-space">
        <h1>Racket Studio</h1>
        <p>Chưa có mẫu vợt hỗ trợ căng dây.</p>
        <Link className="text-link" to="/san-pham">
          Xem sản phẩm
        </Link>
      </div>
    )
  const parts = catalog.flatMap((p) =>
    p.variants.map((v) => ({
      ...v,
      name: p.name,
      category: p.category,
      brand: p.brand,
      image: v.images?.[0] ?? p.images?.[0],
    })),
  )
  const strings = parts.filter((p) => p.category === 'Dây cước')
  const grips = parts.filter(
    (p) =>
      String(p.category) === 'Quấn cán' ||
      (p.category === 'Phụ kiện' && /grap|grip|quấn cán/i.test(p.name)),
  )
  const product =
    rackets.find((p) => p.id === id) ??
    rackets.find((p) => p.variants.some((v) => v.stock)) ??
    rackets[0]
  const v =
    product?.variants.find((v) => v.id === vid) ??
    product?.variants.find((v) => v.stock) ??
    product?.variants[0]
  const wire = strings.find((s) => s.id === sid) ?? strings.find((s) => s.stock)
  const wrap = grips.find((s) => s.id === gid)
  const specs = product.specifications
  const min = Number(specs.muc_cang_min_kg),
    max = Number(specs.muc_cang_max_kg)
  const kg = Math.max(min, Math.min(max, tension)),
    fee = Number(specs.phi_cang_day ?? rates.fee),
    gripFee = wrap ? Number(specs.phi_quan_can ?? rates.gripFee) : 0
  const photo = v?.images?.[0] || product.images?.[0]
  const design = wire && {
    stringId: wire.id,
    gripId: wrap?.id,
    stringColor: wire.color?.trim() || 'Theo SKU',
    gripColor: wrap ? wrap.color?.trim() || 'Theo SKU' : undefined,
    tension: kg,
    note,
  }
  const unavailable = saving || !v?.stock || !wire?.stock || (wrap != null && !wrap.stock)
  const option = (p: (typeof parts)[number]) => ({
    id: p.id,
    name: p.name,
    image: p.image,
    price: p.price,
    stock: p.stock,
    detail: [p.brand, p.color, p.label].filter(Boolean).join(' · '),
    sku: p.sku,
  })
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'Racket Studio' }]} />
      <div className="builder-heading">
        <p className="eyebrow">THE BADMILUX RACKET STUDIO</p>
        <h1>Tạo dấu ấn. Trên từng chi tiết.</h1>
      </div>
      <div className="builder-layout">
        <div className="builder-preview">
          <div className="builder-photo">
            {photo ? (
              <img
                key={photo}
                src={photo}
                alt={[product.name, v?.color, v?.label].filter(Boolean).join(' · ')}
              />
            ) : (
              <span>Chưa có ảnh vợt</span>
            )}
          </div>
          <div className="builder-preview-caption">
            <h2>{product?.name}</h2>
            <span>{[v?.color, v?.label, wire?.name, kg + ' kg'].filter(Boolean).join(' · ')}</span>
          </div>
        </div>
        <div className="builder-controls">
          <div className="builder-control-title">
            <SlidersHorizontal size={21} />
            <h2>Thiết kế của bạn</h2>
          </div>
          <StudioPicker
            label="Mẫu vợt"
            value={product?.id ?? ''}
            onSelect={select}
            options={rackets.map((p) => {
              const available = p.variants.filter((x) => x.stock > 0)
              const prices = (available.length ? available : p.variants).map((x) => x.price)
              return {
                id: p.id,
                name: p.name,
                detail: p.brand,
                image: p.images?.[0] ?? p.variants[0]?.images?.[0],
                price: prices.length ? Math.min(...prices) : undefined,
                from: new Set(prices).size > 1,
                stock: available.reduce((sum, x) => sum + x.stock, 0),
                sku: p.variants.map((x) => x.sku).join(' '),
              }
            })}
          />
          {!product || !v ? (
            <p>Không tìm thấy mẫu vợt.</p>
          ) : !wire ? (
            <p>Hiện chưa có dây cước còn hàng.</p>
          ) : (
            <>
              <StudioPicker
                label="Phiên bản"
                value={v.id}
                onSelect={version}
                options={product.variants.map((x) => ({
                  id: x.id,
                  name: [x.color, x.label].filter(Boolean).join(' · ') || x.sku,
                  detail: x.sku,
                  price: x.price,
                  stock: x.stock,
                  image: x.images?.[0] ?? product.images?.[0],
                }))}
              />
              <StudioPicker
                label="Dây cước"
                value={wire.id}
                onSelect={string}
                options={strings.map(option)}
              />
              <label className="field tension-field">
                <span>
                  Mức căng dây <strong>{kg} kg</strong>
                </span>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step=".5"
                  value={kg}
                  onChange={(e) => setTension(+e.target.value)}
                />
                <small>
                  {min} kg <span>{max} kg</span>
                </small>
              </label>
              <StudioPicker
                label="Quấn cán"
                value={gid}
                onSelect={grip}
                options={[{ id: 0, name: 'Không quấn cán', price: 0 }, ...grips.map(option)]}
              />
              <label className="field">
                <span>Ghi chú cho cây vợt này</span>
                <textarea
                  rows={2}
                  maxLength={255}
                  placeholder="Ví dụ, quấn cán mỏng"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <div className="builder-pricing">
                <div>
                  <span>Vợt {product.name}</span>
                  <span>{money(v.price)}</span>
                </div>
                <div>
                  <span>Dây {wire.name}</span>
                  <span>{money(wire.price)}</span>
                </div>
                {wrap && (
                  <div>
                    <span>{wrap.name}</span>
                    <span>{money(wrap.price)}</span>
                  </div>
                )}
                <div>
                  <span>Công căng dây</span>
                  <Fee amount={fee} />
                </div>
                {wrap && (
                  <div>
                    <span>Công quấn cán</span>
                    <Fee amount={gripFee} />
                  </div>
                )}
                <div className="total">
                  <span>Tổng dự kiến</span>
                  <strong>
                    {money(v.price + wire.price + (wrap?.price ?? 0) + fee + gripFee)}
                  </strong>
                </div>
              </div>
              <div className="buy-actions">
                <Button
                  variant="secondary"
                  disabled={unavailable}
                  onClick={() => void addCartItem(product.id, v, 1, undefined, design)}
                >
                  <ShoppingBag size={18} />
                  Thêm thiết kế vào giỏ
                </Button>
                {cartApiEnabled && (
                  <Button
                    disabled={unavailable}
                    onClick={() => {
                      const { userId, requestAuth } = useShop.getState()
                      if (!userId) return requestAuth()
                      navigate('/thanh-toan?studio=1', {
                        state: {
                          studioBuy: {
                            owner: userId,
                            name: product.name,
                            photo,
                            label: v.label,
                            summary: [
                              wire.name,
                              wire.label,
                              design?.stringColor,
                              kg + ' kg',
                              wrap?.name,
                              wrap?.label,
                              design?.gripColor,
                              note,
                            ]
                              .filter(Boolean)
                              .join(' · '),
                            direct: {
                              variantId: v.id,
                              design,
                              price: v.price + wire.price + (wrap?.price ?? 0) + fee + gripFee,
                            },
                          },
                        },
                      })
                    }}
                  >
                    Mua ngay
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
