import { useEffect } from 'react'
import { create } from 'zustand'
import { syncAuth } from '../services/auth'
import { reorder, type ReorderResult } from '../services/orders'
import {
  addItem,
  bundleItem,
  type Bundle,
  cartFailure,
  changeQuantity,
  deleteItem,
  fetchCart,
  snapshot as cartSnapshot,
  cartApiEnabled,
  type CartSnapshot,
} from '../services/cart'
import type { CatalogVariant } from '../services/catalog'
import { useShop, type CartEntry } from './shop'

type ServerState = {
  cart: CartEntry[]
  totalQuantity: number
  status: 'idle' | 'loading' | 'ready' | 'saving' | 'error'
  error: string
}
const empty: ServerState = { cart: [], totalQuantity: 0, status: 'idle', error: '' }
const remote = create<ServerState>(() => empty)
let pendingRead: AbortController | undefined
let generation = 0

// Do not let a late response from a previous login populate the next customer's cart.
useShop.subscribe((state, before) => {
  if (state.userId === before.userId) return
  generation++
  pendingRead?.abort()
  remote.setState(empty)
})

function selectionKey() {
  return 'badmilux-cart-selection:' + useShop.getState().userId
}

function readSelection(): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(selectionKey()) ?? '[]'))
  } catch {
    return new Set()
  }
}

function saveSelection(cart: CartEntry[]) {
  try {
    const keys = cart.filter((item) => item.selected).map((item) => item.key)
    sessionStorage.setItem(selectionKey(), JSON.stringify(keys))
  } catch {
    // Selection still works in memory when browser storage is unavailable.
  }
}

function accept(snapshot: CartSnapshot) {
  const previous = remote.getState().cart
  const selection = previous.length
    ? new Set(previous.filter((item) => item.selected).map((item) => item.key))
    : readSelection()
  const cart = snapshot.items.map((item) => {
    const key = `${item.lineId}:${item.variantId}`
    return {
      key,
      lineId: item.lineId,
      productId: item.slug,
      variantId: item.variantId,
      sku: item.sku,
      name: item.name,
      variant: item.label,
      fee: item.fee,
      gripFee: item.gripFee,
      category: item.category,
      isGrip: item.isGrip,
      minimum: item.minimum,
      maximum: item.maximum,
      designSummary: item.designSummary,
      image: item.image,
      quantity: item.quantity,
      stock: item.available,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      extraPrice: 0,
      canCheckout: item.canCheckout,
      issueCode: item.issueCode,
      selected: item.canCheckout && selection.has(key),
    }
  })
  saveSelection(cart)
  remote.setState({ cart, totalQuantity: snapshot.totalQuantity, status: 'ready', error: '' })
  if (cart.filter((item) => item.selected).length < selection.size)
    useShop.getState().notify('Giỏ hàng đã thay đổi. Vui lòng kiểm tra lại sản phẩm đã chọn.')
}

async function request(load: () => Promise<CartSnapshot>, write: boolean) {
  const shop = useShop.getState()
  if (!shop.userId || !shop.demoSignedIn) return false
  const { status } = remote.getState()
  if (status === 'saving' || (!write && status === 'loading')) return false
  const ticket = ++generation
  pendingRead?.abort()
  remote.setState({ status: write ? 'saving' : 'loading', error: '' })
  try {
    let result: CartSnapshot
    try {
      result = await load()
    } catch (error) {
      if (ticket !== generation || cartFailure(error).status !== 401) throw error
      // Only a definite authentication rejection is safe to retry, never an ambiguous POST.
      await syncAuth()
      if (!useShop.getState().userId) {
        shop.requestAuth()
        return false
      }
      if (ticket !== generation || useShop.getState().userId !== shop.userId) return false
      result = await load()
    }
    if (ticket !== generation) return false
    accept(result)
    return true
  } catch (error) {
    if (ticket !== generation) return false
    const failure = cartFailure(error)
    if (failure.status === 401) {
      shop.signIn(false)
      shop.requestAuth()
    } else {
      remote.setState({ status: 'error', error: failure.message })
      if (write) {
        shop.notify(failure.message)
        // Recover authoritative quantities on conflicts, missing lines and lost responses.
        const recovered = await refreshCart()
        if (recovered && !failure.status)
          shop.notify('Đã tải lại giỏ hàng. Vui lòng kiểm tra số lượng trước khi thử lại.')
      }
    }
    return false
  }
}

