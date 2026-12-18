import { useRef, useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, Plus, ShoppingBag } from 'lucide-react'
import { Link } from 'react-router-dom'
import greenAthlete from '../assets/athlete-green-cutout.png'
import creamAthlete from '../assets/athlete-cream.png'
import sageAthlete from '../assets/athlete-sage.png'
import oliveAthlete from '../assets/athlete-olive.png'
import ivoryAthlete from '../assets/athlete-ivory.png'
import { products } from '../mocks/catalog'
import { useShop } from '../stores/shop'
import { money } from '../utils/format'
import { Modal } from './ui'

const athletes = [
  { image: greenAthlete, name: 'Lối chơi mạnh mẽ', subtitle: 'POWER IN EVERY SHOT', products: ['astrox-100', 'court-shirt', 'power-cushion'] },
  { image: creamAthlete, name: 'Lối chơi linh hoạt', subtitle: 'MOVE YOUR OWN WAY', products: ['nanoflare-800', 'court-shirt', 'wave-claw'] },
  { image: sageAthlete, name: 'Lối chơi toàn diện', subtitle: 'READY FOR EVERY RALLY', products: ['aeronaut-9000', 'court-shirt', 'power-cushion'] },
  { image: oliveAthlete, name: 'Lối chơi tốc độ', subtitle: 'FIND YOUR MOMENT', products: ['nanoflare-800', 'court-shirt', 'power-cushion'] },
  { image: ivoryAthlete, name: 'Khởi đầu tự tin', subtitle: 'YOUR GAME STARTS HERE', products: ['arcsaber-7', 'court-shirt', 'wave-claw'] },
]

export function CampaignCarousel() {
  const [active, setActive] = useState(0)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [highlight, setHighlight] = useState<number | null>(null)
  const pointerStart = useRef<number | null>(null)
  const moved = useRef(false)
  const addToCart = useShop((state) => state.addToCart)
  const athlete = athletes[active]
  const lookProducts = athlete.products.flatMap((id) => products.filter((product) => product.id === id))
  const rotate = (direction: number) => setActive((index) => (index + direction + athletes.length) % athletes.length)
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    pointerStart.current = event.clientX
    moved.current = false
  }
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerStart.current === null) return
    const delta = event.clientX - pointerStart.current
    if (Math.abs(delta) > 45) { moved.current = true; rotate(delta < 0 ? 1 : -1) }
    pointerStart.current = null
  }
  const openDetails = () => { setHighlight(null); setDetailsOpen(true) }
  return <>
    <div className="campaign-carousel" role="region" aria-roledescription="vòng xoay" aria-label="Các phong cách cầu lông" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { pointerStart.current = null }}>
      <div className="carousel-orbit" aria-hidden="true" />
      {athletes.map((item, index) => {
        const offset = (index - active + athletes.length) % athletes.length
        const position = ['front', 'right', 'far-right', 'far-left', 'left'][offset]
        return <button key={item.name} type="button" className={`carousel-athlete ${position}`} onClick={() => { if (!moved.current) { if (index === active) openDetails(); else setActive(index) } moved.current = false }} aria-label={active === index ? `Xem chi tiết ${item.name}` : `Đưa ${item.name} vào giữa`} aria-pressed={active === index}><img src={item.image} alt="" draggable={false} /></button>
      })}
      <div className="carousel-controls">
        <button type="button" onClick={() => rotate(-1)} aria-label="Xoay về nhân vật trước"><ChevronLeft size={19} /></button>
        <span aria-live="polite">{String(active + 1).padStart(2, '0')} / {String(athletes.length).padStart(2, '0')}</span>
        <button type="button" onClick={() => rotate(1)} aria-label="Xoay đến nhân vật tiếp theo"><ChevronRight size={19} /></button>
      </div>
      <span className="carousel-hint">KÉO ĐỂ XOAY · CHẠM NHÂN VẬT ĐỂ XEM</span>
    </div>
    <Modal open={detailsOpen} onClose={() => setDetailsOpen(false)} title={athlete.name} className="look-modal">
      <div className="look-layout">
        <div className="look-visual">
          <div className="look-title"><span>BADMILUX / THE COURT CLUB</span><h2>{String(active + 1).padStart(2, '0')}. {athlete.name}</h2><p>{athlete.subtitle}</p></div>
          <div className="look-model"><img src={athlete.image} alt={`Minh họa ${athlete.name}`} />{lookProducts.map((product, index) => <button key={product.id} type="button" className={`look-hotspot hotspot-${index} ${highlight === index ? 'active' : ''}`} aria-label={`Xem ${product.name}`} aria-pressed={highlight === index} onClick={() => setHighlight(index)}>{String(index + 1).padStart(2, '0')}</button>)}</div>
          <span className="look-visual-note">CHỌN TỪNG ĐIỂM ĐỂ KHÁM PHÁ</span>
        </div>
        <aside className="look-receipt">
          <div className="look-receipt-heading"><span className="look-wordmark">badmilux<span>.</span></span><p>THE COURT CLUB · LOOK {String(active + 1).padStart(2, '0')}</p><h3>{athlete.name}</h3><small>Gợi ý phối đồ và dụng cụ · Dữ liệu</small></div>
          <div className="look-products">{lookProducts.map((product, index) => <div key={product.id} className={`look-product ${highlight === index ? 'highlight' : ''}`}>
            <button className="look-product-index" type="button" onClick={() => setHighlight(index)} aria-label={`Đánh dấu ${product.name}`}>{String(index + 1).padStart(2, '0')}</button>
            <div className="look-product-info"><Link to={`/san-pham/${product.id}`} onClick={() => setDetailsOpen(false)}>{product.name}</Link><span>{product.brand} · {product.category}</span></div>
            <div className="look-product-action"><strong>{money(product.price)}</strong><button type="button" onClick={() => addToCart(product.id)} aria-label={`Thêm ${product.name} vào giỏ`}><Plus size={14} /> Thêm</button></div>
          </div>)}</div>
          <div className="look-total"><span>TỔNG DỰ KIẾN</span><strong>{money(lookProducts.reduce((sum, product) => sum + product.price, 0))}</strong></div>
          <button className="look-add-all" type="button" onClick={() => lookProducts.forEach((product) => addToCart(product.id))}><ShoppingBag size={18} /> Thêm cả bộ vào giỏ</button>
          <p className="look-disclaimer">Hình ảnh minh họa phong cách; sản phẩm, giá và thông số là dữ liệu. Chọn sản phẩm để xem chi tiết và biến thể.</p>
        </aside>
      </div>
    </Modal>
  </>
}
