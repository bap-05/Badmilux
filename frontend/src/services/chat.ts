import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { api } from './api'
import { syncAuth } from './auth'
import type { AdviceLink, RacketSuggestion } from './advice'
import type { RacketProfile } from './racketFinder'
import type { StickerId } from '../components/ChatStickers'

export type ChatStatus = 'AI_DANG_HO_TRO' | 'CHO_NHAN_VIEN' | 'NHAN_VIEN_DANG_XU_LY' | 'DA_DONG'
export type ChatMessage = {
  id: number
  sender: 'KHACH' | 'ADMIN' | 'AI'
  text: string
  sent_at: string
  read: boolean
  image: boolean
  sticker?: StickerId | null
  products: RacketSuggestion[]
  comparison?: boolean
  links: AdviceLink[]
  offer_handoff: boolean
  handoff_confirmed: boolean
  welcome?: boolean
  context_message_id?: number | null
}
export type Thread = { id: number; status: ChatStatus; messages: ChatMessage[]; has_more: boolean }
export type InboxEntry = {
  id: number
  name: string
  unread: number
  avatar: string | null
  online: boolean
  preview: string | null
  preview_sender: ChatMessage['sender'] | null
  preview_sticker?: StickerId | null
  preview_product?: string | null
  sent_at: string | null
}
export type OutgoingChat = {
  client_id: string
  text: string
  image?: string
  sticker?: StickerId
  skus?: string[]
  comparison?: boolean
  racket_profile?: RacketProfile
}

export const statusText: Record<ChatStatus, string> = {
  AI_DANG_HO_TRO: 'Trợ lý mua sắm', CHO_NHAN_VIEN: 'Đang chờ shop',
  NHAN_VIEN_DANG_XU_LY: 'Đang nhắn với shop', DA_DONG: 'Trợ lý mua sắm',
}

async function chatRequest<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, data?: unknown) {
  const load = async () => (await api.request<T>({
    url: '/chat' + path, method, data, withCredentials: true, timeout: method === 'GET' ? 8000 : 35000,
  })).data
  try {
    return await load()
  } catch (error) {
    if (!isAxiosError(error) || error.response?.status !== 401) throw error
    await syncAuth()
    return load()
  }
}

export function chatError(error: unknown) {
  const detail = isAxiosError(error) ? error.response?.data?.detail : undefined
  return typeof detail === 'string' ? detail : 'Chưa kết nối được với chat. Bạn thử lại nhé.'
}

export const fetchThread = (adminId?: number, before?: number) => chatRequest<Thread | null>(
  'GET', (adminId ? '/inbox/' + adminId : '/me') + (before ? '?before=' + before : ''),
)
export const sendChat = (message: OutgoingChat, adminId?: number) => chatRequest<{ id: number }>(
  'POST', (adminId ? '/inbox/' + adminId : '/me') + '/messages', message,
)
export const handoffChat = (messageId?: number) => chatRequest('POST', '/me/handoff', { message_id: messageId })
export const removeChat = (id: number) => chatRequest('DELETE', '/inbox/' + id)
export const claimChat = (id: number) => chatRequest('PATCH', '/inbox/' + id, { action: 'claim' })
export const removeChatMessage = (id: number, messageId: number) => chatRequest('DELETE', `/inbox/${id}/messages/${messageId}`)
export const readChat = (id: number, through: number) => chatRequest('POST', `/threads/${id}/read?through=${through}`)

