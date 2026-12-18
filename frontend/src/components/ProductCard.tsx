import { Heart, Plus, Eye, GitCompareArrows } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Product } from '../types/shop'
import { ProductArt } from './ProductArt'
import { useShop } from '../stores/shop'
import { money } from '../utils/format'

export function ProductCard({ product }: { product: Product }) {
  const { favorites, toggleFavorite, setQuickView, addToCart, toggleCompare, compare } = useShop()
  return (
    <article className="product-card">
      <div className="product-image">
        <Link to={`/san-pham/${product.id}`} tabIndex={-1}>
          <ProductArt product={product} />
        </Link>
        {product.tag && <span className="product-tag">{product.tag}</span>}
        <button
          className={`icon-btn favorite-button ${favorites.includes(product.id) ? 'is-favorite' : ''}`}
          aria-label={`Yêu thích ${product.name}`}
          aria-pressed={favorites.includes(product.id)}
          onClick={() => toggleFavorite(product.id)}
        >
          <Heart size={19} fill={favorites.includes(product.id) ? 'currentColor' : 'none'} />
        </button>
        <div className="product-quick-actions">
          <button onClick={() => setQuickView(product.id)} aria-label={`Xem nhanh ${product.name}`}>
            <Eye size={17} /> Xem nhanh
          </button>
          <button
            aria-label={`So sánh ${product.name}`}
            aria-pressed={compare.includes(product.id)}
            onClick={() => toggleCompare(product.id)}
          >
            <GitCompareArrows size={17} />
          </button>
        </div>
      </div>
      <div className="product-meta">
        <span>{product.brand}</span>
        <span className="discount">
          −{Math.round((1 - product.price / product.originalPrice) * 100)}%
        </span>
      </div>
      <h3>
        <Link to={`/san-pham/${product.id}`}>{product.name}</Link>
      </h3>
      <p className="product-caption">
        {product.style} <span>·</span> {product.weight}
      </p>
      <div className="product-price">
        <div>
          <strong>{money(product.price)}</strong>
          <del>{money(product.originalPrice)}</del>
        </div>
        <button
          className="add-button"
          aria-label={`Thêm ${product.name} vào giỏ`}
          onClick={() => addToCart(product.id)}
        >
          <Plus size={21} />
        </button>
      </div>
    </article>
  )
}
