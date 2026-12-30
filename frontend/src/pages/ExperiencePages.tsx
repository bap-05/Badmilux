import { Fee, useRates } from '../components/ServiceFees'
import { visibleProducts } from './brandSettings'
import { StudioPicker } from './StudioPicker'
import { useEffect } from 'react'
import { fetchCatalog, type CatalogProduct } from '../services/catalog'
import { addCartItem, useCartSaving } from '../stores/cart'
import { cartApiEnabled } from '../services/cart'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useShop } from '../stores/shop'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, RotateCcw, ShoppingBag, SlidersHorizontal } from 'lucide-react'
import { advisorSteps, products } from '../mocks/catalog'
import { Breadcrumb, Button } from '../components/ui'
import { ProductArt } from '../components/ProductArt'
import { ProductCard } from '../components/ProductCard'
import { money } from '../utils/format'

export function AdvisorPage() {
  const [step, setStep] = useState(0),
    [answers, setAnswers] = useState<string[]>([]),
    [done, setDone] = useState(false)
  const choose = (value: string) =>
    setAnswers((items) => {
      const copy = [...items]
      copy[step] = value
      return copy
    })
  const budgetIndex = advisorSteps[4].options.indexOf(answers[4]),
    maxPrice = [1500000, 3000000, 4500000, Infinity][budgetIndex] ?? Infinity
  const recommendations = visibleProducts(products)
    .filter((product) => product.category === 'Vợt cầu lông' && product.price <= maxPrice)
    .map((product) => ({
      product,
      score:
        (product.style === answers[1] ? 6 : 0) +
        (answers[0] === 'Mới bắt đầu' && product.flex === 'Dẻo' ? 7 : 0) +
        (answers[2] === 'Cần trợ lực' && product.flex !== 'Cứng' ? 5 : 0) +
        (answers[3] === 'Đánh đôi' ? product.speed / 20 : product.power / 20),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'Tư vấn chọn vợt' }]} />
      <div className="advisor-page">
        <div className="advisor-intro">
          <p className="eyebrow">YOUR PERFECT MATCH</p>
          <h1>
            Một cây vợt.
            <br />
            Đúng <span>chất bạn.</span>
          </h1>
          <p>Hiểu cách bạn chơi để tìm người đồng đội phù hợp.</p>
          <ProductArt product={products[2]} stringColor="#aebf8a" />
          <small>Khám phá lựa chọn theo trình độ, sức tay và phong cách của bạn.</small>
        </div>
        <div className="advisor-steps">
          {done ? (
            <div>
              <p className="eyebrow">YOUR MATCH IS HERE</p>
              <h2>Lựa chọn dành cho cuộc chơi của bạn.</h2>
              <p>
                Ưu tiên ngân sách {answers[4]?.toLowerCase()}, kết hợp lối chơi{' '}
                {answers[1]?.toLowerCase()}, trình độ, lực cổ tay và hình thức thi đấu của bạn.
              </p>
              <div className="answer-chips">
                {answers.map((answer) => (
                  <span key={answer}>{answer}</span>
                ))}
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  setDone(false)
                  setStep(0)
                }}
              >
                <RotateCcw size={17} /> Điều chỉnh lựa chọn
              </Button>
            </div>
          ) : (
            <>
              <div className="step-top">
                <span>BƯỚC {step + 1} / 5</span>
                <span>{advisorSteps[step].label}</span>
              </div>
              <div className="progress-track">
                <div style={{ width: `${(step + 1) * 20}%` }} />
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={step}
                  initial={{ opacity: 0, x: 15 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -15 }}
                  transition={{ duration: 0.2 }}
                >
                  <h2>{advisorSteps[step].title}</h2>
                  <div className="advisor-options">
                    {advisorSteps[step].options.map((option, index) => (
                      <button
                        key={option}
                        className={answers[step] === option ? 'selected' : ''}
                        aria-pressed={answers[step] === option}
                        onClick={() => choose(option)}
                      >
                        <span className="option-letter">{String.fromCharCode(65 + index)}</span>
                        <span>{option}</span>
                        {answers[step] === option && <Check size={20} />}
                      </button>
                    ))}
                  </div>
                </motion.div>
              </AnimatePresence>
              <div className="step-actions">
                <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>
                  Quay lại
                </Button>
                <Button
                  disabled={!answers[step]}
                  onClick={() => (step === 4 ? setDone(true) : setStep(step + 1))}
                >
                  {step === 4 ? 'Xem đề xuất' : 'Tiếp tục'}
                </Button>
              </div>
              <p className="demo-note">
                Không có câu trả lời đúng hay sai. Chỉ có lựa chọn phù hợp với bạn.
              </p>
            </>
          )}
        </div>
      </div>
      {done && (
        <section className="section">
          <div className="section-heading">
            <h2>Người đồng đội tiềm năng.</h2>
            <Link className="text-link" to="/san-pham">
              Khám phá thêm
            </Link>
          </div>
          <div className="product-grid three-columns">
            {recommendations.map(({ product }) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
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
