import { useRef, useState } from 'react'
import { Check, ChevronDown, ImageOff, Minus, Plus, Search, X } from 'lucide-react'
import { money } from '../utils/format'
import './StudioPicker.css'

type Choice<T> = {
  id: T
  name: string
  detail?: string
  image?: string
  sku?: string
  price?: number
  from?: boolean
  stock?: number
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim()
}

function Photo({ item }: { item: Choice<number | string> }) {
  const [failed, setFailed] = useState<string>()
  return (
    <span className="sp-photo">
      {item.image && failed !== item.image ? (
        <img loading="lazy" src={item.image} alt="" onError={() => setFailed(item.image)} />
      ) : item.id === 0 ? (
        <Minus />
      ) : (
        <ImageOff />
      )}
    </span>
  )
}

function Caption({ item }: { item: Choice<number | string> }) {
  return (
    <>
      <span className="sp-text">
        <b>{item.name}</b>
        {item.detail && <small>{item.detail}</small>}
      </span>
      <span className="sp-cost">
        {item.price !== undefined && (
          <b>
            {item.from ? 'Từ ' : ''}
            {money(item.price)}
          </b>
        )}
        {item.stock !== undefined && <small>{item.stock ? 'Còn ' + item.stock : 'Hết hàng'}</small>}
      </span>
    </>
  )
}

export function StudioPicker<T extends string | number>({
  label,
  value,
  options,
  onSelect,
  addLabel,
}: {
  addLabel?: string
  label: string
  value: T
  options: Choice<T>[]
  onSelect: (id: T) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, search] = useState('')
  const current = options.find((x) => x.id === value)
  const matches = options.filter((x) =>
    normalize([x.detail, x.name, x.sku].join(' ')).includes(normalize(query)),
  )
  const title = addLabel ? 'Chọn mẫu vợt chưa có cấu hình' : 'Chọn ' + label.toLowerCase()
  return (
    <div className="sp-field">
      {!addLabel && <span>{label}</span>}
      <button
        type="button"
        className={addLabel ? 'solid sp-add' : 'sp-open'}
        disabled={!!addLabel && !options.length}
        aria-haspopup="dialog"
        aria-label={addLabel ?? title + ', ' + (current?.name ?? '')}
        onClick={() => {
          search('')
          dialog.current?.showModal()
          dialog.current?.querySelector('input')?.focus()
          dialog.current?.querySelector('.sp-grid')?.scrollTo(0, 0)
        }}
      >
        {addLabel ? (
          <>
            <Plus />
            {addLabel}
          </>
        ) : (
          current && (
            <>
              <Photo item={current} />
              <Caption item={current} />
            </>
          )
        )}
        {!addLabel && <ChevronDown size={17} />}
      </button>
      <dialog
        className="sp-dialog"
        ref={dialog}
        aria-label={title}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close()
        }}
      >
        <div className="sp-shell">
          <div className="sp-head">
            <h3>{title}</h3>
            <button type="button" aria-label="Đóng" onClick={() => dialog.current?.close()}>
              <X size={19} />
            </button>
          </div>
          <label className="sp-search">
            <Search size={17} />
            <input
              type="search"
              aria-label={'Tìm ' + label.toLowerCase()}
              placeholder="Tìm tên, thương hiệu hoặc SKU…"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="sp-grid">
            {matches.map((item) => (
              <button
                type="button"
                key={item.id}
                disabled={item.stock === 0}
                aria-pressed={value === item.id}
                onClick={() => {
                  onSelect(item.id)
                  dialog.current?.close()
                }}
              >
                <Photo item={item} />
                <Caption item={item} />
                {value === item.id && (
                  <span className="sp-check">
                    <Check size={15} />
                  </span>
                )}
              </button>
            ))}
            {!matches.length && <p>Không tìm thấy kết quả phù hợp.</p>}
          </div>
        </div>
      </dialog>
    </div>
  )
}
