import type { Product } from '../types/shop'
import { offer, usePromotion } from '../utils/promotions'
import { money } from '../utils/format'
export function OfferPrice({
  product,
  variant,
  extra = 0,
}: {
  product: Pick<Product, 'id' | 'price' | 'category'>
  variant?: string
  extra?: number
}) {
  const campaign = usePromotion(),
    price = offer(product, variant, campaign)
  return (
    <span className="offer-price">
      <strong>{money(price.price + extra)}</strong>
      {price.rate > 0 && (
        <>
          <del>{money(product.price + extra)}</del>
          <small>
            −{price.rate}% · Tiết kiệm {money(price.saving)}
          </small>
        </>
      )}
    </span>
  )
}

export function CartPrices({
  line,
}: {
  line: { quantity: number; discounted: number; unitPrice: number; base: number }
}) {
  const regular = line.quantity - line.discounted
  return (
    <span className="offer-price">
      {line.discounted > 0 && (
        <strong>
          {line.discounted} × {money(line.unitPrice)} (ưu đãi)
        </strong>
      )}
      {regular > 0 && (
        <span>
          {regular} × {money(line.base)}
          {line.discounted > 0 ? ' (giá gốc)' : ''}
        </span>
      )}
    </span>
  )
}
