import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { api } from '../services/api'
import { config, path, useDelay, message } from '../services/adminOrders'
import { fetchCatalog } from '../services/catalog'
import { Modal } from '../components/ui'
import { AddressFields } from '../components/AddressFields'
import { useShop } from '../stores/shop'
import { money } from '../utils/format'

type Customer = { id: string; name: string; email: string; phone?: string; avatar?: string }
type Address = {
  id: number
  name: string
  phone: string
  areaCode: string | null
  detail: string
  province: string
  ward: string
  isDefault: boolean
}
type Quote = {
  items: {
    variantId: number
    name: string
    label: string
    quantity: number
    giftQuantity?: number
    lineTotal: number
  }[]
  total: number
  quoteVersion: string
}
const describe = (a: Address) =>
  [a.name, a.phone, a.detail, a.ward, a.province].filter(Boolean).join(' · ')

function Recipient({ customer }: { customer: Customer }) {
  const [chosen, set] = useState<string>()
  const addresses = useQuery({
    queryKey: ['addresses', 'staff', customer.id],
    queryFn: async ({ signal }) =>
      (
        await api.get<Address[]>(path + '/customers/' + customer.id + '/addresses', {
          ...config,
          signal,
        })
      ).data,
  })
  const rows = addresses.data || []
  const value = chosen ?? String(rows.find((a) => a.isDefault && a.areaCode)?.id ?? '')
  if (addresses.isPending) return <p>Đang tải địa chỉ…</p>
  return (
    <>
      {addresses.isError && (
        <p role="alert">Không tải được địa chỉ. Bạn có thể nhập địa chỉ mới.</p>
      )}
      <label>
        Giao đến
        <select name="addressId" value={value} onChange={(e) => set(e.target.value)}>
          <option value="">Nhập địa chỉ cho đơn này</option>
          {rows.map((a) => (
            <option value={a.id} key={a.id} disabled={!a.areaCode}>
              {describe(a)}
            </option>
          ))}
        </select>
      </label>
      {!value && (
        <>
          <label>
            Người nhận
            <input required name="name" defaultValue={customer.name} />
          </label>
          <label>
            Điện thoại
            <input required type="tel" name="phone" defaultValue={customer.phone || ''} />
          </label>
          <AddressFields name="detail" useCodes />
        </>
      )}
    </>
  )
}
export function NewAdminOrder({ back, saved }: { back: () => void; saved: (id: number) => void }) {
  const [customer, pick] = useState<Customer>(),
    [search, setSearch] = useState(''),
    [page, setPage] = useState(1)
  const [guest, setGuest] = useState(false)
  const [gift, setGift] = useState(false)
  const [gifts, allocate] = useState<Record<number, number>>({})
  const [confirm, setConfirm] = useState('')
  const [expanded, expand] = useState(false)
  const role = useShop((s) => s.permission)
  const canGift = role === 'ADMIN' || role === 'ADMIN_TAM_THOI'
  const q = useDelay(search)
  const people = useQuery({
    queryKey: ['order-customers', q, page],
    enabled: !customer && !guest && expanded,
    queryFn: async ({ signal }) =>
      (
        await api.get<{ people: Customer[]; pages: number }>('/auth/team/people', {
          ...config,
          signal,
          params: { page, q, role: 'KHACH', status: 'HOAT_DONG' },
        })
      ).data,
  })
  const catalog = useQuery({
    queryKey: ['order-catalog'],
    queryFn: ({ signal }) => fetchCatalog(signal),
  })
  const [filter, find] = useState(''),
    [counts, set] = useState<Record<number, number>>({})
  const variants = (catalog.data || []).flatMap((p) =>
    p.variants.map((v) => ({
      ...v,
      name: p.name,
      brand: p.brand,
      image: v.images?.[0] || p.images?.[0],
    })),
  )
  const lines = variants.filter((v) => counts[v.id])
  const quantity = (id: number) => (gift ? gifts[id] || 0 : 0)
  const subtotal = lines.reduce((sum, v) => sum + v.price * counts[v.id], 0)
  const discount = lines.reduce((sum, v) => sum + v.price * quantity(v.id), 0)
  function adjust(id: number, n: number) {
    if (gifts[id] > n) allocate({ ...gifts, [id]: n })
    set({ ...counts, [id]: n })
  }
  const [busy, wait] = useState(false),
    [error, fail] = useState('')
  const [review, show] = useState<{
    quote: Quote
    payload: object
    recipient: string
    reason: string
  }>()
  const cache = useQueryClient()
  async function preview(form: HTMLFormElement) {
    if ((!customer && !guest) || busy) return
    const data = new FormData(form)
    if (!guest && !data.has('addressId')) return fail('Vui lòng đợi tải địa chỉ.')
    const addressId = Number(data.get('addressId'))
    const address = Object.fromEntries(
      ['name', 'phone', 'areaCode', 'detail'].map((k) => [k, data.get(k)]),
    )
    if (!addressId && !address.areaCode) return fail('Vui lòng chọn tỉnh và phường/xã.')
    const recipient = addressId
      ? (form.elements.namedItem('addressId') as HTMLSelectElement).selectedOptions[0].text
      : [
          address.name,
          address.phone,
          address.detail,
          ...Array.from(
            form.querySelectorAll<HTMLInputElement>('.region-picker input'),
            (s) => s.value,
          ),
        ].join(' · ')
    const body = {
      customerId: guest ? null : Number(customer?.id),
      ...(guest && data.get('guestEmail') ? { guestEmail: data.get('guestEmail') } : {}),
      ...(gift ? { giftReason: data.get('reason') } : {}),
      items: lines.map((v) => ({
        variantId: v.id,
        quantity: counts[v.id],
        ...(gift ? { giftQuantity: quantity(v.id) } : {}),
      })),
    }
    wait(true)
    fail('')
    try {
      const quote = (await api.post<Quote>(path + '/preview', body, config)).data
      setConfirm('')
      show({
        reason: String(data.get('reason') || ''),
        quote,
        recipient,
        payload: {
          ...body,
          ...(addressId ? { addressId } : { address }),
          quoteVersion: quote.quoteVersion,
          note: data.get('note'),
          confirmed: true,
          confirmationKey: crypto.randomUUID(),
        },
      })
    } catch (e) {
      fail(message(e))
      void catalog.refetch()
    } finally {
      wait(false)
    }
  }
  async function submit() {
    if (!review || busy || (review.reason && confirm !== 'CONFIRM')) return
    wait(true)
    fail('')
    try {
      const result = await api.post<{ id: number }>(
        path,
        { ...review.payload, ...(review.reason ? { giftConfirmation: confirm } : {}) },
        config,
      )
      for (const key of ['orders', 'admin-overview', 'order-catalog', 'admin-products'])
        void cache.invalidateQueries({ queryKey: [key] })
      saved(result.data.id)
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="record ao-create">
      <div className="linebar">
        <button onClick={back}>
          <ArrowLeft /> Quay lại
        </button>
        <h1>Thêm đơn hàng</h1>
      </div>
      <div className="split">
        <div>
          <section>
            <h2>Chọn sản phẩm</h2>
            <input
              type="search"
              placeholder="Tìm tên, thương hiệu hoặc SKU"
              value={filter}
              onChange={(e) => find(e.target.value)}
            />
            {catalog.isPending ? (
              'Đang tải…'
            ) : catalog.error ? (
              message(catalog.error)
            ) : (
              <div className="ao-products">
                {variants
                  .filter((v) =>
                    [v.name, v.brand, v.label, v.sku]
                      .join(' ')
                      .toLowerCase()
                      .includes(filter.trim().toLowerCase()),
                  )
                  .map((v) => (
                    <button
                      className="ao-item"
                      key={v.id}
                      disabled={(counts[v.id] || 0) >= v.stock}
                      onClick={() => adjust(v.id, (counts[v.id] || 0) + 1)}
                    >
                      {v.image && <img loading="lazy" src={v.image} alt="" />}
                      <span>
                        {v.name} · {v.label}
                        <small>
                          {v.sku} · Còn {v.stock}
                        </small>
                      </span>
                      <strong>{money(v.price)}</strong>
                      <Plus />
                    </button>
                  ))}
              </div>
            )}
          </section>
          <section>
            <h2>Sản phẩm đã chọn · {lines.length}</h2>
            {lines.map((v) => (
              <div className="ao-item" key={v.id}>
                <div>
                  {v.name}
                  <small>
                    {v.label} · {v.sku}
                  </small>
                </div>
                <input
                  aria-label={'Số lượng ' + v.sku}
                  type="number"
                  min="1"
                  max={v.stock}
                  value={counts[v.id]}
                  onChange={(e) =>
                    adjust(v.id, Math.min(v.stock, Math.max(1, Math.floor(Number(e.target.value)))))
                  }
                />
                {gift && (
                  <label className="gift-qty">
                    Tặng{' '}
                    <input
                      type="number"
                      min={0}
                      max={counts[v.id]}
                      aria-label={'Tặng ' + v.sku}
                      value={quantity(v.id)}
                      onChange={(e) =>
                        allocate({
                          ...gifts,
                          [v.id]: Math.min(counts[v.id], Math.max(0, Math.floor(+e.target.value))),
                        })
                      }
                    />
                  </label>
                )}
                <b>{money((counts[v.id] - quantity(v.id)) * v.price)}</b>
                <button aria-label={'Xóa ' + v.sku} onClick={() => adjust(v.id, 0)}>
                  <Trash2 />
                </button>
              </div>
            ))}
            {!lines.length && <p>Chọn biến thể ở trên để thêm vào đơn.</p>}
          </section>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void preview(e.currentTarget)
          }}
        >
          <section className="ao-form">
            <h2>Khách hàng</h2>
            <div className="ao-mode">
              {['Có tài khoản', 'Khách vãng lai'].map((label, i) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={guest === !!i}
                  onClick={() => {
                    setGuest(!!i)
                    expand(false)
                    fail('')
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {guest ? (
              <div className="ao-guest">
                <label>
                  Người nhận
                  <input required name="name" maxLength={150} />
                </label>
                <label>
                  Điện thoại
                  <input required type="tel" name="phone" maxLength={20} />
                </label>
                <label>
                  Email (tùy chọn)
                  <input type="email" name="guestEmail" maxLength={254} />
                </label>
                <AddressFields name="detail" useCodes />
              </div>
            ) : customer ? (
              <>
                <div className="linebar">
                  <div className="grow">
                    {customer.name}
                    <small>{customer.email}</small>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      pick(undefined)
                      expand(true)
                    }}
                  >
                    Đổi
                  </button>
                </div>
                <Recipient key={customer.id} customer={customer} />
              </>
            ) : (
              <div
                className="ao-picker"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') expand(false)
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) expand(false)
                }}
              >
                <input
                  type="search"
                  aria-label="Tìm khách hàng"
                  aria-expanded={expanded}
                  onFocus={() => expand(true)}
                  onClick={() => expand(true)}
                  placeholder="Tìm tên, email, điện thoại"
                  value={search}
                  onChange={(e) => {
                    expand(true)
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                />
                {expanded && (
                  <div className="ao-results">
                    <div>
                      {people.isPending
                        ? 'Đang tìm…'
                        : people.error
                          ? message(people.error)
                          : people.data.people.length
                            ? people.data.people.map((c) => (
                                <button
                                  type="button"
                                  key={c.id}
                                  onClick={() => {
                                    pick(c)
                                    expand(false)
                                  }}
                                >
                                  {c.avatar ? (
                                    <img src={c.avatar} alt="" />
                                  ) : (
                                    <b>{c.name.slice(0, 1)}</b>
                                  )}
                                  <span>
                                    {c.name}
                                    <small>
                                      {c.email}
                                      {c.phone ? ' · ' + c.phone : ''}
                                    </small>
                                  </span>
                                </button>
                              ))
                            : 'Không có khách hàng phù hợp.'}
                    </div>
                    <div className="linebar">
                      <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
                        Trước
                      </button>
                      {page}
                      <button
                        type="button"
                        disabled={page >= (people.data?.pages || 1)}
                        onClick={() => setPage(page + 1)}
                      >
                        Sau
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {canGift && (
              <label>
                Loại đơn
                <select
                  value={gift ? 'gift' : 'sale'}
                  onChange={(e) => {
                    setGift(e.target.value === 'gift')
                    allocate({})
                  }}
                >
                  <option value="sale">Đơn bán hàng</option>
                  <option value="gift">Quà tặng (Giveaway)</option>
                </select>
              </label>
            )}
            {gift && (
              <>
                <small>
                  Chọn số lượng tặng ở từng sản phẩm. Các món còn lại tính theo giá bán.
                </small>
                <button
                  type="button"
                  disabled={!lines.length}
                  onClick={() => allocate({ ...counts })}
                >
                  Tặng toàn bộ sản phẩm
                </button>
                <label>
                  Lý do tặng
                  <input
                    required
                    name="reason"
                    maxLength={255}
                    pattern=".*\S.*"
                    placeholder="Ví dụ, trúng thưởng tháng 12"
                  />
                </label>
              </>
            )}
            <label>
              Ghi chú
              <textarea name="note" maxLength={255} />
            </label>
            {gift && (
              <dl>
                <dt>Tiền hàng</dt>
                <dd>{money(subtotal)}</dd>
                <dt>Quà tặng</dt>
                <dd>−{money(discount)}</dd>
              </dl>
            )}
            <b>Khách trả · {money(subtotal - discount)}</b>
            {error && !review && <p role="alert">{error}</p>}
            <button
              className="solid"
              disabled={
                busy ||
                (!guest && !customer) ||
                (gift && !lines.some((v) => quantity(v.id))) ||
                !lines.length ||
                lines.some((v) => counts[v.id] > v.stock)
              }
            >
              {gift ? 'Xem lại đơn quà tặng' : 'Xem lại đơn COD'}
            </button>
          </section>
        </form>
      </div>
      {review && (
        <Modal
          open
          className="admin-modal ao-confirm"
          title={review.reason ? 'Xác nhận đơn quà tặng' : 'Xác nhận đơn COD'}
          onClose={() => {
            if (!busy) {
              show(undefined)
              fail('')
            }
          }}
        >
          <p>{review.recipient}</p>
          {review.quote.items.map((i) => (
            <p key={i.variantId}>
              {i.name} · {i.label} × {i.quantity}
              {i.giftQuantity ? ' · Tặng ' + i.giftQuantity : ''} — {money(i.lineTotal)}
            </p>
          ))}
          <b>
            {review.reason && !review.quote.total ? 'Miễn thanh toán' : 'Thu khi giao hàng'} ·{' '}
            {money(review.quote.total)}
          </b>
          {review.reason && (
            <>
              <p>Lý do tặng · {review.reason}</p>
              <label>
                Nhập CONFIRM để xác nhận tặng
                <input
                  autoComplete="off"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="button-row">
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => {
                show(undefined)
                fail('')
              }}
            >
              Quay lại
            </button>
            <button
              className="btn btn-primary"
              disabled={busy || (!!review.reason && confirm !== 'CONFIRM')}
              onClick={() => void submit()}
            >
              {busy ? 'Đang tạo…' : 'Xác nhận tạo đơn'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
