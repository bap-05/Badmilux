import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import './OrderFilters.css'

export function OrderFilters({
  active,
  options,
  filter,
}: {
  active: string
  options: { value: string; label: string; count?: number }[]
  filter: (status: string) => void
}) {
  const counts = options.map((o) => o.count).join(',')
  const strip = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  useLayoutEffect(() => {
    const list = strip.current
    if (!list) return
    const update = () => {
      setEdges({
        left: list.scrollLeft > 1,
        right: list.scrollLeft + list.clientWidth < list.scrollWidth - 1,
      })
    }
    const reveal = () => {
      const selected = list.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
      if (!selected) return
      if (selected.offsetLeft < list.scrollLeft) list.scrollLeft = selected.offsetLeft
      else if (selected.offsetLeft + selected.offsetWidth > list.scrollLeft + list.clientWidth)
        list.scrollLeft = selected.offsetLeft + selected.offsetWidth - list.clientWidth
      update()
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(list)
    list.addEventListener('scroll', update)
    reveal()
    return () => {
      observer.disconnect()
      list.removeEventListener('scroll', update)
    }
  }, [active, counts])

  return (
    <div className="order-filters" role="group" aria-label="Lọc theo trạng thái đơn hàng">
      <button
        type="button"
        className="order-scroll"
        disabled={!edges.left}
        aria-label="Xem trạng thái trước"
        onClick={() => strip.current?.scrollBy({ left: -260 })}
      >
        <ChevronLeft size={18} />
      </button>
      <div className="order-filter-strip" ref={strip}>
        {options.map(({ value: status, label, count = 0 }) => {
          return (
            <button
              type="button"
              key={status}
              data-order-status={status || undefined}
              aria-pressed={active === status}
              onClick={() => filter(status)}
            >
              {label}
              {count > 0 && <span>{count}</span>}
            </button>
          )
        })}
      </div>
      <button
        type="button"
        className="order-scroll"
        disabled={!edges.right}
        aria-label="Xem trạng thái tiếp theo"
        onClick={() => strip.current?.scrollBy({ left: 260 })}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  )
}
