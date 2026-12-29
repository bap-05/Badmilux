import type { cartSummary } from '../stores/shop'
import { useCart } from '../stores/cart'

type Summary = ReturnType<typeof cartSummary>

export function CartSelectAll({ summary }: { summary: Summary }) {
  const { selectCartItems: select, status } = useCart()
  const { eligibleCount, items, selectedQuantity } = summary
  const allChecked = eligibleCount > 0 && items.length === eligibleCount
  return (
    <div className="cart-select-all">
      <label className="cart-check">
        <input
          type="checkbox"
          checked={allChecked}
          disabled={!eligibleCount || status !== 'ready'}
          ref={(input) => {
            if (input) input.indeterminate = items.length > 0 && !allChecked
          }}
          onChange={(event) => select(event.target.checked)}
        />
        Chọn tất cả
      </label>
      <span aria-live="polite">Đã chọn {selectedQuantity} sản phẩm</span>
    </div>
  )
}

export function CartItemCheck({ row }: { row: Summary['rows'][number] }) {
  const { selectCartItems: select, status } = useCart()
  const { line, name, checked, eligible } = row
  return (
    <label className="cart-check">
      <input
        type="checkbox"
        aria-label={`Chọn ${name}, ${line.variant}`}
        disabled={!eligible || status !== 'ready'}
        checked={checked}
        onChange={(event) => select(event.target.checked, line.key)}
      />
    </label>
  )
}
