import { favoriteKey, productPath } from '../utils/catalogCards'
import { openCartProduct } from '../utils/cartSelection'
import type { ProductDetail } from '../services/catalog'
import { cartApiEnabled } from '../services/cart'
import { useCartSaving } from '../stores/cart'
import { usePromotion } from '../utils/promotions'
import { Heart, Plus, Eye, GitCompareArrows } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Product } from '../types/shop'
import { OfferPrice } from './OfferPrice'
import { ProductArt } from './ProductArt'
import { useShop } from '../stores/shop'
import { money } from '../utils/format'

export type CardProduct = Pick<
  Product,
  | 'id'
  | 'name'
  | 'brand'
  | 'category'
  | 'price'
  | 'originalPrice'
  | 'color'
  | 'accent'
  | 'tag'
  | 'style'
  | 'weight'
> & {
  image?: string
  detail?: ProductDetail
  browseOnly?: boolean
  canQuickAdd?: boolean
  canCompare?: boolean
  priceFromApi?: boolean
  variantId?: number
  defaultVariantId?: number
  fromPrice?: boolean
  showVariant?: boolean
  variantLabel?: string
}

export function ProductCard({ product }: { product: CardProduct }) {
  const campaign = usePromotion()
  const saving = useCartSaving()
  const { favorites, toggleFavorite, toggleCompare, compare } = useShop()
  const savedVariant = product.variantId == null && import.meta.env.VITE_API_BASE_URL
    ? favorites.find((item) => item.startsWith(product.id + '#'))
    : undefined
  const key = savedVariant ?? favoriteKey(
    product.id,
    product.variantId ?? 0,
    product.defaultVariantId ?? 0,
    favorites,
  )
  const variantId = product.showVariant ? product.variantId : undefined
  const href = productPath(product.id, variantId)
  return (
    <article className="product-card">
      <div className="product-image">
        <Link to={href} tabIndex={-1}>
          {product.image ? (
            <img className="product-art" src={product.image} alt="" loading="lazy" />
          ) : (
            <ProductArt product={product} />
          )}
        </Link>
        {product.tag && <span className="product-tag">{product.tag}</span>}

        <button
          className={`icon-btn favorite-button ${favorites.includes(key) ? 'is-favorite' : ''}`}
          aria-label={`Yêu thích ${product.name}`}
          aria-pressed={favorites.includes(key)}
          onClick={() => toggleFavorite(key)}
        >
          <Heart size={19} fill={favorites.includes(key) ? 'currentColor' : 'none'} />
        </button>
        {!product.browseOnly && (
          <div className="product-quick-actions">
            <button
              onClick={() => openCartProduct(product.id, 'view', product.detail, { variantId })}
              aria-label={`Xem nhanh ${product.name}`}
            >
              <Eye size={17} /> Xem nhanh
            </button>
            {product.canCompare !== false && (
              <button
                aria-label={`So sánh ${product.name}`}
                aria-pressed={compare.includes(product.id)}
                onClick={() => toggleCompare(product.id)}
              >
                <GitCompareArrows size={17} />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="product-meta">
        <span>{product.brand}</span>
        {product.priceFromApi && (cartApiEnabled || !campaign) && product.originalPrice > product.price && (
          <span className="discount">
            −{Math.round((1 - product.price / product.originalPrice) * 100)}%
          </span>
        )}
      </div>
      <h3>
        <Link to={href}>{product.name}</Link>
      </h3>
      {product.showVariant && <p className="product-caption">{product.variantLabel}</p>}
      {(product.style || product.weight) && (
        <p className="product-caption">
          {[product.style, product.weight].filter(Boolean).join(' · ')}
        </p>
      )}
      <div className="product-price">
        <div>
          {product.priceFromApi && (cartApiEnabled || !campaign) ? (
            <>
              <strong>
                {product.fromPrice && !product.showVariant ? 'Từ ' : ''}
                {money(product.price)}
              </strong>
              {product.originalPrice > product.price && <del>{money(product.originalPrice)}</del>}
            </>
          ) : (
            <OfferPrice product={product} variant={product.variantLabel} />
          )}
        </div>
        {!product.browseOnly && product.canQuickAdd !== false && (
          <button
            className="add-button"
            disabled={saving}
            aria-label={`Thêm ${product.name} vào giỏ`}
            onClick={() => openCartProduct(product.id, 'add', product.detail, { variantId })}
          >
            <Plus size={21} />
          </button>
        )}
      </div>
    </article>
  )
}
