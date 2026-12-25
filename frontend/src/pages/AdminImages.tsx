import { useState } from 'react'
import { Upload, CloudUpload, X } from 'lucide-react'
import { imageFile } from './adminData'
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
  suggestions = [],
  single = false,
}: {
  items: string[]
  change: (next: string[]) => void
  busy: boolean
  wait: (v: boolean) => void
  suggestions?: string[]
  single?: boolean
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
    if (busy) return
    if (!main && items.length + (files?.length || 1) > 6)
      return say('Tối đa 6 ảnh. Hãy xóa bớt trước khi thêm.')
    wait(true)
    try {
      let added: string[]
      if (files)
        added =
          !main && ready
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
  if (single)
    return (
      <div className="brand-picker">
        <strong>Ảnh thương hiệu</strong>
        {items[0] && (
          <>
            <AdminImage src={items[0]} alt="Logo thương hiệu" />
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
      <div className="media-strip">
        {items.map((src, i) => (
          <div key={src}>
            <button
              type="button"
              disabled={busy}
              aria-pressed={current === src}
              onClick={() => view(src)}
            >
              <AdminImage src={src} alt={'Xem ảnh ' + (i + 1)} />
            </button>
            <button
              type="button"
              disabled={busy}
              aria-label={'Xóa ảnh ' + (i + 1)}
              onClick={() => change(items.filter((x) => x !== src))}
            >
              <X />
            </button>
          </div>
        ))}
      </div>
      <div className="linebar">
        <small>{items.length}/6 ảnh · Ảnh đầu là bìa</small>
        {current && current !== items[0] && (
          <button
            disabled={busy}
            type="button"
            onClick={() => change([current, ...items.filter((x) => x !== current)])}
          >
            Đặt làm ảnh bìa
          </button>
        )}
      </div>
      <div className="media-inputs">
        <label>
          <Upload size={18} />
          Chọn ảnh chính
          <input
            type="file"
            aria-label="Chọn ảnh chính"
            disabled={busy}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void add([f], true)
              e.target.value = ''
            }}
          />
          <small>Ảnh bìa · PNG, JPG, WebP · 5 MB</small>
        </label>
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
            if (!items.length) return say('Chọn ảnh chính trước.')
            if (files.length) void add(files)
          }}
        >
          <CloudUpload size={18} />
          Ảnh phụ · {Math.max(0, items.length - 1)}/5
          <input
            type="file"
            aria-label="Ảnh phụ"
            multiple
            disabled={busy || !items.length || items.length >= 6}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const files = Array.from(e.target.files || [])
              if (files.length) void add(files)
              e.target.value = ''
            }}
          />
          <small>
            {!items.length ? 'Chọn ảnh chính trước. ' : ''}Kéo thả hoặc chọn ảnh ·{' '}
            {ready ? 'Tự tải lên Cloudinary' : 'Lưu thử trên trình duyệt'}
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
          Không nhập API secret. Sau khi cấu hình, ảnh phụ tự tải lên khi chọn hoặc kéo thả. Gỡ ảnh
          khỏi danh sách không xóa tệp trên Cloudinary.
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
      {suggestions.length > 0 && (
        <>
          <small>Chọn thêm từ ảnh sản phẩm</small>
          <div className="media-strip">
            {suggestions.map((src, i) => (
              <button
                type="button"
                key={src}
                disabled={busy || items.includes(src) || items.length >= 6}
                onClick={() => {
                  change([...items, src])
                  view(src)
                }}
              >
                <AdminImage src={src} alt={'Ảnh sản phẩm ' + (i + 1)} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
