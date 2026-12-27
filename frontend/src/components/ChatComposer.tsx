import { useRef, useState } from 'react'
import { ImagePlus, Send, X } from 'lucide-react'
import { imageFile } from '../pages/adminData'
import './ChatComposer.css'

export function ChatComposer({
  admin = false,
  send,
}: {
  admin?: boolean
  send: (text: string, image?: string) => boolean
}) {
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const ready = !busy && Boolean(text.trim() || image)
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
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            setBusy(true)
            setError('')
            try {
              setImage(await imageFile(file))
            } catch {
              setError('Chọn ảnh PNG, JPG hoặc WebP hợp lệ, tối đa 5 MB.')
            } finally {
              setBusy(false)
            }
          }}
        />
        <button
          className="chat-attach"
          type="button"
          title="Chọn ảnh · PNG, JPG, WebP · Tối đa 5 MB"
          aria-label={image ? 'Đổi ảnh' : 'Thêm ảnh'}
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          <ImagePlus size={19} />
          {admin && <span>{image ? 'Đổi ảnh' : 'Ảnh'}</span>}
        </button>
        <input
          ref={input}
          type="text"
          aria-label={admin ? 'Nội dung trả lời' : 'Tin nhắn'}
          placeholder={admin ? 'Viết phản hồi…' : 'Nhập lời nhắn…'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={!ready} aria-label={admin ? 'Gửi' : 'Gửi tin nhắn'}>
          <Send size={17} />
          {admin && <span>Gửi</span>}
        </button>
      </div>
    </form>
  )
}
