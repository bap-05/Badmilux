import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Crosshair, MessageCircleMore, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import companionLogo from '../assets/badmilux-circle.svg'
import { ChatComposer } from './ChatComposer'
import { ChatSticker } from './ChatStickers'
import { ChatCards, ChatComparison, ChatProductPicker } from './ChatProducts'
import { ChatRacketFinder } from './ChatRacketFinder'
import { Button } from './ui'
import { useShop } from '../stores/shop'
import { useCart } from '../stores/cart'
import { findRackets, type FinderResult, type RacketProfile } from '../services/racketFinder'
import {
  chatError, chatImageUrl, fetchThread, handoffChat, statusText, useChatEvents,
  useChatSender, useReadChat, useShopPresence, useThread, type ChatMessage,
} from '../services/chat'
import './ShopChat.css'

const prompts = [
  'Mới chơi đánh đôi nên chọn vợt nào?',
  'Shop có giày cầu lông size 42 không?',
  'Gợi ý dây cước dưới 300 nghìn',
]
const guestWelcome = [
  'Chào bạn, mình là trợ lý Badmilux! Mình có thể tư vấn đồ cầu lông, xem giá và kiểm tra hàng còn sẵn.',
  'Bạn có thể chọn một câu hỏi gợi ý bên dưới. Cần hỗ trợ về đơn hàng hay muốn hỏi trực tiếp, cứ nhắn shop nhé.',
]
const timeFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' })

function CompanionIcon() {
  return <img className="chat-mark" src={companionLogo} alt="" />
}

function ChatTyping({ text }: { text?: string }) {
  return <div className="chat-turn chat-turn-assistant">
    <CompanionIcon />
    {text ? <div className="chat-bubble" aria-hidden="true"><p>{text}</p></div> : (
      <p className="chat-bubble chat-pending" role="status" aria-label="Đang soạn tin nhắn">
        <span className="chat-typing" aria-hidden="true"><i /><i /><i /></span>
      </p>
    )}
  </div>
}

function ChatWithShopButton({ onClick }: { onClick: () => void }) {
  return <button type="button" className="chat-inline-action" onClick={onClick}>
    <MessageCircleMore size={16} aria-hidden="true" /> Nhắn chủ shop
  </button>
}

