import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowDown,
  ArrowLeft,
  CheckCheck,
  Ellipsis,
  Inbox,
  MessageCircle,
  PackagePlus,
  Search,
  Trash2,
} from 'lucide-react'
import companionLogo from '../assets/badmilux-circle.svg'
import { ChatComposer } from '../components/ChatComposer'
import { ChatCards, ChatComparison, StaffChatProductPicker } from '../components/ChatProducts'
import { ChatSticker } from '../components/ChatStickers'
import { Button, Modal } from '../components/ui'
import { useShop } from '../stores/shop'
import { fetchCatalog } from '../services/catalog'
import {
  chatError,
  claimChat,
  chatImageUrl,
  fetchThread,
  removeChat,
  removeChatMessage,
  useChatInbox,
  useChatSender,
  useReadChat,
  useThread,
  type ChatMessage,
  type InboxEntry,
} from '../services/chat'
import '../components/ShopChat.css'
import './AdminShopChat.css'

const timeFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' })
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full' })
const shortDate = new Intl.DateTimeFormat('vi-VN', { month: 'numeric', day: 'numeric' })

function Avatar({ entry, presence = true }: { entry: InboxEntry; presence?: boolean }) {
  const [broken, setBroken] = useState(false)
  return (
    <span className="inbox-avatar">
      {entry.avatar && !broken ? (
        <img src={entry.avatar} alt="" onError={() => setBroken(true)} />
      ) : (
        entry.name
          .trim()
          .split(/\s+/)
          .slice(-2)
          .map((part) => [...part][0])
          .join('')
      )}
      {presence && (
        <i
          className="chat-presence-dot"
          data-online={entry.online}
          title={entry.online ? 'Trực tuyến' : 'Ngoại tuyến'}
        />
      )}
    </span>
  )
}

