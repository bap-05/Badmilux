import { useRef, useState, type ReactNode } from 'react'
import { ImagePlus, Send, Sticker, X } from 'lucide-react'
import { imageFile } from '../pages/adminData'
import { StickerPicker, type StickerId } from './ChatStickers'
import './ChatComposer.css'

export function ChatComposer({
  admin = false,
  actions,
  disabled = false,
  maxLength,
  send,
  stickers,
}: {
  admin?: boolean
  actions?: ReactNode
  disabled?: boolean
  maxLength?: number
  send: (text: string, image?: string) => boolean
  stickers?: { open: boolean; onToggle: () => void; onSend: (id: StickerId) => boolean }
}) {
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const ready = !busy && !disabled && Boolean(text.trim() || image)

  async function attach(file: File) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      setImage(await imageFile(file))
    } catch {
      setError('Ảnh phải là PNG, JPG hoặc WebP hợp lệ và không quá 5 MB.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="chat-composer"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ready) return
        if (!send(text.trim(), image || undefined)) {
          setError('Không gửi được tin nhắn. Hãy thử ảnh nhỏ hơn hoặc kiểm tra bộ nhớ trình duyệt.')
          return
        }
        setText('')
        setImage('')
        setError('')
        input.current?.focus()
      }}
    >
      {image && (
        <div className="chat-preview">
          <img src={image} alt="Ảnh chờ gửi" />
          <button
            type="button"
            aria-label="Gỡ ảnh"
            disabled={busy}
            onClick={() => {
              setImage('')
              setError('')
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {error && <span role="alert">{error}</span>}
      {busy && <span role="status">Đang xử lý ảnh…</span>}
      <div className="chat-controls">
        <input
          ref={picker}
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void attach(file)
          }}
        />
        <button
          className="chat-attach"
          type="button"
          title="Chọn hoặc dán ảnh vào ô tin nhắn · PNG, JPG, WebP · Tối đa 5 MB"
          aria-label={image ? 'Đổi ảnh' : 'Thêm ảnh'}
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          <ImagePlus size={19} />
          {admin && <span>{image ? 'Đổi ảnh' : 'Ảnh'}</span>}
        </button>
        {stickers && (
          <button
            type="button"
            className="chat-attach"
            title="Nhãn dán"
            aria-label="Nhãn dán"
            aria-expanded={stickers.open}
            onClick={stickers.onToggle}
            disabled={disabled}
          >
            <Sticker size={18} aria-hidden="true" />
          </button>
        )}
        {actions}
        <input
          ref={input}
          type="text"
          aria-label={admin ? 'Nội dung trả lời' : 'Tin nhắn'}
          placeholder={admin ? 'Viết phản hồi…' : 'Nhập lời nhắn…'}
          value={text}
          maxLength={maxLength}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const { files, items } = e.clipboardData
            const file =
              Array.from(files).find((entry) => entry.type.startsWith('image/')) ??
              Array.from(items)
                .find((entry) => entry.kind === 'file' && entry.type.startsWith('image/'))
                ?.getAsFile()
            if (!file) return
            e.preventDefault()
            void attach(file)
          }}
        />
        <button type="submit" disabled={!ready} aria-label={admin ? 'Gửi' : 'Gửi tin nhắn'}>
          <Send size={17} />
          {admin && <span>Gửi</span>}
        </button>
      </div>
      {stickers?.open && (
        <StickerPicker
          onClose={stickers.onToggle}
          onPick={(id) => {
            if (!disabled && stickers.onSend(id)) stickers.onToggle()
          }}
        />
      )}
    </form>
  )
}
