import {OfferPrice} from './OfferPrice'
import { LookImage } from './LookImage'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { athletes as defaults, initialBanner, type Banner } from './bannerConfig'
import { products } from '../mocks/catalog'
import { ProductArt } from './ProductArt'
import { money } from '../utils/format'
import { Modal } from './ui'

export function CampaignCarousel({ banner = initialBanner }: { banner?: Banner }) {
  const athletes = banner.slides.map((s) => ({
    ...defaults[s.index],
    items: s.items,
    image: s.custom || defaults[s.index].image,
  }))
  const [active, setActive] = useState(0)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const pointerStart = useRef<number | null>(null)
  const moved = useRef(false)
  useEffect(() => {
    if (
      !banner.seconds ||
      detailsOpen ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    const timer = setInterval(
      () => setActive((i) => (i + 1) % defaults.length),
      banner.seconds * 1000,
    )
    return () => clearInterval(timer)
  }, [banner.seconds, detailsOpen])
  const athlete = athletes[active]
  const lookProducts =
    athlete.items ??
    athlete.products.flatMap((id) =>
      products.filter((p) => p.id === id).map((p) => ({ ...p, image: '' })),
    )
  const rotate = (direction: number) =>
    setActive((index) => (index + direction + athletes.length) % athletes.length)
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    pointerStart.current = event.clientX
    moved.current = false
  }
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerStart.current === null) return
    const delta = event.clientX - pointerStart.current
    if (Math.abs(delta) > 45) {
      moved.current = true
      rotate(delta < 0 ? 1 : -1)
    }
    pointerStart.current = null
  }
  const openDetails = () => {
    setDetailsOpen(true)
  }
  return (
    <>
      <div
        className="campaign-carousel"
        role="region"
        aria-roledescription="vòng xoay"
        aria-label="Các phong cách cầu lông"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          pointerStart.current = null
        }}
      >
        <div className="carousel-orbit" aria-hidden="true" />
        {athletes.map((item, index) => {
          const offset = (index - active + athletes.length) % athletes.length
          const position = ['front', 'right', 'far-right', 'far-left', 'left'][offset]
          return (
            <button
              key={item.name}
              type="button"
              className={`carousel-athlete ${position}`}
              onClick={() => {
                if (!moved.current) {
                  setActive(index)
                  openDetails()
                }
                moved.current = false
              }}
              aria-label={`Xem chi tiết ${item.name}`}
              aria-pressed={active === index}
            >
              <img src={item.image} alt="" draggable={false} />
            </button>
          )
        })}
        <div className="carousel-controls">
          <button type="button" onClick={() => rotate(-1)} aria-label="Xoay về nhân vật trước">
            <ChevronLeft size={19} />
          </button>
          <span aria-live="polite">
            {String(active + 1).padStart(2, '0')} / {String(athletes.length).padStart(2, '0')}
          </span>
          <button type="button" onClick={() => rotate(1)} aria-label="Xoay đến nhân vật tiếp theo">
            <ChevronRight size={19} />
          </button>
        </div>
        <span className="carousel-hint">KÉO ĐỂ XOAY · CHẠM NHÂN VẬT ĐỂ XEM</span>
      </div>
      <Modal
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title={athlete.name}
        className="look-modal"
      >
        <div className="look-layout">
          <div className="look-visual">
            <div className="look-title">
              <span>BADMILUX / THE COURT CLUB</span>
              <h2>
                {String(active + 1).padStart(2, '0')}. {athlete.name}
              </h2>
              <p>{athlete.subtitle}</p>
            </div>
            <div className="look-model">
              <img src={athlete.image} alt={athlete.name} />
            </div>
          </div>
          <aside className="look-receipt">
            <div className="look-receipt-heading">
              <span className="look-wordmark">
                badmilux<span>.</span>
              </span>
              <p>THE COURT CLUB · LOOK {String(active + 1).padStart(2, '0')}</p>
              <h3>{athlete.name}</h3>
              <small>{lookProducts.length} sản phẩm trong bộ</small>
            </div>
            <div className="look-products" style={{ maxHeight: '55dvh', overflowY: 'auto' }}>
              {lookProducts.map((item) => {
                const existing = products.find((p) => p.id === item.id)
                return (
                  <div key={item.id} className="look-product">
                    <div
                      style={{
                        width: 56,
                        height: 60,
                        background: 'white',
                        borderRadius: 10,
                        overflow: 'hidden',
                      }}
                    >
                      {item.image ? (
                        <LookImage
                          src={item.image}
                          alt={item.name}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <ProductArt product={existing} />
                      )}
                    </div>
                    <div className="look-product-info">
                      {existing ? (
                        <Link to={'/san-pham/' + item.id} onClick={() => setDetailsOpen(false)}>
                          {item.name}
                        </Link>
                      ) : (
                        <strong>{item.name}</strong>
                      )}
                      <span>
                        {item.brand} · {existing?<OfferPrice product={existing}/>:money(item.price)}
                      </span>
                    </div>
                  </div>
                )
              })}
              {!lookProducts.length && <p>Chưa có sản phẩm được gắn.</p>}
            </div>
          </aside>
        </div>
      </Modal>
    </>
  )
}
