import { ServiceFees } from './ServiceFees'
import { ShoppingBag } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { needsVariant, useShop } from '../stores/shop'
import { addCartItem, useCartSaving } from '../stores/cart'
import { cartApiEnabled } from '../services/cart'
import type { CartLine } from '../types/shop'
import { openCartProduct } from '../utils/cartSelection'
import { productPath } from '../utils/catalogCards'
import { money } from '../utils/format'
import { OfferPrice } from './OfferPrice'
import { ProductArt } from './ProductArt'
import { Button, Modal } from './ui'

export function CartVariant({ line }: { line: CartLine }) {
  if (!needsVariant(line))
    return (
      <>
        {line.variant}
        {line.designSummary && (
          <small style={{ display: 'block', overflowWrap: 'anywhere' }}>{line.designSummary}</small>
        )}
        {line.designSummary && <ServiceFees fee={line.fee} gripFee={line.gripFee} />}
      </>
    )
  return (
    <>
      {line.variant === 'Tiêu chuẩn' ? 'Chưa chọn phiên bản' : line.variant}{' '}
      <button
        type="button"
        className="text-link"
        onClick={() => openCartProduct(line.productId, 'add', undefined, { replaceKey: line.key })}
      >
        Chọn lại phiên bản
      </button>
    </>
  )
}

export function QuickView() {
  const { quickView, setQuickView } = useShop()
  return (
    <Modal
      open={!!quickView}
      onClose={() => setQuickView(null)}
      title={quickView?.picking ? 'Chọn phiên bản' : 'Cận cảnh người đồng đội mới'}
    >
      {quickView && <ProductOptions />}
    </Modal>
  )
}

function ProductOptions() {
  const navigate = useNavigate()
  const { quickView, setQuickView, cart } = useShop()
  const saving = useCartSaving()
  if (!quickView) return null
  const { product, picking, selectedId, replaceKey } = quickView
  const options = product.variants
  const selected = options.find((item) => item.id === selectedId)
  const only = options.length === 1 ? options[0] : undefined
  const shown = selected ?? only
  const image = shown?.images?.[0] ?? product.images?.[0]
  const previous = cart.find((item) => item.key === replaceKey)
  const price = shown?.price ?? Math.min(...options.map((item) => item.price))
  const outOfStock = !options.some((item) => item.stock > 0)
  return (
    <div className="quick-view">
      <div className="quick-art">
        {image ? (
          <img className="product-art" src={image} alt={product.name} />
        ) : (
          <ProductArt product={product} />
        )}
      </div>
      <div>
        <p className="eyebrow">{product.brand}</p>
        <h2>{product.name}</h2>
        {!picking && <p>{product.description}</p>}
        {!shown && options.some((item) => item.price !== price) && 'Từ '}
        {shown && !cartApiEnabled ? (
          <OfferPrice product={{ ...product, price }} variant={shown.label} />
        ) : (
          <strong>{money(price)}</strong>
        )}
        {picking ? (
          <div className="variant-picker">
            <span>
              {previous
                ? `Chọn phiên bản cho ${previous.quantity} sản phẩm trong giỏ`
                : 'Phiên bản'}
            </span>
            <div>
              {options.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={saving || item.stock < 1}
                  aria-pressed={selectedId === item.id}
                  className={selectedId === item.id ? 'selected' : ''}
                  onClick={() => setQuickView({ ...quickView, selectedId: item.id })}
                >
                  {item.label}
                  {item.stock < 1 && ' · Hết hàng'}
                </button>
              ))}
            </div>
            {selected && <small role="status">Còn {selected.stock} sản phẩm</small>}
          </div>
        ) : (
          <p className="muted">
            {[shown?.label ?? product.specifications.weight, product.specifications.balance]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
        <div className="buy-actions">
          <Button
            variant={cartApiEnabled && !previous ? 'secondary' : 'primary'}
            disabled={saving || outOfStock || (picking && !selected)}
            onClick={() => {
              if (!picking) return openCartProduct(product.id, 'add', product, { variantId: selectedId })
              if (selected) void addCartItem(product.id, selected, 1, replaceKey)
            }}
          >
            <ShoppingBag size={18} />
            {outOfStock ? 'Hết hàng' : previous ? 'Cập nhật giỏ hàng' : 'Thêm vào giỏ'}
          </Button>
          {cartApiEnabled && !previous && (
            <Button
              disabled={saving || outOfStock || (picking && !shown) || shown?.stock === 0}
              onClick={() => {
                if (!useShop.getState().userId) {
                  setQuickView(null)
                  return useShop.getState().requestAuth()
                }
                if (!shown) return setQuickView({ ...quickView, picking: true })
                setQuickView(null)
                navigate('/thanh-toan?variantId=' + shown.id + '&quantity=1')
              }}
            >
              Mua ngay
            </Button>
          )}
        </div>
        {!previous && (
          <Link
            className="text-link"
            to={productPath(product.id, selected?.id)}
            onClick={() => setQuickView(null)}
          >
            Xem chi tiết
          </Link>
        )}
      </div>
    </div>
  )
}
