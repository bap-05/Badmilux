import { useState, useRef } from 'react'
import { Images, Check, ChevronLeft, ChevronRight, CloudUpload, X } from 'lucide-react'
import './AdminGallery.css'
import type { AdminRow } from '../mocks/admin'
import { imageFile, imageGroups, galleryOf, productCover } from './adminData'
import { database, prefix, LookImage as AdminImage } from '../components/LookImage'
export { AdminImage }
const cloudKey = 'badmilux-admin-cloudinary'
type Config = { cloud: string; preset: string }
function readConfig(): Config {
  return (
    JSON.parse(localStorage.getItem(cloudKey) || 'null') || {
      cloud: import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '',
      preset: import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '',
    }
  )
}
async function upload(file: File, config: Config) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5242880)
    throw Error('Ảnh phải là PNG, JPG hoặc WebP dưới 5 MB.')
  const body = new FormData()
  body.append('file', file)
  body.append('upload_preset', config.preset)
  const response = await fetch(
    'https://api.cloudinary.com/v1_1/' + encodeURIComponent(config.cloud) + '/image/upload',
    { method: 'POST', body, signal: AbortSignal.timeout(60000) },
  )
  const result = await response.json()
  if (!response.ok || !result.secure_url?.startsWith('https://'))
    throw Error(result.error?.message || 'Không nhận được URL ảnh.')
  return result.secure_url as string
}
async function storeFiles(files: File[]) {
  const values = await Promise.all(files.map(imageFile)),
    keys = values.map(() => prefix + crypto.randomUUID())
  const db = await database()
  try {
    return await new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction('photos', 'readwrite')
      tx.oncomplete = () => resolve(keys)
      tx.onabort = () => reject(tx.error)
      values.forEach((value, i) => tx.objectStore('photos').put(value, keys[i]))
    })
  } finally {
    db.close()
  }
}
export function ImageEditor({
  items,
  change,
  busy,
  wait,

  single = false,
  remote = false,
}: {
  items: string[]
  change: (next: string[]) => void
  busy: boolean
  wait: (v: boolean) => void

  single?: boolean
  remote?: boolean
}) {
  const [url, input] = useState(''),
    [error, say] = useState(''),
    [preview, view] = useState('')
  const [config, configure] = useState(readConfig)
  const [cloud, setCloud] = useState(config.cloud),
    [preset, setPreset] = useState(config.preset)
  const ready = !!config.cloud && !!config.preset
  const current = items.includes(preview) ? preview : items[0]
  async function add(files?: File[], main = false) {
    say('')
    if (remote && files && !main && !ready)
      return say('Cấu hình Cloudinary hoặc thêm ảnh bằng liên kết HTTPS.')
    if (busy) return
    if (!main && items.length + (files?.length || 1) > 4)
      return say('Tối đa 4 ảnh. Hãy xóa bớt trước khi thêm.')
    wait(true)
    try {
      let added: string[]
      if (files)
        added =
          main && remote
            ? [await imageFile(files[0])]
            : !main && ready
              ? await Promise.all(files.map((f) => upload(f, config)))
              : await storeFiles(files)
      else {
        const link = url.trim()
        if (!/^https:\/\/\S+$/i.test(link) || items.includes(link))
          return say('Nhập một liên kết HTTPS mới.')
        const img = new Image()
        img.referrerPolicy = 'no-referrer'
        img.src = link
        await Promise.race([img.decode(), new Promise((_, reject) => setTimeout(reject, 10000))])
        added = [link]
        input('')
      }
      change(main ? [...added, ...items.slice(1)] : [...items, ...added])
      view(added[0])
    } catch (err) {
      if (files && ready && !main)
        return say(err instanceof Error ? err.message : 'Không tải được ảnh lên Cloudinary.')
      say(
        files
          ? 'Chọn PNG, JPG hoặc WebP dưới 5 MB. Kiểm tra dung lượng trình duyệt.'
          : 'Không tải được ảnh. Kiểm tra liên kết trực tiếp và quyền truy cập.',
      )
    } finally {
      wait(false)
    }
  }
  function move(from: number, to: number) {
    if (busy || from === to || from < 0 || to < 0 || to >= items.length) return
    const next = [...items]
    next.splice(to, 0, ...next.splice(from, 1))
    change(next)
    say('')
  }
  if (single)
    return (
      <div className="brand-picker">
        <strong>Ảnh thương hiệu</strong>
        {remote && (
          <label>
            Liên kết logo HTTPS
            <input
              type="url"
              pattern="https://.*"
              maxLength={500}
              disabled={busy}
              value={items[0]?.startsWith('data:') ? '' : items[0] || ''}
              onChange={(e) => change(e.target.value ? [e.target.value] : [])}
              placeholder="https://…"
            />
          </label>
        )}
        {items[0] && (
          <>
            {(!remote || /^(https:\/\/|data:image\/webp;base64,)/.test(items[0])) && (
              <AdminImage src={items[0]} alt="Logo thương hiệu" />
            )}
            <button type="button" disabled={busy} onClick={() => change([])}>
              Gỡ ảnh
            </button>
          </>
        )}
        <input
          aria-label="Chọn ảnh thương hiệu"
          type="file"
          disabled={busy}
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void add([f], true)
            e.target.value = ''
          }}
        />
        {error && <small role="alert">{error}</small>}
      </div>
    )
  return (
    <div className="media-editor">
      <div className="media-preview">
        {current ? <AdminImage src={current} alt="Ảnh xem trước" /> : 'Chưa có ảnh'}
      </div>
      <div className="linebar">
        <strong>Thứ tự ảnh · {items.length}/4</strong>
        <small>Kéo ảnh hoặc dùng mũi tên</small>
      </div>
      <div className="sku-pics">
        {items.map((src, i) => (
          <div
            key={src + i}
            draggable={!busy}
            onDragStart={(e) => e.dataTransfer.setData('application/x-gallery-index', String(i))}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const from = e.dataTransfer.getData('application/x-gallery-index')
              if (from) move(Number(from), i)
            }}
          >
            <button type="button" aria-pressed={current === src} onClick={() => view(src)}>
              <AdminImage src={src} alt={'Xem ảnh ' + (i + 1)} draggable={false} />
              <b>{i + 1}</b>
            </button>
            <nav>
              <button
                type="button"
                disabled={busy || !i}
                aria-label={'Dời trái ảnh ' + (i + 1)}
                onClick={() => move(i, i - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                disabled={busy}
                aria-label={'Xóa ảnh ' + (i + 1)}
                onClick={() => {
                  change(items.filter((_, j) => i !== j))
                  say('')
                }}
              >
                <X />
              </button>
              <button
                type="button"
                disabled={busy || i === items.length - 1}
                aria-label={'Dời phải ảnh ' + (i + 1)}
                onClick={() => move(i, i + 1)}
              >
                <ChevronRight />
              </button>
            </nav>
          </div>
        ))}
      </div>
      <div className="media-inputs" style={{ gridTemplateColumns: '1fr' }}>
        <label
          className="extra-drop"
          onDragOver={(e) => {
            e.preventDefault()
            e.currentTarget.dataset.over = 'true'
          }}
          onDragLeave={(e) => delete e.currentTarget.dataset.over}
          onDrop={(e) => {
            e.preventDefault()
            delete e.currentTarget.dataset.over
            const files = Array.from(e.dataTransfer.files)

            if (files.length) void add(files)
          }}
        >
          <CloudUpload size={18} />
          {items.length >= 4 ? 'Đã đủ 4 ảnh' : 'Thêm ảnh biến thể'}
          <input
            type="file"
            aria-label="Chọn ảnh biến thể"
            multiple
            disabled={busy || items.length >= 4}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const files = Array.from(e.target.files || [])
              if (files.length) void add(files)
              e.target.value = ''
            }}
          />
          <small>
            Kéo thả hoặc chọn ảnh ·{' '}
            {ready
              ? 'Tự tải lên Cloudinary'
              : remote
                ? 'Cần cấu hình Cloudinary hoặc dùng liên kết HTTPS'
                : 'Lưu thử trên trình duyệt'}
          </small>
        </label>
      </div>
      <details className="cloud-settings">
        <summary>Thêm bằng liên kết</summary>
        <input
          aria-label="Liên kết ảnh"
          type="text"
          placeholder="https://res.cloudinary.com/…"
          value={url}
          disabled={busy}
          onChange={(e) => input(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void add()
            }
          }}
        />
        <button type="button" disabled={busy || !url.trim()} onClick={() => void add()}>
          Thêm link
        </button>
      </details>
      <details className="cloud-settings">
        <summary>Cấu hình Cloudinary</summary>
        <label>
          Cloud name
          <input value={cloud} onChange={(e) => setCloud(e.target.value)} />
        </label>
        <label>
          Unsigned upload preset
          <input value={preset} onChange={(e) => setPreset(e.target.value)} />
        </label>
        <p>
          Không nhập API secret. Sau khi cấu hình, ảnh biến thể tự tải lên khi chọn hoặc kéo thả. Gỡ
          ảnh khỏi danh sách không xóa tệp trên Cloudinary.
        </p>
        <button
          type="button"
          disabled={busy || !cloud.trim() || !preset.trim()}
          onClick={(e) => {
            const c = { cloud: cloud.trim(), preset: preset.trim() }
            localStorage.setItem(cloudKey, JSON.stringify(c))
            configure(c)
            e.currentTarget.closest('details')?.removeAttribute('open')
          }}
        >
          Lưu cấu hình
        </button>
      </details>
      {busy && <p>Đang kiểm tra ảnh…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

type Cover = ReturnType<typeof productCover>
export function CoverPicker({
  row,
  value,
  change,
}: {
  row: AdminRow
  value: Cover
  change: (cover: Cover) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const groups = imageGroups(row).filter((v) => galleryOf(v).length)
  const cover = productCover({ ...row, ...value })
  const [pending, select] = useState(cover)
  const selected = groups.find((v) => v.id === pending.coverVariant)
  const position = selected ? galleryOf(selected).indexOf(pending.coverUrl) : -1
  return (
    <div className="media-editor">
      <div className="media-preview">
        {cover.coverUrl ? (
          <AdminImage src={cover.coverUrl} alt="Ảnh đại diện sản phẩm" />
        ) : (
          'Thêm ảnh trong phần biến thể'
        )}
      </div>
      <button
        type="button"
        className="cover-trigger"
        disabled={!groups.length}
        onClick={() => {
          select(cover)
          dialog.current?.showModal()
        }}
      >
        <Images size={18} /> Chọn ảnh đại diện
      </button>
      <dialog ref={dialog} className="cover-pick" aria-label="Chọn ảnh đại diện">
        <div className="linebar">
          <h2>Chọn ảnh đại diện</h2>
          <span className="grow" />
          <button type="button" aria-label="Đóng" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <div className="cover-options">
          {groups.map((v) => (
            <section key={v.id}>
              <strong>
                {v.attrs.join(' · ')} · {v.sku}
              </strong>
              <div className="sku-pics">
                {galleryOf(v).map((src, i) => {
                  const active = pending.coverVariant === v.id && pending.coverUrl === src
                  return (
                    <button
                      key={src + i}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        select({ coverVariant: v.id, coverUrl: src })
                      }}
                    >
                      <AdminImage src={src} alt={v.sku + ' ảnh ' + (i + 1)} />
                      {active && <b>✓</b>}
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
        <div className="cover-actions">
          <small aria-live="polite">
            {selected && position >= 0 && selected.sku + ' · Ảnh ' + (position + 1)}
          </small>
          <button type="button" onClick={() => dialog.current?.close()}>
            Hủy
          </button>
          <button
            className="solid"
            type="button"
            disabled={position < 0}
            onClick={() => {
              change(pending)
              dialog.current?.close()
            }}
          >
            <Check size={16} />
            Xác nhận
          </button>
        </div>
      </dialog>
    </div>
  )
}