export function ChatWidget({ finderRequested, onFinderOpened }: { finderRequested: boolean; onFinderOpened: () => void }) {
  const { demoSignedIn, requestAuth, userId, role } = useShop()
  const [open, setOpen] = useState(false)
  const [showInvitation, setShowInvitation] = useState(() => !sessionStorage.getItem('badmilux-chat-opened'))
  const [older, setOlder] = useState<ChatMessage[]>([])
  const [hasEarlier, setHasEarlier] = useState<boolean>()
  const [picker, setPicker] = useState<'share' | 'compare' | 'sticker' | null>(null)
  const [handoff, setHandoff] = useState<number | 'direct' | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [finderOpen, setFinderOpen] = useState(false)
  const [finderResult, setFinderResult] = useState<FinderResult | null>(null)
  const [finding, setFinding] = useState(false)
  const finderRequest = useRef<AbortController | null>(null)
  const [intro, setIntro] = useState({ message: 0, words: 0 })
  const reducedMotion = useReducedMotion()
  const cache = useQueryClient()
  const cart = useCart()
  const signedIn = demoSignedIn && role === 'customer' && userId !== 'customer-demo'
  const shopOnline = useShopPresence(open)
  const query = useThread(userId, open && signedIn)
  const thread = query.data
  const { pending, error, retry, send, compare, find, sendSticker } = useChatSender(userId)
  useChatEvents(userId, signedIn)
  useReadChat(open ? thread : undefined, 'ADMIN')
  const latest = thread?.messages ?? []
  const latestIds = new Set(latest.map((item) => item.id))
  const messages = [...older.filter((item) => !latestIds.has(item.id)), ...latest]
  const onlyWelcome = !thread?.has_more && latest.length === 2 && latest[0].sender === 'AI' && latest[1].welcome
  const welcomeTexts = signedIn ? (onlyWelcome ? latest.map((message) => message.text) : []) : guestWelcome
  const playingIntro = open && !reducedMotion && !pending && !finderOpen && !finding && !finderResult && intro.message < welcomeTexts.length
  const introWords = welcomeTexts[intro.message]?.split(/\s+/) ?? []
  const wordCount = introWords.length
  const shownMessages = playingIntro && signedIn ? messages.slice(0, intro.message) : messages
  const shownGuestWelcome = playingIntro ? guestWelcome.slice(0, intro.message) : guestWelcome
  const loadingThread = signedIn && query.isPending
  const suggested = [...new Map(
    [...latest.flatMap((item) => item.products), ...(finderResult?.products ?? [])].map((item) => [item.sku, item]),
  ).values()].reverse()
  const canHandoff = !thread || thread.status === 'AI_DANG_HO_TRO' || thread.status === 'DA_DONG'
  const log = useRef<HTMLDivElement>(null)
  const lastReply = useRef<HTMLDivElement>(null)
  const finderReply = useRef<HTMLDivElement>(null)
  const scrolledFinderResult = useRef<FinderResult | null>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)

  const openChat = useCallback(() => {
    setOpen(true)
    setShowInvitation(false)
    sessionStorage.setItem('badmilux-chat-opened', '1')
  }, [])

  const openFinder = useCallback(() => {
    openChat()
    setPicker(null)
    setHandoff(null)
    setNotice('')
    setIntro({ message: guestWelcome.length, words: 0 })
    setFinderOpen(true)
  }, [openChat])

  useEffect(() => {
    if (finderRequested) {
      openFinder()
      onFinderOpened()
    }
  }, [finderRequested, onFinderOpened, openFinder])

  useEffect(() => () => finderRequest.current?.abort(), [])

  useEffect(() => {
    if (!playingIntro) return
    const delay = intro.words === 0 ? 360 : intro.words >= wordCount ? 180 : 45
    const timer = window.setTimeout(() => {
      setIntro((progress) => progress.words >= wordCount
        ? { message: progress.message + 1, words: 0 }
        : { ...progress, words: Math.min(progress.words + 2, wordCount) })
    }, delay)
    return () => window.clearTimeout(timer)
  }, [playingIntro, intro, wordCount])

  useLayoutEffect(() => {
    const pane = log.current
    if (!pane || !open) return
    if (finderResult && finderResult !== scrolledFinderResult.current && finderReply.current && !finderOpen && !finding) {
      scrolledFinderResult.current = finderResult
      pane.scrollTop += finderReply.current.getBoundingClientRect().top - pane.getBoundingClientRect().top - 12
      return
    }
    const reply = lastReply.current
    if (!finderOpen && !finding && !finderResult && !playingIntro && !pending && reply && reply.offsetHeight > pane.clientHeight / 3) {
      pane.scrollTop += reply.getBoundingClientRect().top - pane.getBoundingClientRect().top - 12
    } else {
      pane.scrollTop = pane.scrollHeight
    }
  }, [open, shownMessages.at(-1)?.id, pending, playingIntro, intro, finderOpen, finderResult, finding])

  const dismiss = useCallback(() => {
    setOpen(false)
    setPicker(null)
    setHandoff(null)
    setFinderOpen(false)
  }, [])

  useEffect(() => {
    if (!open) return
    const dismissOutside = (event: MouseEvent) => {
      const path = event.composedPath()
      if (path.some((target) => target === panel.current || target === launcher.current)) return
      dismiss()
    }
    document.addEventListener('click', dismissOutside, true)
    return () => document.removeEventListener('click', dismissOutside, true)
  }, [open, dismiss])

  function close() {
    dismiss()
    launcher.current?.focus()
  }

  function submitFinder(profile: RacketProfile, summary: string) {
    if (finderRequest.current || pending) return
    setNotice('')
    if (signedIn && !loadingThread && !query.isError) {
      if (find(profile, summary)) {
        setFinderOpen(false)
        setFinderResult(null)
      }
      return
    }
    setFinding(true)
    setFinderResult(null)
    const controller = new AbortController()
    finderRequest.current = controller
    void findRackets(profile, controller.signal).then((result) => {
      setFinderResult(result)
      setFinderOpen(false)
    }).catch((reason) => {
      if (!controller.signal.aborted) setNotice(chatError(reason))
    }).finally(() => {
      finderRequest.current = null
      setFinding(false)
    })
  }

  function offerHandoff(message?: ChatMessage) {
    setPicker(null)
    setFinderOpen(false)
    setHandoff(message?.welcome || !message ? 'direct' : message.id)
  }

  function starterQuestions() {
    return <div className="chat-prompts chat-starter-prompts" aria-label="Câu hỏi gợi ý">
      {prompts.map((question) => <button key={question} type="button" disabled={!!pending}
        onClick={() => signedIn ? send(question) : requestAuth()}>
        {question}<ArrowUpRight size={15} aria-hidden="true" />
      </button>)}
    </div>
  }

  function loadEarlier() {
    const before = messages[0]?.id
    if (!before || busy) return
    setBusy(true)
    const height = log.current?.scrollHeight ?? 0
    void fetchThread(undefined, before).then((page) => {
      if (!page) return
      setOlder((items) => [...page.messages, ...items])
      setHasEarlier(page.has_more)
      requestAnimationFrame(() => { if (log.current) log.current.scrollTop += log.current.scrollHeight - height })
    }).catch((reason) => setNotice(chatError(reason))).finally(() => setBusy(false))
  }

  function askShop() {
    if (busy || !signedIn) { if (!signedIn) requestAuth(); return }
    setBusy(true)
    setNotice('')
    void handoffChat(typeof handoff === 'number' ? handoff : undefined)
      .then(() => { setHandoff(null); return cache.invalidateQueries({ queryKey: ['shop-chat', userId] }) })
      .catch((reason) => setNotice(chatError(reason))).finally(() => setBusy(false))
  }

  return (
    <>
      {showInvitation && !open && role !== 'admin' && <button className="chat-invitation" type="button"
        onClick={openChat}>Bạn muốn tìm đồ cầu lông?</button>}
      <button ref={launcher} className="chat-trigger" onClick={() => open ? close() : openChat()}
        aria-label={open ? 'Đóng trợ lý mua sắm' : 'Trợ lý mua sắm'} aria-expanded={open} aria-controls="badmilux-chat">
        {open ? <X size={22} /> : <CompanionIcon />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.aside ref={panel} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 15 }}
            id="badmilux-chat" className="chat-panel" role="dialog" aria-labelledby="chat-title"
            onKeyDown={(event) => { if (event.key === 'Escape') { if (finderOpen) setFinderOpen(false); else if (picker) setPicker(null); else if (handoff) setHandoff(null); else close() } }}>
            <header className="chat-header">
              <CompanionIcon />
              <div><h2 id="chat-title">Badmilux Companion</h2><small>{statusText[thread?.status ?? 'AI_DANG_HO_TRO']}</small>
                {shopOnline && <small className="chat-shop-presence">
                  <i className="chat-presence-dot" data-online="true" aria-hidden="true" /> Trực tuyến
                </small>}
              </div>
              <div className="chat-header-actions">
                {signedIn && canHandoff && !loadingThread && !playingIntro && !latest.some((message) => message.offer_handoff) && (
                  <button type="button" className="chat-close chat-shop-shortcut" aria-label="Nhắn chủ shop" title="Nhắn chủ shop"
                    onClick={() => offerHandoff()}><MessageCircleMore size={20} aria-hidden="true" /></button>
                )}
              </div>
            </header>
            <div ref={log} className="chat-messages" aria-live="polite">
              {(hasEarlier ?? thread?.has_more) && <button type="button" className="chat-past" disabled={busy} onClick={loadEarlier}>Xem tin cũ</button>}
              {query.isError && <button type="button" className="chat-past" onClick={() => void query.refetch()}>Chưa tải được hội thoại · thử lại</button>}
              {!signedIn && (
                <>
                  {shownGuestWelcome.map((text, index) => (
                    <div key={text} className="chat-turn chat-turn-assistant"><CompanionIcon /><div className="chat-bubble">
                      <p>{text}</p>
                      {index === 1 && role !== 'admin' && <ChatWithShopButton onClick={requestAuth} />}
                    </div></div>
                  ))}
                  {!playingIntro && role !== 'admin' && starterQuestions()}
                </>
              )}
              {shownMessages.map((message, index) => (
                <Fragment key={message.id}>
                  <div ref={message.sender !== 'KHACH' && index === shownMessages.length - 1 ? lastReply : undefined}
                    className={`chat-turn ${message.sender === 'KHACH' ? 'chat-turn-customer' : 'chat-turn-assistant'}${message.comparison ? ' chat-comparison-turn' : ''}`}>
                    {message.sender !== 'KHACH' && <CompanionIcon />}
                    <div className={message.sticker ? 'chat-bubble chat-bubble-sticker' : 'chat-bubble'}>
                      {message.sender === 'ADMIN' && <strong className="chat-sender">Nhân viên Badmilux</strong>}
                      {message.sender === 'AI' && !canHandoff && !message.handoff_confirmed && (
                        <strong className="chat-sender">Trợ lý Badmilux</strong>
                      )}
                      {message.image && <img src={chatImageUrl(message.id)} loading="lazy" alt="Ảnh đính kèm" />}
                      {message.sticker && <ChatSticker id={message.sticker} />}
                      {message.text && <p>{message.text}</p>}
                      {message.comparison && <ChatComparison products={message.products} />}
                      <small className="chat-time">{timeFormat.format(new Date(message.sent_at))}{message.sender === 'KHACH' && message.read ? ' · Đã xem' : ''}</small>
                      {message.offer_handoff && canHandoff && <ChatWithShopButton onClick={() => offerHandoff(message)} />}
                    </div>
                  </div>
                  {message.links.map((link) => <Link
                    className={link.href.startsWith('/san-pham/') ? 'chat-help-link chat-product-detail-link' : 'chat-help-link'}
                    key={link.href} to={link.href}
                    onClick={(event) => {
                      if (link.href === '/tu-van' && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
                        event.preventDefault()
                        openFinder()
                      } else close()
                    }}>
                    {link.label}<ArrowUpRight size={14} aria-hidden="true" />
                  </Link>)}
                  {!message.comparison && <ChatCards products={message.products} onFollow={close} />}
                  {message.welcome && latest.at(-1)?.id === message.id && starterQuestions()}
                </Fragment>
              ))}
              {playingIntro && <ChatTyping text={introWords.slice(0, intro.words).join(' ')} />}
              {loadingThread && !finderOpen && !reducedMotion && <ChatTyping />}
              {pending && (pending.text || pending.image || pending.sticker) && (
                <div className="chat-turn chat-turn-customer"><div className={pending.sticker ? 'chat-bubble chat-bubble-sticker' : 'chat-bubble'}>
                  {pending.sticker && <ChatSticker id={pending.sticker} />}
                  {pending.image && <img src={pending.image} alt="Ảnh đang gửi" />}{pending.text && <p>{pending.text}</p>}
                  <small className="chat-time">Đang gửi</small>
                </div></div>
              )}
              {pending && (pending.comparison || pending.racket_profile || (canHandoff && (pending.text || pending.image))) && <ChatTyping />}
              {finding && <ChatTyping />}
              {finderResult && <>
                <div className="chat-turn chat-turn-assistant" ref={finderReply}><CompanionIcon /><div className="chat-bubble"><p>{finderResult.answer}</p></div></div>
                <ChatCards products={finderResult.products} onFollow={close} />
              </>}
              {finderOpen && <ChatRacketFinder busy={finding || !!pending} onClose={() => setFinderOpen(false)} onSubmit={submitFinder} />}
            </div>
            {handoff && <section className="chat-handoff" aria-label="Xác nhận nhắn chủ shop">
              <p>Bạn muốn gửi cuộc trò chuyện này cho shop để được hỗ trợ tiếp không?</p>
              <div><Button variant="secondary" onClick={() => setHandoff(null)}>Để sau</Button>
                <Button disabled={busy} onClick={askShop}>Có, nhắn chủ shop</Button></div>
            </section>}
            {(picker === 'share' || picker === 'compare') && <ChatProductPicker key={picker} mode={picker} suggested={suggested} onClose={() => setPicker(null)}
              cart={cart.cart.flatMap((item) => item.sku ? [{ slug: item.productId, sku: item.sku,
                name: item.name ?? item.productId, variant: item.variant, price: item.unitPrice ?? 0,
                stock: item.stock ?? 0, image: item.image, evidence: {} }] : [])}
              onSend={(sku) => { if (send('', undefined, [sku])) setPicker(null) }}
              onCompare={(skus) => { if (compare(skus)) setPicker(null) }} />}
            {notice && <p className="chat-feedback" role="alert">{notice}</p>}
            {error && <div className="chat-feedback" role="alert">{error} {retry && <button type="button" onClick={retry}>Gửi lại tin</button>}</div>}
            <div className="chat-links">
              {signedIn && <>
                <button type="button" onClick={() => { setFinderOpen(false); setHandoff(null); setPicker('share') }}>Gửi sản phẩm</button>
                <button type="button" onClick={() => { setFinderOpen(false); setHandoff(null); setPicker('compare') }}>So sánh sản phẩm</button>
              </>}
              <button type="button" disabled={finding || !!pending} onClick={openFinder}>
                <Crosshair size={14} aria-hidden="true" /> Tìm vợt
              </button>
            </div>
            {signedIn ? (
              <ChatComposer send={send} disabled={query.isPending || !!pending || busy || finding || finderOpen} maxLength={500}
                stickers={{ open: picker === 'sticker', onSend: sendSticker, onToggle: () => {
                  setHandoff(null)
                  setPicker(picker === 'sticker' ? null : 'sticker')
                } }} />
            ) : (
              <div className="chat-sign-in">
                <p>{role === 'admin' ? 'Bạn có thể phản hồi khách trong trang Tin nhắn.' : 'Đăng nhập để trò chuyện với Badmilux.'}</p>
                {role === 'admin' ? <Link to="/admin/hoi-thoai" onClick={close}>Mở Tin nhắn</Link> : <Button onClick={requestAuth}>Đăng nhập để trò chuyện</Button>}
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  )
}
