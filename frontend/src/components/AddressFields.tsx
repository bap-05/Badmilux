import { useEffect, useLayoutEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import regions from '../pages/regions.json'
import { loadAreas, type Areas } from '../services/addresses'
import type { Address } from '../types/shop'
import './AddressFields.css'

const provinces = Object.keys(regions).sort((a, b) => a.localeCompare(b, 'vi'))
const wards = (province: string): string[] => regions[province as keyof typeof regions] ?? []
function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd')
    .replace(/^tp\.?\s+/, 'thanh pho ')
    .trim()
}

// Existing addresses are stored as a single line. Only split recognized suffixes.
function parse(detail: string) {
  const parts = detail.split(',').map((s) => s.trim())
  const province = provinces.find((p) => normalize(p) === normalize(parts.at(-1) || ''))
  const ward =
    province && wards(province).find((w) => normalize(w) === normalize(parts.at(-2) || ''))
  if (province && ward && parts.length >= 3)
    return { province, ward, street: parts.slice(0, -2).join(', ') }
  return { province: '', ward: '', street: '' }
}

function RegionPicker({
  label,
  choices,
  value,
  choose,
  disabled = false,
}: {
  label: string
  choices: string[]
  value: string
  choose: (v: string) => void
  disabled?: boolean
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const menu = useRef<HTMLDivElement>(null)
  const matches = choices.filter((c) => normalize(c).includes(normalize(query)))
  function show() {
    setQuery('')
    setIndex(Math.max(0, choices.indexOf(value)))
    setOpen(true)
  }
  function pick(option: string) {
    choose(option)
    setOpen(false)
  }
  useLayoutEffect(() => {
    const list = menu.current
    const picker = list?.parentElement
    if (!open || !list || !picker) return
    const dialog = picker.closest<HTMLElement>('[role="dialog"]')
    const viewport = window.visualViewport
    const place = () => {
      const frame = dialog?.getBoundingClientRect()
      const field = picker.getBoundingClientRect()
      const top = viewport?.offsetTop ?? 0
      const bottom = top + (viewport?.height ?? window.innerHeight)
      const above = field.top - Math.max(top, frame?.top ?? top) - 12
      const below = Math.min(bottom, frame?.bottom ?? bottom) - field.bottom - 12
      const upwards = below < 215 && above > below
      list.dataset.above = String(upwards)
      list.style.maxHeight = Math.max(0, Math.min(215, upwards ? above : below)) + 'px'
    }
    place()
    dialog?.addEventListener('scroll', place)
    window.addEventListener('resize', place)
    viewport?.addEventListener('resize', place)
    viewport?.addEventListener('scroll', place)
    return () => {
      dialog?.removeEventListener('scroll', place)
      window.removeEventListener('resize', place)
      viewport?.removeEventListener('resize', place)
      viewport?.removeEventListener('scroll', place)
    }
  }, [open])
  useLayoutEffect(() => {
    const list = menu.current
    const item = list?.children[index] as HTMLElement | undefined
    if (!list || !item) return
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight
  }, [open, index, query])
  return (
    <div className="region-picker">
      <label htmlFor={id}>{label}</label>
      <div className="region-control">
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          required
          disabled={disabled}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={id + '-list'}
          aria-activedescendant={open && matches.length ? id + '-' + index : undefined}
          value={open ? query : value}
          placeholder={open ? 'Gõ để tìm…' : 'Chọn ' + label.toLowerCase()}
          onFocus={show}
          onClick={() => {
            if (!open) show()
          }}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            setOpen(true)
            setQuery(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Escape' && open) {
              e.stopPropagation()
              e.preventDefault()
              setOpen(false)
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              if (!open) show()
              else if (matches.length)
                setIndex(
                  (index + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length,
                )
            }
            if (e.key === 'Enter' && open) {
              e.preventDefault()
              if (matches[index]) pick(matches[index])
            }
          }}
        />
        {open ? <Search size={16} /> : <ChevronDown size={16} />}
      </div>
      {open && (
        <div className="region-list" ref={menu} id={id + '-list'} role="listbox" aria-label={label}>
          {matches.map((option, i) => (
            <div
              key={option}
              role="option"
              aria-selected={value === option}
              id={id + '-' + i}
              data-active={index === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(option)}
            >
              {option}
              {value === option && <Check size={16} />}
            </div>
          ))}
          {!matches.length && <div role="status">Không tìm thấy kết quả</div>}
        </div>
      )}
    </div>
  )
}

export function AddressFields({
  detail = '',
  name = 'address',
  useCodes = false,
  saved,
}: {
  detail?: string
  name?: string
  useCodes?: boolean
  saved?: Address
}) {
  const [areas, setAreas] = useState<Areas>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!useCodes || failed) return
    let active = true
    loadAreas().then(
      (data) => {
        if (active) setAreas(data)
      },
      () => {
        if (active) setFailed(true)
      },
    )
    return () => {
      active = false
    }
  }, [useCodes, failed])
  const [location, setLocation] = useState(() => {
    if (!useCodes) return parse(detail)
    return { province: saved?.province ?? '', ward: saved?.ward ?? '', street: detail }
  })
  const { province, ward, street } = location
  const [legacy, setLegacy] = useState(Boolean(!useCodes && detail && !province))
  if (useCodes && !areas)
    return (
      <div className="delivery-fields" role="status">
        {failed ? (
          <>
            Chưa tải được danh mục địa bàn.{' '}
            <button type="button" onClick={() => setFailed(false)}>
              Thử lại
            </button>
          </>
        ) : (
          'Đang tải danh mục địa bàn…'
        )}
      </div>
    )
  if (legacy)
    return (
      <div className="delivery-fields">
        <input type="hidden" name={name} value={detail} />
        <span>{detail}</span>
        <button type="button" onClick={() => setLegacy(false)}>
          Chọn lại địa chỉ
        </button>
      </div>
    )
  return (
    <div className="delivery-fields">
      {useCodes && saved && !saved.ward && (
        <small>
          Địa chỉ cũ chưa có mã hợp lệ. Vui lòng chọn tỉnh/thành, phường/xã và kiểm tra lại phần địa
          chỉ chi tiết.
        </small>
      )}
      <div className="region-pair">
        <RegionPicker
          label="Tỉnh/Thành phố"
          value={province}
          choices={areas ? Object.keys(areas).sort((a, b) => a.localeCompare(b, 'vi')) : provinces}
          choose={(p) => {
            if (p !== province) setLocation({ ...location, province: p, ward: '' })
          }}
        />
        <RegionPicker
          key={province}
          label="Phường/Xã"
          disabled={!province}
          value={ward}
          choices={areas ? Object.keys(areas[province] ?? {}) : wards(province)}
          choose={(w) => setLocation({ ...location, ward: w })}
        />
      </div>
      <label>
        Địa chỉ chi tiết
        <input
          required
          pattern=".*\S.*"
          placeholder="Số nhà, tên đường, thôn…"
          autoComplete="address-line1"
          maxLength={useCodes ? 255 : undefined}
          value={street}
          onChange={(e) => setLocation({ ...location, street: e.target.value })}
        />
      </label>
      {areas && <input type="hidden" name="areaCode" value={areas[province]?.[ward] ?? ''} />}
      <input
        type="hidden"
        name={name}
        value={areas && name === 'detail' ? street.trim() : [street.trim(), ward, province].join(', ')}
      />
    </div>
  )
}
