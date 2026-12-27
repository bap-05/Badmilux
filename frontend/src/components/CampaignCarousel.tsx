import { OfferPrice } from './OfferPrice'
import { LookImage } from './LookImage'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { LookProduct } from './bannerConfig'
import type { Product } from '../types/shop'
import { ProductArt } from './ProductArt'
import { money } from '../utils/format'
import { Modal } from './ui'

export type CampaignLook = {
  id: number
  name: string
  subtitle: string
  image: string
  items: (LookProduct & {
    href?: string
    artwork?: Pick<Product, 'name' | 'category' | 'color' | 'accent'>
    demoProduct?: Product
  })[]
}

export function CampaignCarousel({ slides, seconds }: { slides: CampaignLook[]; seconds: number }) {
  const [active, setActive] = useState(0)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const pointerStart = useRef<number | null>(null)
  const moved = useRef(false)
  const count = slides.length
  useEffect(() => {
    if (
      !seconds ||
      count < 2 ||
      detailsOpen ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    const timer = setInterval(() => setActive((i) => (i + 1) % count), seconds * 1000)
    return () => clearInterval(timer)
  }, [seconds, count, detailsOpen])
  if (count === 0) return null

  const current = active % count
  const athlete = slides[current]
  const lookProducts = athlete.items
  const rotate = (direction: number) => setActive((index) => (index + direction + count) % count)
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
        data-count={count}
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
        {slides.map((item, index) => {
          const offset = (index - current + count) % count
          const direction = offset > count / 2 ? offset - count : offset
          const position =
            count === 2
              ? ['front', 'right'][offset]
              : count === 4
                ? ['front', 'right', 'far-right', 'left'][offset]
                : ['far-left', 'left', 'front', 'right', 'far-right'][direction + 2]
          if (!position) return null
          return (
            <button
              key={item.id}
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
              aria-pressed={current === index}
            >
              <LookImage src={item.image} alt="" draggable={false} />
            </button>
          )
        })}
        {count > 1 && (
          <div className="carousel-controls">
            <button type="button" onClick={() => rotate(-1)} aria-label="Xoay về nhân vật trước">
              <ChevronLeft size={19} />
            </button>
            <span aria-live="polite">
              {String(current + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => rotate(1)}
              aria-label="Xoay đến nhân vật tiếp theo"
            >
              <ChevronRight size={19} />
            </button>
          </div>
        )}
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
                {String(current + 1).padStart(2, '0')}. {athlete.name}
              </h2>
              <p>{athlete.subtitle}</p>
            </div>
            <div className="look-model">
              <LookImage src={athlete.image} alt={athlete.name} />
            </div>
          </div>
          <aside className="look-receipt">
            <div className="look-receipt-heading">
              <span className="look-wordmark">
                badmilux<span>.</span>
              </span>
              <p>THE COURT CLUB · LOOK {String(current + 1).padStart(2, '0')}</p>
              <h3>{athlete.name}</h3>
              <small>{lookProducts.length} sản phẩm trong bộ</small>
            </div>
            <div className="look-products" style={{ maxHeight: '55dvh', overflowY: 'auto' }}>
              {lookProducts.map((item) => (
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
                      <ProductArt product={item.artwork} />
                    )}
                  </div>
                  <div className="look-product-info">
                    {item.href ? (
                      <Link to={item.href} onClick={() => setDetailsOpen(false)}>
                        {item.name}
                      </Link>
                    ) : (
                      <strong>{item.name}</strong>
                    )}
                    <span>
                      {item.brand} ·{' '}
                      {item.demoProduct ? (
                        <OfferPrice product={item.demoProduct} />
                      ) : (
                        money(item.price)
                      )}
                    </span>
                  </div>
                </div>
              ))}
              {!lookProducts.length && <p>Chưa có sản phẩm được gắn.</p>}
            </div>
          </aside>
        </div>
      </Modal>
    </>
  )
}
