import { useState } from 'react'
import { ArrowUpRight, Package, Search, Send } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LookImage } from './LookImage'
import type { RacketSuggestion } from '../services/advice'
import type { CatalogProduct } from '../services/catalog'
import { money } from '../utils/format'

export function ChatCards({
  products,
  onFollow,
  staff = false,
}: {
  products: RacketSuggestion[]
  onFollow?: () => void
  staff?: boolean
}) {
  if (!products.length) return null
  return (
    <ul className="chat-product-list" aria-label="Sản phẩm trong tin nhắn">
      {products.map((product) => (
        <li key={product.sku}>
          <Link to={`/san-pham/${encodeURIComponent(product.slug)}`} onClick={onFollow}>
            {product.image && (
              <LookImage className="chat-product-thumb" src={product.image} alt="" />
            )}
            <span>{product.name}</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <span className="chat-product-sku">
            {product.variant} · {product.sku}
          </span>
          <div className="chat-product-price">
            {!staff && <strong>{money(product.price)}</strong>}
            <span className={product.stock > 0 ? 'chat-stock available' : 'chat-stock'}>
              {product.stock > 0 ? `Còn ${product.stock}` : 'Hết hàng'}
            </span>
          </div>
          {Object.keys(product.evidence).length > 0 && (
            <dl>
              {Object.entries(product.evidence).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ul>
  )
}

export function ChatComparison({
  products,
  staff = false,
}: {
  products: RacketSuggestion[]
  staff?: boolean
}) {
  const specs = [...new Set(products.flatMap((product) => Object.keys(product.evidence)))].filter(
    Boolean,
  )
  return (
    <div className="chat-compare-table">
      <table aria-label="Bảng so sánh sản phẩm">
        <thead>
          <tr>
            <th scope="col">Thông tin</th>
            {products.map((item) => (
              <th key={item.sku} scope="col">
                {item.name}
                <small>{item.variant}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {!staff && (
            <tr>
              <th scope="row">Giá</th>
              {products.map((item) => (
                <td key={item.sku}>{money(item.price)}</td>
              ))}
            </tr>
          )}
          <tr>
            <th scope="row">Tồn kho</th>
            {products.map((item) => (
              <td key={item.sku}>{item.stock}</td>
            ))}
          </tr>
          {specs.map((spec) => (
            <tr key={spec}>
              <th scope="row">{spec}</th>
              {products.map((item) => (
                <td key={item.sku}>{item.evidence[spec] || 'Chưa có'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type ProductOption = Pick<
  RacketSuggestion,
  'sku' | 'name' | 'variant' | 'image' | 'stock' | 'price'
>

function ChatProductOptions({
  products,
  onPick,
  selected,
  staff = false,
  disabled,
}: {
  products: ProductOption[]
  onPick: (sku: string) => void
  selected?: string[]
  staff?: boolean
  disabled?: boolean
}) {
  return (
    <div className="chat-picker-options">
      {products.map((product) => (
        <button
          key={product.sku}
          type="button"
          disabled={disabled}
          title={staff ? 'Gửi sản phẩm cho khách' : undefined}
          aria-pressed={selected?.includes(product.sku)}
          onClick={() => onPick(product.sku)}
        >
          {product.image ? (
            <LookImage className="chat-product-thumb" src={product.image} alt="" />
          ) : (
            <span className="chat-product-thumb chat-product-fallback">
              <Package size={17} aria-hidden="true" />
            </span>
          )}
          <span className="chat-picker-product-name">
            <strong>{product.name}</strong>
            <small>
              {product.variant} · {product.sku}
            </small>
          </span>
          {staff ? (
            <span className="chat-picker-stock">
              <span className={product.stock > 0 ? 'chat-stock available' : 'chat-stock'}>
                {product.stock > 0 ? `Còn ${product.stock}` : 'Hết hàng'}
              </span>
              <Send size={14} aria-hidden="true" />
            </span>
          ) : (
            <span>{money(product.price)}</span>
          )}
        </button>
      ))}
    </div>
  )
}

export function StaffChatProductPicker({
  catalog,
  loading,
  error,
  disabled,
  onPick,
  onClose,
}: {
  catalog: CatalogProduct[]
  loading: boolean
  error?: string
  disabled: boolean
  onPick: (sku: string) => void
  onClose: () => void
}) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLocaleLowerCase('vi')
  const options = catalog.flatMap((product) =>
    product.variants.flatMap((variant) =>
      `${product.name} ${variant.label} ${variant.sku}`.toLocaleLowerCase('vi').includes(query)
        ? [
            {
              sku: variant.sku,
              name: product.name,
              variant: variant.label,
              stock: variant.stock,
              image: variant.images?.[0] ?? product.images?.[0],
              price: variant.price,
            },
          ]
        : [],
    ),
  )

  return (
    <section className="chat-picker staff-chat-picker" aria-labelledby="staff-chat-product-title">
      <div className="chat-picker-heading">
        <strong id="staff-chat-product-title">Chọn sản phẩm gửi khách</strong>
        <button type="button" onClick={onClose}>
          Đóng
        </button>
      </div>
      <label className="inbox-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          aria-label="Tìm tên sản phẩm hoặc SKU"
          placeholder="Tìm tên sản phẩm hoặc SKU"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {loading ? (
        <p role="status">Đang tải sản phẩm…</p>
      ) : (
        !error && !options.length && <p>Không tìm thấy sản phẩm.</p>
      )}
      <ChatProductOptions products={options} disabled={disabled} onPick={onPick} staff />
    </section>
  )
}

export function ChatProductPicker({
  mode,
  suggested,
  cart,
  onSend,
  onCompare,
  onClose,
}: {
  mode: 'share' | 'compare'
  suggested: RacketSuggestion[]
  cart: RacketSuggestion[]
  onSend: (sku: string) => void
  onCompare: (skus: string[]) => void
  onClose: () => void
}) {
  const [source, setSource] = useState<'suggested' | 'cart'>('suggested')
  const [selected, setSelected] = useState<string[]>([])
  const options = source === 'suggested' ? suggested : cart
  const isCompare = mode === 'compare'

  function pick(sku: string) {
    if (!isCompare) {
      onSend(sku)
    } else if (selected.includes(sku)) {
      setSelected(selected.filter((item) => item !== sku))
    } else if (selected.length < 2) {
      setSelected([...selected, sku])
    }
  }

  const title = isCompare ? 'So sánh sản phẩm' : 'Gửi sản phẩm'
  return (
    <section className="chat-picker" aria-label={title}>
      <div className="chat-picker-heading">
        <strong>{title}</strong>
        <button type="button" onClick={onClose}>
          Đóng
        </button>
      </div>
      <div className="chat-picker-sources" aria-label="Nguồn sản phẩm">
        <button
          type="button"
          aria-pressed={source === 'suggested'}
          onClick={() => setSource('suggested')}
        >
          Vừa gợi ý
        </button>
        <button type="button" aria-pressed={source === 'cart'} onClick={() => setSource('cart')}>
          Giỏ hàng
        </button>
      </div>
      {options.length === 0 && <p>Chưa có sản phẩm ở mục này.</p>}
      <ChatProductOptions
        products={options}
        selected={isCompare ? selected : undefined}
        onPick={pick}
      />
      {isCompare && (
        <button
          className="chat-picker-confirm"
          type="button"
          disabled={selected.length !== 2}
          onClick={() => onCompare(selected)}
        >
          So sánh ({selected.length}/2)
        </button>
      )}
    </section>
  )
}
