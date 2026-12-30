import { Check, ChevronRight, Package, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import type { CartLine } from '../types/shop'
import { bundleCart } from '../stores/cart'
import { Button, Modal } from './ui'
import { Fee } from './ServiceFees'
import { money } from '../utils/format'
import './BundlePicker.css'

export function BundlePicker({
  racket,
  cart,
  busy,
}: {
  racket: CartLine
  cart: CartLine[]
  busy: boolean
}) {
  const [open, show] = useState(false)
  const [wire, setWire] = useState('')
  const [grip, setGrip] = useState('')
  const available = cart.filter((x) => x.canCheckout && !x.designSummary)
  const strings = available.filter((x) => x.category === 'Dây cước')
  const grips = available.filter((x) => x.isGrip)
  if (!strings.length && !grips.length) return null
  const s = strings.find((x) => String(x.lineId) === wire)
  const g = grips.find((x) => String(x.lineId) === grip)
  const cost = (s ? (racket.fee ?? 0) : 0) + (g ? (racket.gripFee ?? 0) : 0)
  function service(
    title: string,
    items: CartLine[],
    selected: CartLine | undefined,
    choose: (value: string) => void,
    fee: number,
  ) {
    if (!items.length) return null
    return (
      <fieldset>
        <legend>{title}</legend>
        <div className="bundle-rate">
          Tiền công <Fee amount={fee} />
        </div>
        <div className="bundle-options">
          {items.map((item) => {
            const active = item.key === selected?.key
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => choose(active ? '' : String(item.lineId))}
              >
                {item.image ? <img alt="" src={item.image} /> : <Package size={22} />}
                <span>
                  <b>{item.name}</b>
                  <small>
                    {item.variant} · {item.sku}
                  </small>
                </span>
                <span>{money(item.unitPrice ?? 0)}</span>
                <i>{active && <Check size={14} strokeWidth={3} />}</i>
              </button>
            )
          })}
        </div>
      </fieldset>
    )
  }
  return (
    <>
      <button
        type="button"
        className="bundle-trigger"
        disabled={busy}
        onClick={() => {
          setGrip('')
          setWire('')
          show(true)
        }}
      >
        <SlidersHorizontal size={15} /> Chọn dịch vụ cho vợt <ChevronRight size={15} />
      </button>
      <Modal
        className="bundle-modal"
        open={open}
        title="Dịch vụ cho vợt"
        onClose={() => show(false)}
      >
        {' '}
        <form
          className="bundle-picker"
          onSubmit={async (e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            if (
              await bundleCart(racket.lineId!, {
                stringLineId: s?.lineId,
                gripLineId: g?.lineId,
                tension: s ? Number(data.get('kg')) : undefined,
                note: String(data.get('note') ?? ''),
              })
            )
              show(false)
          }}
        >
          <div className="bundle-content">
            <div className="bundle-model">
              {racket.image && <img src={racket.image} alt="" />}
              <span>
                <b>{racket.name}</b>
                <small>
                  {racket.variant} · {racket.sku}
                </small>
              </span>
              <b>{money(racket.unitPrice ?? 0)}</b>
            </div>
            <p>Chọn phụ kiện trong giỏ cho 1 cây vợt. Nhấn lại để bỏ chọn.</p>
            {service('Căng dây', strings, s, setWire, racket.fee ?? 0)}
            {s && (
              <label className="bundle-tension">
                <span>
                  Mức căng{' '}
                  <small>
                    {racket.minimum}–{racket.maximum} kg
                  </small>
                </span>
                <input
                  required
                  type="number"
                  inputMode="decimal"
                  name="kg"
                  min={racket.minimum!}
                  max={racket.maximum!}
                  step=".5"
                  placeholder="Nhập số kg"
                />
              </label>
            )}
            {service('Quấn cán', grips, g, setGrip, racket.gripFee ?? 0)}
            <label>
              Ghi chú <span>(tùy chọn)</span>
              <input name="note" maxLength={255} placeholder="Ví dụ, quấn cán mỏng giúp mình" />
            </label>
          </div>
          <footer>
            <div aria-live="polite">
              <small>Tổng 1 bộ</small>
              <strong>
                {money((racket.unitPrice ?? 0) + (s?.unitPrice ?? 0) + (g?.unitPrice ?? 0) + cost)}
              </strong>
              {(s || g) && (
                <small>
                  Tiền công <Fee amount={cost} />
                </small>
              )}
            </div>
            <Button type="submit" disabled={busy || (!s && !g)}>
              Xác nhận ghép 1 bộ
            </Button>
          </footer>
        </form>
      </Modal>
    </>
  )
}
