import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronLeft, ChevronRight, PackageOpen, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useShop } from '../stores/shop'

export function Button({
  className = '',
  variant = 'primary',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'lime'
}) {
  return <button className={`btn btn-${variant} ${className}`} {...props} />
}
export function Input({
  label,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId()
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} {...props} />
    </label>
  )
}
export function Select({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  const id = useId()
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <select id={id} aria-label={label} {...props}>
        {children}
      </select>
    </label>
  )
}
export function Badge({ children, tone = '' }: { children: ReactNode; tone?: string }) {
  return <span className={`badge ${tone}`}>{children}</span>
}
export function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav className="breadcrumb" aria-label="Đường dẫn">
      <Link to="/">Trang chủ</Link>
      {items.map((item, i) => (
        <span key={i}>
          <ChevronRight size={13} />
          {item.to ? (
            <Link to={item.to}>{item.label}</Link>
          ) : (
            <span aria-current="page">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}
export function Tabs({
  options,
  value,
  onChange,
}: {
  options: string[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="tabs" aria-label="Bộ lọc nội dung">
      {options.map((option) => (
        <button
          aria-pressed={value === option}
          className={value === option ? 'active' : ''}
          key={option}
          onClick={() => onChange(option)}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
export function Pagination({
  page,
  total,
  onChange,
}: {
  page: number
  total: number
  onChange: (value: number) => void
}) {
  return total > 1 ? (
    <nav className="pagination" aria-label="Phân trang">
      <button
        className="icon-btn"
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
        aria-label="Trang trước"
      >
        <ChevronLeft size={18} />
      </button>
      {Array.from({ length: total }, (_, index) => (
        <button
          key={index}
          className={`icon-btn ${page === index + 1 ? 'selected' : ''}`}
          aria-current={page === index + 1 ? 'page' : undefined}
          onClick={() => onChange(index + 1)}
        >
          {index + 1}
        </button>
      ))}
      <button
        className="icon-btn"
        disabled={page === total}
        onClick={() => onChange(page + 1)}
        aria-label="Trang sau"
      >
        <ChevronRight size={18} />
      </button>
    </nav>
  ) : null
}
export function Skeleton() {
  return (
    <div className="skeleton-grid" role="status" aria-label="Đang tải giao diện">
      {[1, 2, 3, 4].map((i) => (
        <div className="skeleton" key={i} />
      ))}
    </div>
  )
}
export function EmptyState({
  title,
  description = 'Khám phá bộ sưu tập và tìm người đồng đội mới của bạn.',
  action = 'Khám phá sản phẩm',
  to = '/san-pham',
}: {
  title: string
  description?: string
  action?: string
  to?: string
}) {
  return (
    <div className="empty-state">
      <PackageOpen size={48} strokeWidth={1} />
      <h2>{title}</h2>
      <p>{description}</p>
      <Link className="btn btn-primary" to={to}>
        {action}
      </Link>
    </div>
  )
}
export function Reveal({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const reducedMotion = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reducedMotion ? false : { opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: reducedMotion ? 0 : 0.5, delay: reducedMotion ? 0 : delay }}
    >
      {children}
    </motion.div>
  )
}
export function Overlay({
  open,
  onClose,
  title,
  children,
  drawer = false,
  className = '',
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  drawer?: boolean
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  const id = useId()
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = setTimeout(() => {
      // Opening animation must not steal focus from a field the customer already picked.
      if (!ref.current?.contains(document.activeElement))
        ref.current?.querySelector<HTMLElement>('button, input, a, select')?.focus()
    }, 40)
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current()
      if (event.key === 'Tab') {
        const elements = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled), select, textarea, [tabindex="0"]',
        )
        if (!elements?.length) return
        const first = elements[0],
          last = elements[elements.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        }
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', handler)
    return () => {
      clearTimeout(timer)
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handler)
      previous?.focus()
    }
  }, [open])
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="overlay-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={id}
            className={`${drawer ? 'drawer' : 'modal'} ${className}`}
            initial={drawer ? { x: '100%' } : { y: 25, scale: 0.98 }}
            animate={{ x: 0, y: 0, scale: 1 }}
            exit={drawer ? { x: '100%' } : { y: 25, opacity: 0 }}
            transition={{ duration: 0.23 }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="overlay-heading">
              <h2 id={id}>{title}</h2>
              <button className="icon-btn" aria-label="Đóng" onClick={onClose}>
                <X size={22} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
export const Modal = Overlay
export function Drawer(props: Omit<Parameters<typeof Overlay>[0], 'drawer'>) {
  return <Overlay {...props} drawer />
}
export function Dropdown({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="dropdown">
      <summary>{label}</summary>
      <div>{children}</div>
    </details>
  )
}
export function Toast() {
  const toast = useShop((state) => state.toast)
  return (
    <div className="toast-region" aria-live="polite">
      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 10, opacity: 0 }}
          >
            <Check size={18} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
export function DataTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
export function SectionHeading({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string
  title: string
  children?: ReactNode
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  )
}
