import { X } from 'lucide-react'

const stickers = {
  hello: { position: '0% 0%', label: 'Xin chào!' },
  thanks: { position: '50% 0%', label: 'Cảm ơn bạn!' },
  on_it: { position: '100% 0%', label: 'Để mình kiểm tra nhé!' },
  great: { position: '0% 100%', label: 'Được bạn nhé!' },
  rally: { position: '50% 100%', label: 'Mình hỗ trợ ngay!' },
  out: { position: '100% 100%', label: 'Mình xin lỗi nhé!' },
  received: { pack: 'follow-up', position: '0% 0%', label: 'Mình nhận được rồi!' },
  wait: { pack: 'follow-up', position: '50% 0%', label: 'Chờ mình một chút nhé!' },
  sent: { pack: 'follow-up', position: '100% 0%', label: 'Mình gửi bạn nè!' },
  welcome_back: { pack: 'follow-up', position: '0% 100%', label: 'Mừng bạn quay lại!' },
  nice_day: { pack: 'follow-up', position: '50% 100%', label: 'Chúc bạn một ngày vui!' },
  see_you: { pack: 'follow-up', position: '100% 100%', label: 'Hẹn gặp lại bạn!' },
} as const

export type StickerId = keyof typeof stickers

export function ChatSticker({ id, thumbnail = false }: { id: StickerId; thumbnail?: boolean }) {
  const sticker = stickers[id]
  if (!sticker) return null
  return (
    <span
      className="chat-sticker"
      data-sticker={id}
      data-thumbnail={thumbnail}
      data-pack={'pack' in sticker ? sticker.pack : undefined}
    >
      <span
        className="chat-sticker-art"
        style={{ backgroundPosition: sticker.position }}
        role={thumbnail ? undefined : 'img'}
        aria-hidden={thumbnail || undefined}
        aria-label={thumbnail ? undefined : sticker.label}
      />
      <span
        className={thumbnail ? 'chat-sticker-caption' : 'chat-sticker-speech'}
        aria-hidden={!thumbnail || undefined}
      >
        {sticker.label}
      </span>
    </span>
  )
}

export function StickerPicker({
  onPick,
  onClose,
}: {
  onPick: (id: StickerId) => void
  onClose: () => void
}) {
  return (
    <section className="chat-sticker-picker" aria-label="Nhãn dán">
      <div className="chat-sticker-picker-heading">
        <strong>Nhãn dán</strong>
        <button type="button" aria-label="Đóng bảng nhãn dán" onClick={onClose}>
          <X size={17} />
        </button>
      </div>
      <div className="chat-sticker-options">
        {(Object.keys(stickers) as StickerId[]).map((id) => (
          <button key={id} type="button" onClick={() => onPick(id)}>
            <ChatSticker id={id} thumbnail />
          </button>
        ))}
      </div>
    </section>
  )
}
