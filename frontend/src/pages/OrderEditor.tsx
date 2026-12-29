import { AddressFields } from '../components/AddressFields'
import { initialAddresses } from '../mocks/catalog'
import { ask, notify } from '../components/feedback'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2, Phone, Mail } from 'lucide-react'
import type { AdminRow as Row } from '../mocks/admin'
import { images, useCatalog, variants } from './adminData'
import { AdminImage } from './AdminImages'
import { usePeople } from './AdminTeam'
import { useMailbox } from './AdminInbox'
import { useShop } from '../stores/shop'
import { money } from '../utils/format'
import { offer, usePromotion, productOptions } from '../utils/promotions'
import { editable, lines, writeOrder, transitions, labelStatus, type OrderLine } from './orderFlow'
import './OrderEditor.css'

export function StatusPicker({ row }: { row: Row }) {
  const { confirmOrder, payments } = useMailbox()
  const paid = row.paymentStatus || payments.find((p) => p.order === row.id)?.status
  const refund =
    ['Hoàn hàng', 'Đã hủy'].includes(row.status) &&
    ['Đã thanh toán', 'Thành công'].includes(paid || '')
  const choices = refund ? ['Hoàn tiền'] : transitions[row.status] || []
  return (
    <select
      aria-label={'Trạng thái ' + row.id}
      className="order-state"
      data-state={row.status}
      value={row.status}
      disabled={!choices.length}
      onClick={(e) => e.stopPropagation()}
      onChange={async (e) => {
        const status = e.target.value
        if (
          !(await ask(
            'Đơn ' +
              row.id +
              ' → ' +
              labelStatus(status) +
              '?' +
              (status === 'Đã xác nhận'
                ? ' Số lượng sẽ được trừ khỏi kho.'
                : status === 'Hoàn hàng'
                  ? ' Xác nhận đã nhận lại hàng để hoàn kho.'
                  : ''),
          ))
        )
          return
        try {
          const next =
            status === 'Hoàn tiền'
              ? {
                  ...row,
                  paymentStatus: 'Đã hoàn tiền',
                  refundAmount: row.total,
                  refundDate: new Date().toISOString(),
                  refundReason: row.status,
                }
              : { ...row, status }
          writeOrder(next, row)
          confirmOrder({ ...next, status })
          notify('Đã cập nhật đơn ' + row.id)
        } catch (error) {
          notify((error as Error).message)
        }
      }}
    >
      {[row.status, ...choices].map((s) => (
        <option value={s} key={s}>
          {labelStatus(s)}
          {s === row.status && paid === 'Đã hoàn tiền' ? ' · Đã hoàn tiền' : ''}
        </option>
      ))}
    </select>
  )
}
export function Contact({ row }: { row: Row }) {
  return (
    <div className="linebar">
      {row.phone && (
        <a href={'tel:' + row.phone}>
          <Phone size={15} /> {row.phone}
        </a>
      )}
      {row.email && (
        <a
          href={
            'mailto:' + row.email + '?subject=' + encodeURIComponent('Xác nhận nhận hàng ' + row.id)
          }
        >
          <Mail size={15} /> {row.email}
        </a>
      )}
      {row.token && (
        <button
          onClick={() =>
            navigator.clipboard
              .writeText(location.origin + '/nhan-hang/' + row.token)
              .then(() => notify('Đã sao chép liên kết nhận hàng.'))
              .catch(() => notify('Không thể sao chép liên kết.'))
          }
        >
          Sao chép liên kết nhận hàng
        </button>
      )}
    </div>
  )
}
export function OrderEditor({ row }: { row?: Row }) {
  const [, go] = useSearchParams()
  const [catalog] = useCatalog()

  const accounts = useShop((s) => s.accounts)
  const { confirmOrder } = useMailbox()
  const campaign = usePromotion()
  const [query, search] = useState(''),
    [brand, setBrand] = useState(''),
    [category, setCategory] = useState('')
  const [original] = useState(row)
  const [items, setItems] = useState<OrderLine[]>(() => (row ? lines(row) : []))
  const [customer, setCustomer] = useState(row?.customer || ''),
    [lookup, setLookup] = useState('')
  const [details, setDetails] = useState<Record<string, string>>(row || {})
  const [error, report] = useState('')
  const addressBook = (id: string) =>
    accounts[id]?.addresses ?? (id === 'customer-demo' ? initialAddresses : [])
  const addresses = addressBook(customer)
  const [saved, setSaved] = useState(row?.address || '')
  function chooseAddress(detail: string, id: string) {
    setSaved(detail)
    const address = addressBook(id).find((a) => a.detail === detail)
    if (address) setDetails((prev) => ({ ...prev, name: address.name, phone: address.phone }))
  }
  const matches = usePeople(
    lookup.trim() ? new URLSearchParams({ q: lookup.trim(), role: 'KHACH' }).toString() : '',
  )
  const people: Row[] = (matches?.data?.people ?? []).map((p) => ({
    ...p,
    id: p.email === 'minhanh@example.com' ? 'customer-demo' : 'email:' + p.email,
  }))
  for (const [id, account] of Object.entries(accounts)) {
    if (id === 'admin-demo' || !account.profile.email) continue
    const address = account.addresses.find((a) => a.isDefault) || account.addresses[0]
    const person = {
      ...account.profile,
      id,
      address: address?.detail || '',
      phone: account.profile.phone || address?.phone || '',
    }
    const existing = people.find((p) => p.id === id)
    if (existing) Object.assign(existing, person)
    else people.push(person)
  }
  const visible = catalog.filter(
    (p) =>
      p.status === 'Đang bán' &&
      (!brand || p.brand === brand) &&
      (!category || p.category === category) &&
      [
        p.name,
        p.brand,
        p.id,
        ...variants(p)
          .filter((v) => v.active !== false)
          .map((v) => v.sku),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const usage: Record<string, number> = {}
  const allocated: Record<string, number> = {}
  // Credit this order's previous allocation before repricing its replacement.
  const previousUsage: Record<string, number> = JSON.parse(original?.promoUsage || '{}')
  for (const [key, count] of Object.entries(previousUsage)) allocated[key] = -count
  const priced = items.map((item) => {
    const product = catalog.find((p) => p.id === item.productId)
    const options = product ? variants(product).filter((v) => v.active !== false) : []
    const variant = options.find((v) => v.sku === item.sku)
    if (!variant || !product) return { ...item, lineTotal: item.lineTotal ?? 0 }
    const label =
      productOptions(product.category)[options.indexOf(variant)] ||
      variant.attrs.slice(1).join(' / ')
    const deal = offer(
      { id: product.id, category: product.category, price: variant.price },
      label,
      campaign,
      allocated,
    )
    const quantity = Math.min(item.quantity, deal.remaining)
    for (const k of deal.keys) {
      usage[k] = (usage[k] || 0) + quantity
      allocated[k] = (allocated[k] || 0) + quantity
    }
    const lineTotal = (variant.price + item.extraPrice) * item.quantity - deal.saving * quantity
    return {
      ...item,
      variant: variant.attrs.join(' · '),
      name: product.name,
      lineTotal,
      promotionId: quantity > 0 && deal.saving ? campaign?.id : undefined,
      discountedQuantity: deal.saving ? quantity : 0,
      discountPerItem: quantity > 0 ? deal.saving : 0,
    }
  })
  const subtotal = priced.reduce((sum, l) => sum + l.lineTotal, 0)
  const shipping = items.length && subtotal < 2000000 ? 30000 : 0
  function patch(key: string, change: Partial<OrderLine>) {
    setItems(items.map((i) => (i.key === key ? { ...i, ...change } : i)))
  }
  function add(p: Row) {
    const v = variants(p)
      .filter((v) => v.active !== false)
      .find((v) => v.stock > 0 && !items.some((i) => i.productId === p.id && i.sku === v.sku))
    if (!v) return report('Các biến thể còn hàng đã có trong đơn. Hãy chỉnh số lượng bên phải.')
    report('')
    setItems([
      ...items,
      {
        key: crypto.randomUUID(),
        productId: p.id,
        sku: v.sku,
        name: p.name,
        variant: v.attrs.join(' · '),
        quantity: 1,
        extraPrice: 0,
      },
    ])
  }
  if (row && !editable(row.status))
    return (
      <p>
        Đơn đã khóa chỉnh sửa. <button onClick={() => go({})}>Quay lại</button>
      </p>
    )
  return (
    <form
      className="commerce order-editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (!items.length || items.some((i) => !i.sku))
          return report('Chọn sản phẩm và SKU cho từng dòng.')
        const delivery = saved || String(new FormData(e.currentTarget).get('address') || '')
        if (!details.name?.trim() || !delivery || !details.phone?.trim())
          return report('Kiểm tra thông tin giao hàng.')
        const next: Row = {
          ...original,
          id: original?.id || 'BL-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
          name: details.name.trim(),
          email: details.email || '',
          phone: details.phone,
          address: delivery,
          customer,
          token: customer ? '' : original?.token || crypto.randomUUID(),
          payment: original?.payment || 'COD',
          date: original?.date || new Date().toLocaleDateString('sv-SE'),
          status: original?.status || 'Chờ xác nhận',
          total: String(subtotal + shipping),
          shipping: String(shipping),
          productId: items[0].productId,
          items: JSON.stringify(priced),
          promoUsage: JSON.stringify(usage),
        }
        try {
          writeOrder(next, original)
          confirmOrder(next)
          go({ id: next.id }, { replace: true })
        } catch (err) {
          report((err as Error).message)
        }
      }}
    >
      <div className="linebar">
        <button type="button" onClick={() => go({})}>
          <ArrowLeft /> Quay lại
        </button>
        <h1>{row ? 'Sửa đơn ' + row.id : 'Tạo đơn hàng'}</h1>
      </div>
      <div className="order-columns">
        <section className="admin-panel">
          <h2>Chọn sản phẩm</h2>
          <div className="linebar">
            <input
              type="search"
              placeholder="Tìm sản phẩm, SKU…"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Danh mục"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Tất cả danh mục</option>
              {[...new Set(catalog.map((p) => p.category))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Thương hiệu"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            >
              <option value="">Tất cả thương hiệu</option>
              {[...new Set(catalog.map((p) => p.brand))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="order-products">
            {visible.map((p) => (
              <button type="button" key={p.id} onClick={() => add(p)}>
                {images(p)[0] && <AdminImage src={images(p)[0]} alt="" loading="lazy" />}
                <small>{p.brand}</small>
                <strong>{p.name}</strong>
                <span>
                  {money(+p.price)} <Plus size={15} />
                </span>
              </button>
            ))}
          </div>
          {!visible.length && <p>Không tìm thấy sản phẩm.</p>}
        </section>
        <section className="admin-panel">
          <h2>Người nhận</h2>
          <input
            placeholder="Tìm tên, email hoặc điện thoại"
            type="search"
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
          />
          {lookup &&
            people
              .filter((p) =>
                [p.name, p.email, p.phone].join(' ').toLowerCase().includes(lookup.toLowerCase()),
              )
              .slice(0, 5)
              .map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    setDetails(p)
                    const book = addressBook(p.id)
                    chooseAddress((book.find((a) => a.isDefault) || book[0])?.detail || '', p.id)
                    setCustomer(p.id)
                    setLookup('')
                  }}
                >
                  {p.name} · {p.email}
                </button>
              ))}
          <div className="linebar">
            <small>{customer ? 'Đã liên kết tài khoản' : 'Khách vãng lai'}</small>
            {customer && (
              <button
                type="button"
                onClick={() => {
                  setCustomer('')
                  setDetails({})
                  chooseAddress('', '')
                }}
              >
                Nhập khách vãng lai
              </button>
            )}
          </div>
          <div className="recipient">
            {[
              ['name', 'Họ tên'],
              ['phone', 'Điện thoại'],
              ['email', 'Email'],
            ].map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  type={k === 'email' ? 'email' : 'text'}
                  required={k !== 'email'}
                  value={details[k] || ''}
                  onChange={(e) => setDetails({ ...details, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <h2>Địa chỉ giao hàng</h2>
          {(addresses.length > 0 || row?.address) && (
            <label>
              Chọn địa chỉ
              <select value={saved} onChange={(e) => chooseAddress(e.target.value, customer)}>
                {row?.address && !addresses.some((a) => a.detail === row.address) && (
                  <option value={row.address}>Địa chỉ trên đơn · {row.address}</option>
                )}
                {addresses.map((a) => (
                  <option key={a.id} value={a.detail}>
                    {a.isDefault ? 'Mặc định · ' : ''}
                    {a.detail}
                  </option>
                ))}
                <option value="">Nhập địa chỉ mới</option>
              </select>
            </label>
          )}
          {saved ? <p>{saved}</p> : <AddressFields key={customer} />}
          <h2>Sản phẩm · {items.length}</h2>
          {priced.map((item) => {
            const p = catalog.find((p) => p.id === item.productId)
            return (
              <div className="order-line" key={item.key}>
                <strong>{p?.name || item.name}</strong>
                <button
                  type="button"
                  aria-label="Gỡ sản phẩm"
                  onClick={() => setItems(items.filter((i) => i.key !== item.key))}
                >
                  <Trash2 size={15} />
                </button>
                <select
                  aria-label="Biến thể"
                  required
                  value={item.sku || ''}
                  onChange={(e) => patch(item.key, { sku: e.target.value })}
                >
                  <option value="">Chọn SKU · {item.variant}</option>
                  {p &&
                    variants(p)
                      .filter((v) => v.active !== false)
                      .map((v) => (
                        <option
                          key={v.id}
                          value={v.sku}
                          disabled={items.some((i) => i.key !== item.key && i.sku === v.sku)}
                        >
                          {v.attrs.join(' · ')} · {v.sku} · Kho {v.stock}
                        </option>
                      ))}
                </select>
                <input
                  aria-label="Số lượng"
                  type="number"
                  required
                  min="1"
                  max="99999"
                  value={item.quantity || ''}
                  onChange={(e) => patch(item.key, { quantity: Number(e.target.value) })}
                />
                <span>{money(item.lineTotal)}</span>
              </div>
            )
          })}
          <p>
            Tiền hàng sau ưu đãi <b>{money(subtotal)}</b>
          </p>
          <p>
            Phí giao hàng <b>{money(shipping)}</b>
          </p>
          <h2>
            Tổng cộng <b>{money(subtotal + shipping)}</b>
          </h2>
          {error && <p role="alert">{error}</p>}
          <button className="solid" type="submit">
            {row ? 'Lưu đơn hàng' : 'Tạo đơn hàng'}
          </button>
        </section>
      </div>
    </form>
  )
}
