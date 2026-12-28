import { visibleProducts } from './brandSettings'
import { OfferPrice } from '../components/OfferPrice'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, RotateCcw, ShoppingBag, SlidersHorizontal } from 'lucide-react'
import { advisorSteps, products } from '../mocks/catalog'
import { Breadcrumb, Button, Select } from '../components/ui'
import { ProductArt } from '../components/ProductArt'
import { ProductCard } from '../components/ProductCard'
import { useShop } from '../stores/shop'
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
const colorOptions = [
  { name: 'Trắng ngà', value: '#e5e8d9' },
  { name: 'Lime', value: '#c8f45d' },
  { name: 'Cam đất', value: '#df8866' },
  { name: 'Xanh dương', value: '#8fbad7' },
  { name: 'Đen', value: '#24312b' },
]
export function BuilderPage() {
  const rackets = visibleProducts(products).filter((product) => product.category === 'Vợt cầu lông')
  const [id, setId] = useState(rackets[0]?.id),
    [string, setString] = useState('Exbolt 65'),
    [stringColor, setStringColor] = useState(colorOptions[0]),
    [grip, setGrip] = useState(colorOptions[4]),
    [tension, setTension] = useState(10.5)
  const product = rackets.find((item) => item.id === id)!,
    stringPrice = string === 'Exbolt 65' ? 220000 : 180000,
    extraPrice = stringPrice + 50000 + 80000
  const addToCart = useShop((state) => state.addToCart)
  if (!product) return <p>Chưa có vợt phù hợp.</p>
  return (
    <div className="container page-space">
      <Breadcrumb items={[{ label: 'Racket Studio' }]} />
      <div className="builder-heading">
        <p className="eyebrow">THE BADMILUX RACKET STUDIO</p>
        <h1>Tạo dấu ấn. Trên từng chi tiết.</h1>
        <p>cây vợt của riêng bạn. Từ cảm giác cầm đến màu sắc dây.</p>
      </div>
      <div className="builder-layout">
        <div className="builder-preview">
          <div className="studio-grid-lines" />
          <span className="preview-label">LIVE PREVIEW / MINH HỌA SVG</span>
          <ProductArt product={product} stringColor={stringColor.value} gripColor={grip.value} />
          <div className="builder-preview-caption">
            <h2>{product.name}</h2>
            <span>
              {string} · {tension} kg
            </span>
            <div>
              <span style={{ background: stringColor.value }} />
              <span style={{ background: grip.value }} />
            </div>
          </div>
        </div>
        <div className="builder-controls">
          <div className="builder-control-title">
            <SlidersHorizontal size={21} />
            <h2>Thiết kế của bạn</h2>
          </div>
          <Select label="Mẫu vợt" value={id} onChange={(event) => setId(event.target.value)}>
            {rackets.map((item) => (
              <option key={item.id} value={item.id}>
                {item.brand} {item.name}
              </option>
            ))}
          </Select>
          <Select
            label="Dây cước"
            value={string}
            onChange={(event) => setString(event.target.value)}
          >
            <option>Exbolt 65</option>
            <option>BG 65</option>
          </Select>
          <fieldset className="swatch-field">
            <legend>
              Màu dây: <strong>{stringColor.name}</strong>
            </legend>
            <div>
              {colorOptions.map((color) => (
                <button
                  key={color.name}
                  style={{ background: color.value }}
                  className={stringColor.name === color.name ? 'active' : ''}
                  aria-label={`Dây ${color.name}`}
                  aria-pressed={stringColor.name === color.name}
                  onClick={() => setStringColor(color)}
                />
              ))}
            </div>
          </fieldset>
          <label className="field tension-field">
            <span>
              Mức căng dây <strong>{tension} kg</strong>
            </span>
            <input
              type="range"
              min="9"
              max="13"
              step=".5"
              value={tension}
              onChange={(event) => setTension(Number(event.target.value))}
            />
            <small>
              9 kg · Trợ lực <span>13 kg · Kiểm soát</span>
            </small>
          </label>
          <fieldset className="swatch-field">
            <legend>
              Màu quấn cán: <strong>{grip.name}</strong>
            </legend>
            <div>
              {colorOptions.map((color) => (
                <button
                  key={color.name}
                  style={{ background: color.value }}
                  className={grip.name === color.name ? 'active' : ''}
                  aria-label={`Cán ${color.name}`}
                  aria-pressed={grip.name === color.name}
                  onClick={() => setGrip(color)}
                />
              ))}
            </div>
          </fieldset>
          <div className="builder-pricing">
            <div>
              <span>Vợt {product.name}</span>
              <OfferPrice product={product} />
            </div>
            <div>
              <span>Dây {string}</span>
              <span>{money(stringPrice)}</span>
            </div>
            <div>
              <span>Quấn cán & công căng dây</span>
              <span>{money(130000)}</span>
            </div>
            <div className="total">
              <span>Tổng dự kiến</span>
              <OfferPrice product={product} extra={extraPrice} />
            </div>
          </div>
          <Button
            className="full-width"
            onClick={() =>
              addToCart(
                product.id,
                `${string} · dây ${stringColor.name} · ${tension} kg · cán ${grip.name}`,
                extraPrice,
              )
            }
          >
            <ShoppingBag size={18} /> Thêm thiết kế vào giỏ
          </Button>
          <p className="demo-note">
            Mức căng dây cần được xác nhận theo khuyến cáo của từng mẫu vợt.
          </p>
        </div>
      </div>
    </div>
  )
}