export function useThread(accountId: string | null, enabled: boolean, adminId?: number) {
  return useQuery({ queryKey: ['shop-chat', accountId, 'thread', adminId ?? 'customer'],
    queryFn: async () => {
      const thread = await fetchThread(adminId)
      return adminId || thread?.messages.length ? thread : chatRequest<Thread>('POST', '/me/welcome')
    }, enabled: enabled && !!accountId, refetchInterval: 15000 })
}
export function useChatInbox(accountId: string | null, enabled: boolean) {
  return useQuery({ queryKey: ['shop-chat', accountId, 'inbox'], queryFn: () => chatRequest<InboxEntry[]>('GET', '/inbox'),
    enabled: enabled && !!accountId, refetchInterval: 5000 })
}
export function useShopPresence(enabled: boolean) {
  return useQuery({ queryKey: ['shop-chat-presence'],
    queryFn: () => chatRequest<{ shop_online: boolean }>('GET', '/presence'),
    enabled, refetchInterval: 5000 }).data?.shop_online
}
function chatUrl(path: string) {
  return new URL((api.defaults.baseURL ?? '/api/v1').replace(/\/$/, '') + '/chat' + path, window.location.href)
}

export function chatImageUrl(id: number) {
  return chatUrl(`/messages/${id}/image`).href
}

export function useChatSender(accountId: string | null, adminId?: number) {
  const cache = useQueryClient()
  const sending = useRef(false)
  const [pending, setPending] = useState<OutgoingChat | null>(null)
  const [failed, setFailed] = useState<OutgoingChat | null>(null)
  const [error, setError] = useState('')
  function submit(message: OutgoingChat) {
    if (!accountId || sending.current) return false
    sending.current = true
    setPending(message)
    setFailed(null)
    setError('')
    void sendChat(message, adminId).catch((reason) => {
      setFailed(message)
      setError(chatError(reason))
    }).finally(async () => {
      await cache.invalidateQueries({ queryKey: ['shop-chat', accountId] })
      sending.current = false
      setPending(null)
    })
    return true
  }
  return {
    pending, error, retry: failed ? () => submit(failed) : undefined,
    send: (text: string, image?: string, skus?: string[]) => submit({ client_id: crypto.randomUUID(), text, image, skus }),
    compare: (skus: string[]) => submit({ client_id: crypto.randomUUID(), text: '', skus, comparison: true }),
    sendSticker: (sticker: StickerId) => submit({ client_id: crypto.randomUUID(), text: '', sticker }),
    find: (racket_profile: RacketProfile, text: string) => submit({ client_id: crypto.randomUUID(), text, racket_profile }),
  }
}

export function useChatEvents(accountId: string | null, enabled: boolean) {
  const cache = useQueryClient()
  useEffect(() => {
    if (!accountId || !enabled) return
    const address = chatUrl('/ws')
    address.protocol = address.protocol === 'https:' ? 'wss:' : 'ws:'
    let socket: WebSocket | undefined
    let timer: number | undefined
    let delay = 1000
    let disposed = false
    const connect = () => {
      if (disposed || socket?.readyState === WebSocket.CONNECTING || socket?.readyState === WebSocket.OPEN) return
      socket = new WebSocket(address)
      socket.onopen = () => { delay = 1000 }
      socket.onmessage = (event) => {
        if (JSON.parse(event.data).type === 'chat.changed') {
          void cache.invalidateQueries({ queryKey: ['shop-chat', accountId] })
          void cache.invalidateQueries({ queryKey: ['admin-notifications', accountId] })
        }
      }
      socket.onclose = () => {
        if (disposed) return
        timer = window.setTimeout(connect, delay)
        delay = Math.min(delay * 2, 15000)
      }
    }
    connect()
    window.addEventListener('online', connect)
    return () => {
      disposed = true
      window.clearTimeout(timer)
      window.removeEventListener('online', connect)
      socket?.close()
    }
  }, [accountId, cache, enabled])
}

export function useReadChat(thread: Thread | null | undefined, incoming: 'KHACH' | 'ADMIN') {
  const cache = useQueryClient()
  const threadId = thread?.id
  const unread = thread?.messages.filter((item) => item.sender === incoming && !item.read).at(-1)?.id
  useEffect(() => {
    if (!threadId || !unread) return
    const mark = () => {
      if (document.visibilityState === 'visible') void readChat(threadId, unread)
        .then(() => cache.invalidateQueries({ queryKey: ['shop-chat'] })).catch(() => undefined)
    }
    mark()
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [cache, threadId, unread])
}