export async function reorderToCart(id: number, requestKey: string) {
  let result: ReorderResult | undefined
  const saved = await request(async () => {
    result = await reorder(id, requestKey)
    return cartSnapshot.parse(result.cart)
  }, true)
  return saved ? result : undefined
}

export function bundleCart(id: number, body: Bundle) {
  return request(() => bundleItem(id, body), true)
}

export function refreshCart() {
  if (!cartApiEnabled || location.pathname.startsWith('/admin')) return
  return request(() => {
    pendingRead = new AbortController()
    return fetchCart(pendingRead.signal)
  }, false)
}

export function useCartSync(path: string) {
  const userId = useShop((state) => state.userId)
  const drawer = useShop((state) => state.cartOpen)
  const page = path === '/gio-hang' || path === '/thanh-toan' ? path : ''
  useEffect(() => {
    if (userId && (drawer || page || remote.getState().status === 'idle')) void refreshCart()
  }, [userId, drawer, page])
}

export async function addCartItem(
  productId: string,
  variant: CatalogVariant,
  quantity = 1,
  replaceKey?: string,
  design?: import('../services/cart').Design,
) {
  const shop = useShop.getState()
  if (!shop.demoSignedIn || !shop.userId) return shop.requestAuth()
  if (!cartApiEnabled && design) return shop.notify('Cần kết nối API để đặt thiết kế.')
  if (!cartApiEnabled) return shop.addToCart(productId, { variant, quantity, replaceKey })
  if (
    !Number.isSafeInteger(variant.id) ||
    variant.id < 1 ||
    !Number.isInteger(quantity) ||
    quantity < 1
  )
    return shop.notify('Vui lòng chọn lại phiên bản và số lượng.')
  const saved = await request(() => addItem(variant.id, quantity, design), true)
  if (!saved) return
  if (shop.quickView && shop.quickView === useShop.getState().quickView) shop.setQuickView(null)
  if (design) shop.setCartOpen(true)
  shop.notify(design ? 'Đã thêm thiết kế vào giỏ hàng' : 'Đã thêm sản phẩm vào giỏ hàng')
}

function selectCartItems(selected: boolean, key?: string) {
  const cart = remote
    .getState()
    .cart.map((item) =>
      key == null || key === item.key ? { ...item, selected: selected && item.canCheckout } : item,
    )
  remote.setState({ cart })
  saveSelection(cart)
}

function updateQuantity(key: string, quantity: number) {
  const line = remote.getState().cart.find((item) => item.key === key)
  if (!line?.lineId || !Number.isInteger(quantity) || quantity < 1) return
  const { lineId } = line
  void request(() => changeQuantity(lineId, quantity), true)
}

function removeFromCart(key: string) {
  const lineId = remote.getState().cart.find((item) => item.key === key)?.lineId
  if (lineId) void request(() => deleteItem(lineId), true)
}

export function useCartSaving() {
  return remote((state) => state.status === 'saving')
}

export function useCart() {
  const server = remote()
  const demo = useShop()
  if (cartApiEnabled) return { ...server, selectCartItems, updateQuantity, removeFromCart }
  return {
    ...empty,
    status: 'ready' as const,
    cart: demo.cart,
    totalQuantity: demo.cart.reduce((sum, item) => sum + item.quantity, 0),
    selectCartItems: demo.selectCartItems,
    updateQuantity: demo.updateQuantity,
    removeFromCart: demo.removeFromCart,
  }
}