export function ConversationsPage() {
  const { userId, permission } = useShop()
  const enabled = permission === 'ADMIN'
  const [params, navigate] = useSearchParams()
  const [search, setSearch] = useState('')
  const [onlyUnread, setOnlyUnread] = useState(false)
  const inbox = useChatInbox(userId, enabled)
  const rows = inbox.data ?? []
  const requested = params.get('id')
  const selected = requested ? rows.find((item) => String(item.id) === requested) : rows[0]
  const unreadThreads = rows.filter((row) => row.unread > 0).length
  const shown = rows.filter(
    (row) =>
      (!onlyUnread || row.unread > 0) &&
      row.name.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')),
  )

  if (!enabled) return <p>Tin nhắn dành cho tài khoản quản trị.</p>
  return (
    <>
      <div className="admin-page-heading inbox-page-heading">
        <span className="inbox-heading-icon">
          <Inbox size={22} aria-hidden="true" />
        </span>
        <h1>Tin nhắn</h1>
      </div>
      <div className="shop-inbox" data-thread-open={!!requested && !!selected}>
        <aside className="shop-inbox-list" aria-label="Danh sách hội thoại">
          <label className="inbox-search">
            <Search size={17} aria-hidden="true" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Tìm khách hàng"
              placeholder="Tìm khách hàng"
            />
          </label>
          <div className="inbox-filters" aria-label="Lọc hội thoại">
            <button type="button" aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>
              Tất cả
            </button>
            <button type="button" aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>
              Chưa đọc
              {unreadThreads > 0 && <span className="inbox-filter-count">{unreadThreads}</span>}
            </button>
          </div>
          <div className="inbox-rows">
            {inbox.isError && (
              <button className="inbox-note" type="button" onClick={() => void inbox.refetch()}>
                Chưa tải được hội thoại · Thử lại
              </button>
            )}
            {!shown.length && !inbox.isError && (
              <p className="inbox-note">
                {inbox.isPending
                  ? 'Đang tải hội thoại…'
                  : search || onlyUnread
                    ? 'Không có hội thoại phù hợp.'
                    : 'Chưa có hội thoại.'}
              </p>
            )}
            {shown.map((entry) => {
              const time = entry.sent_at ? new Date(entry.sent_at) : undefined
              return (
                <button
                  key={entry.id}
                  type="button"
                  className="inbox-row"
                  aria-current={selected?.id === entry.id}
                  data-unread={entry.unread > 0}
                  onClick={() => navigate({ id: String(entry.id) })}
                >
                  <Avatar entry={entry} />
                  <span className="inbox-row-content">
                    <strong>{entry.name}</strong>
                    <span>
                      {entry.preview_sender === 'ADMIN'
                        ? 'Shop: '
                        : entry.preview_sender === 'AI'
                          ? 'Trợ lý: '
                          : ''}
                      {entry.preview ||
                        (entry.preview_sticker
                          ? 'Nhãn dán'
                          : entry.preview_product || 'Tệp đính kèm')}
                    </span>
                  </span>
                  <span className="inbox-row-meta">
                    {time && (
                      <time dateTime={entry.sent_at!}>
                        {time.toDateString() === new Date().toDateString()
                          ? timeFormat.format(time)
                          : shortDate.format(time)}
                      </time>
                    )}
                    {entry.unread > 0 && (
                      <span className="inbox-unread" aria-label={entry.unread + ' tin chưa đọc'}>
                        {entry.unread}
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </aside>
        {selected && userId ? (
          <StaffThread
            key={selected.id}
            accountId={userId}
            entry={selected}
            contextId={Number(params.get('message')) || undefined}
            goBack={() => navigate({})}
          />
        ) : (
          <section className="inbox-empty">
            <MessageCircle size={34} aria-hidden="true" />
            <p>
              {inbox.isPending
                ? 'Đang tải hội thoại…'
                : requested
                  ? 'Hội thoại không còn trong hộp thư của bạn hoặc đã được quản trị viên khác tiếp nhận.'
                  : 'Chọn hội thoại để nhắn với khách.'}
            </p>
          </section>
        )}
      </div>
    </>
  )
}

function StaffThread({
  accountId,
  entry,
  contextId,
  goBack,
}: {
  accountId: string
  entry: InboxEntry
  contextId?: number
  goBack: () => void
}) {
  const threadId = entry.id
  const cache = useQueryClient()
  const query = useThread(accountId, true, threadId)
  const thread = query.data
  const { pending, send, sendSticker, error, retry } = useChatSender(accountId, threadId)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [confirm, setConfirm] = useState<number | 'thread' | null>(null)
  const [menu, setMenu] = useState(false)
  const [picker, setPicker] = useState<'product' | 'sticker' | null>(null)
  const catalog = useQuery({
    queryKey: ['shop-chat-catalog'],
    queryFn: ({ signal }) => fetchCatalog(signal),
    enabled: picker === 'product',
  })
  const [older, setOlder] = useState<ChatMessage[]>([])
  const [hasMore, setHasMore] = useState<boolean>()
  const [awayFromLatest, setAwayFromLatest] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const highlight = useRef<HTMLElement>(null)
  const focused = useRef<number | undefined>(undefined)
  const scrolled = useRef(false)
  const nearLatest = useRef(true)
  const current = thread?.messages ?? []
  const handoffContext = current.filter((item) => item.handoff_confirmed).at(-1)?.context_message_id
  const target = contextId ?? handoffContext
  const ids = new Set(current.map((item) => item.id))
  const messages = [...older.filter((item) => !ids.has(item.id)), ...current]
  useReadChat(thread, 'KHACH')
  useLayoutEffect(() => {
    const pane = log.current
    if (!pane || !thread) return
    if (highlight.current && contextId === target && focused.current !== target) {
      pane.scrollTop +=
        highlight.current.getBoundingClientRect().top - pane.getBoundingClientRect().top - 16
      focused.current = contextId
    } else if (!scrolled.current || nearLatest.current || pending) {
      pane.scrollTop = pane.scrollHeight
    }
    scrolled.current = true
  }, [contextId, target, current.at(-1)?.id, pending, !!thread])

  function trackScroll() {
    const pane = log.current
    if (!pane) return
    nearLatest.current = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 64
    setAwayFromLatest(!nearLatest.current)
  }

  async function remove() {
    if (confirm === null || busy) return
    setBusy(true)
    setActionError('')
    try {
      if (confirm === 'thread') {
        await removeChat(threadId)
        cache.setQueryData<InboxEntry[]>(['shop-chat', accountId, 'inbox'], (rows) =>
          rows?.filter((row) => row.id !== threadId),
        )
        cache.removeQueries({ queryKey: ['shop-chat', accountId, 'thread', threadId], exact: true })
        goBack()
      } else {
        await removeChatMessage(threadId, confirm)
        setOlder((items) => items.filter((item) => item.id !== confirm))
      }
      setConfirm(null)
      await cache.invalidateQueries({ queryKey: ['shop-chat', accountId] })
    } catch (reason) {
      setActionError(chatError(reason))
    } finally {
      setBusy(false)
    }
  }

  function loadEarlier() {
    const before = messages[0]?.id
    if (!before) return
    setBusy(true)
    const height = log.current?.scrollHeight ?? 0
    void fetchThread(threadId, before)
      .then((page) => {
        if (!page) return
        setOlder((items) => [...page.messages, ...items])
        setHasMore(page.has_more)
        requestAnimationFrame(() => {
          if (log.current) log.current.scrollTop += log.current.scrollHeight - height
        })
      })
      .catch((reason) => setActionError(chatError(reason)))
      .finally(() => setBusy(false))
  }

  return (
    <section className="inbox-thread" aria-label={'Tin nhắn với ' + entry.name}>
      <header className="inbox-thread-header">
        <button
          type="button"
          className="inbox-icon inbox-back"
          aria-label="Về danh sách hội thoại"
          onClick={goBack}
        >
          <ArrowLeft size={20} />
        </button>
        <Avatar entry={entry} />
        <div>
          <h2>{entry.name}</h2>
          <small className="inbox-contact-status" data-online={entry.online}>
            {entry.online ? 'Đang trực tuyến' : 'Đang ngoại tuyến'}
          </small>
        </div>
        <div
          className="inbox-thread-actions"
          onKeyDown={(event) => {
            if (event.key === 'Escape') setMenu(false)
          }}
        >
          <button
            type="button"
            className="inbox-icon"
            aria-label="Tùy chọn hội thoại"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Ellipsis size={22} />
          </button>
          {menu && (
            <button
              type="button"
              className="inbox-remove-thread"
              disabled={busy || !!pending}
              onClick={() => {
                setMenu(false)
                setActionError('')
                setConfirm('thread')
              }}
            >
              <Trash2 size={16} /> Xóa cuộc trò chuyện
            </button>
          )}
        </div>
      </header>
      <div className="inbox-log-frame">
        <div ref={log} className="inbox-log" aria-live="polite" onScroll={trackScroll}>
          {(hasMore ?? thread?.has_more) && (
            <button type="button" className="chat-past" onClick={loadEarlier} disabled={busy}>
              Xem tin cũ
            </button>
          )}
          {query.isPending && <p className="inbox-note">Đang tải tin nhắn…</p>}
          {query.isError && (
            <p className="inbox-note" role="alert">
              {chatError(query.error)}
            </p>
          )}
          {thread && !messages.length && (
            <p className="inbox-note">Hội thoại chưa có tin nhắn hiển thị.</p>
          )}
          {messages.map((item, index) => {
            const sent = new Date(item.sent_at)
            const day = dateFormat.format(sent)
            const previous = messages[index - 1]
            const newDay = !previous || dateFormat.format(new Date(previous.sent_at)) !== day
            const grouped =
              !newDay &&
              previous.sender === item.sender &&
              !previous.handoff_confirmed &&
              sent.getTime() - new Date(previous.sent_at).getTime() < 120_000
            return (
              <Fragment key={item.id}>
                {newDay && (
                  <div className="inbox-date">
                    <span>
                      {sent.toDateString() === new Date().toDateString() ? 'Hôm nay' : day}
                    </span>
                  </div>
                )}
                <article
                  ref={item.id === target ? highlight : undefined}
                  className="inbox-message"
                  data-sender={item.sender}
                  data-grouped={grouped}
                  data-context={item.id === target}
                  data-handoff={item.handoff_confirmed}
                >
                  {item.sender !== 'ADMIN' && !item.handoff_confirmed && (
                    <div className="inbox-message-avatar" aria-hidden="true">
                      {!grouped &&
                        (item.sender === 'AI' ? (
                          <img src={companionLogo} alt="" />
                        ) : (
                          <Avatar entry={entry} presence={false} />
                        ))}
                    </div>
                  )}
                  <div className={item.sticker ? 'inbox-message-body inbox-message-body-sticker' : 'inbox-message-body'}>
                    {item.id === target && (
                      <strong className="inbox-context">Câu khách gửi cho shop</strong>
                    )}
                    {item.sender === 'AI' && !grouped && !item.handoff_confirmed && (
                      <strong className="inbox-author">Trợ lý Badmilux</strong>
                    )}
                    {item.image && (
                      <img
                        className="inbox-attachment"
                        src={chatImageUrl(item.id)}
                        loading="lazy"
                        alt="Ảnh đính kèm"
                      />
                    )}
                    {item.sticker && <ChatSticker id={item.sticker} />}
                    {item.text && <p>{item.text}</p>}
                    {item.comparison ? (
                      <ChatComparison products={item.products} staff />
                    ) : (
                      <ChatCards products={item.products} staff />
                    )}
                    <small className="inbox-message-time">
                      <time dateTime={item.sent_at}>{timeFormat.format(sent)}</time>
                      {item.sender === 'ADMIN' && item.read && (
                        <span>
                          <CheckCheck size={13} aria-hidden="true" /> Đã xem
                        </span>
                      )}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="inbox-icon inbox-remove-message"
                    title="Xóa tin nhắn phía shop"
                    aria-label={'Xóa tin nhắn lúc ' + timeFormat.format(sent)}
                    disabled={busy || !!pending}
                    onClick={() => {
                      setActionError('')
                      setConfirm(item.id)
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </article>
              </Fragment>
            )
          })}
        </div>
        {awayFromLatest && (
          <button
            type="button"
            className="inbox-latest"
            aria-label="Đến tin nhắn mới nhất"
            title="Đến tin nhắn mới nhất"
            onClick={() => {
              if (log.current) log.current.scrollTop = log.current.scrollHeight
            }}
          >
            <ArrowDown size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      {actionError && confirm === null && (
        <p className="chat-feedback" role="alert">
          {actionError}
        </p>
      )}
      {error && (
        <div className="chat-feedback" role="alert">
          {error}{' '}
          {retry && (
            <button type="button" onClick={retry}>
              Gửi lại tin
            </button>
          )}
        </div>
      )}
      {thread?.status === 'CHO_NHAN_VIEN' && (
        <footer className="inbox-composer">
          <Button disabled={busy} onClick={async () => {
            setBusy(true)
            setActionError('')
            try {
              await claimChat(threadId)
            } catch (err) {
              setActionError(chatError(err))
            } finally {
              await cache.invalidateQueries({ queryKey: ['shop-chat', accountId] })
              setBusy(false)
            }
          }}>Tiếp nhận hội thoại</Button>
        </footer>
      )}
      {thread && thread.status !== 'CHO_NHAN_VIEN' && (
        <footer className="inbox-composer">
          {picker === 'product' && (
            <StaffChatProductPicker
              catalog={catalog.data ?? []}
              loading={catalog.isPending}
              error={catalog.isError ? chatError(catalog.error) : undefined}
              disabled={!!pending || busy || catalog.isFetching}
              onClose={() => setPicker(null)}
              onPick={(sku) => {
                if (send('', undefined, [sku])) setPicker(null)
              }}
            />
          )}
          <ChatComposer
            admin
            send={send}
            disabled={!!pending || busy}
            maxLength={500}
            stickers={{
              open: picker === 'sticker',
              onSend: sendSticker,
              onToggle: () => setPicker(picker === 'sticker' ? null : 'sticker'),
            }}
            actions={
              <button
                type="button"
                className="chat-attach inbox-product-action"
                aria-label="Chọn sản phẩm gửi khách"
                title="Chọn sản phẩm gửi khách"
                aria-expanded={picker === 'product'}
                disabled={!!pending || busy}
                onClick={() => setPicker(picker === 'product' ? null : 'product')}
              >
                <PackagePlus size={18} aria-hidden="true" />
              </button>
            }
          />
        </footer>
      )}
      <Modal
        open={confirm !== null}
        onClose={() => {
          if (!busy) setConfirm(null)
        }}
        title={confirm === 'thread' ? 'Xóa cuộc trò chuyện?' : 'Xóa tin nhắn?'}
      >
        <p>
          {confirm === 'thread'
            ? 'Hội thoại sẽ biến mất khỏi hộp thư của shop. Khi khách nhắn lại, hội thoại sẽ hiện lại với các tin mới.'
            : 'Tin này sẽ biến mất khỏi hộp thư của shop.'}{' '}
          Khách vẫn xem được lịch sử của họ.
        </p>
        {actionError && (
          <p className="chat-feedback" role="alert">
            {actionError}
          </p>
        )}
        <div className="inbox-confirm-actions">
          <Button variant="secondary" disabled={busy} onClick={() => setConfirm(null)}>
            Hủy
          </Button>
          <button
            type="button"
            className="inbox-confirm-delete"
            disabled={busy}
            onClick={() => void remove()}
          >
            Xóa phía shop
          </button>
        </div>
      </Modal>
    </section>
  )
}
