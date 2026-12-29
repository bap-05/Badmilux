import { Minus, Plus } from 'lucide-react'
import { refreshCart, useCart } from '../stores/cart'
import type { CartLine, Product } from '../types/shop'
import { ProductArt } from './ProductArt'
import { Button } from './ui'

export function CartStatus() {
  const { status, error } = useCart()
  if (status === 'error')
    return (
      <div role="alert" className="cart-warning">
        <p>{error}</p>
        <Button variant="secondary" onClick={() => void refreshCart()}>
          Tải lại giỏ hàng
        </Button>
      </div>
    )
  return <p role="status">Đang tải giỏ hàng…</p>
}

export function CartImage({ line, product }: { line: CartLine; product?: Product }) {
  return line.image ? (
    <img className="product-art" src={line.image} alt="" style={{ objectFit: 'contain' }} />
  ) : (
    <ProductArt product={product} />
  )
}

export function CartQuantity({ line, name }: { line: CartLine; name: string }) {
  const { status, updateQuantity } = useCart()
  const busy = status !== 'ready'
  if (line.issueCode === 'INSUFFICIENT_STOCK' && line.stock) {
    const available = line.stock
    return (
      <button
        className="text-link"
        disabled={busy}
        onClick={() => updateQuantity(line.key, available)}
      >
        Giảm còn {available}
      </button>
    )
  }
  return (
    <div className="quantity">
      <button
        aria-label={`Giảm ${name}`}
        disabled={busy || line.quantity === 1 || line.canCheckout === false}
        onClick={() => updateQuantity(line.key, line.quantity - 1)}
      >
        <Minus size={15} />
      </button>
      <span>{line.quantity}</span>
      <button
        aria-label={`Tăng ${name}`}
        disabled={
          busy ||
          line.canCheckout === false ||
          (line.lineId != null && line.quantity >= (line.stock ?? 0))
        }
        onClick={() => updateQuantity(line.key, line.quantity + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  )
}
