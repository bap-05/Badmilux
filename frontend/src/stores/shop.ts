import { api } from '../services/api'
import { fetchProduct } from '../services/catalog'
import { offer } from '../utils/promotions'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { initialAddresses, initialOrders, products } from '../mocks/catalog'
import { visibleProducts } from '../pages/brandSettings'
import type { CatalogVariant, ProductDetail } from '../services/catalog'
import type { Address, CartLine, DemoOrder } from '../types/shop'

const onlineFavorites = Boolean(import.meta.env.VITE_API_BASE_URL)
let favoriteSession: AbortController | undefined
let favoriteQueue = Promise.resolve()

type QuickView = {
  product: ProductDetail
  picking: boolean
  selectedId?: number
  replaceKey?: string
}
type CartSelection = { variant: CatalogVariant; quantity?: number; replaceKey?: string }
export type CartEntry = CartLine & { selected?: boolean }
type StudioDesign = `${string} · dây ${string} · ${number} kg · cán ${string}`

function isDesign(line: CartLine) {
  return line.variantId == null && line.variant.includes(' · dây ') && line.variant.includes(' kg · cán ')
}

export function needsVariant(line: CartLine) {
  return line.variantId == null && !isDesign(line)
}

function quantityLimit(line: CartLine, cart: CartLine[]) {
  if (line.stock != null) return line.stock
  const stock = products.find((product) => product.id === line.productId)?.stock ?? 0
  // Custom builds without a catalog SKU still share the demo product's stock.
  if (!isDesign(line)) return stock
  const others = cart
    .filter((item) => item.productId === line.productId && item.key !== line.key)
    .reduce((sum, item) => sum + item.quantity, 0)
  return Math.max(0, stock - others)
}

function cartRows(cart: CartEntry[]) {
  if (!cart.length) return []
  const visible = cart.some((line) => line.lineId == null)
    ? new Set(visibleProducts(products).map((product) => product.id))
    : undefined
  return cart.map(({ selected, ...line }) => {
    const available = quantityLimit(line, cart)
    let warning = ''
    if (line.issueCode === 'DESIGN_UNAVAILABLE') warning = 'Cấu hình căng vợt không còn phù hợp. Vui lòng chọn lại thiết kế.'
    else if (line.issueCode === 'NOT_FOR_SALE' || (line.lineId == null && !visible?.has(line.productId)))
      warning = 'Sản phẩm không còn được bán'
    else if (line.issueCode === 'OUT_OF_STOCK' || available < 1) warning = 'Hết hàng'
    else if (line.issueCode === 'INSUFFICIENT_STOCK' || line.quantity > available)
      warning = `Chỉ còn ${available} sản phẩm. Vui lòng điều chỉnh số lượng.`
    const eligible = line.canCheckout !== false && !warning && !needsVariant(line) && line.quantity > 0
    const product = products.find((item) => item.id === line.productId)
    const name = line.name ?? product?.name ?? line.productId
    return { line, product, name, warning, eligible, checked: eligible && selected === true }
  })
}

export function cartSummary(cart: CartEntry[]) {
  const rows = cartRows(cart)
  // Allocate limited promotions to the checkout selection only, in cart order.
  const selected = rows.filter((row) => row.checked).map((row) => row.line)
  const { items, total: subtotal } = priceCart(selected)
  const priced = new Map(items.map((item) => [item.key, item]))
  const studio = items.some((item) => item.designSummary)
  const shipping = studio && subtotal < 2_000_000 ? 30_000 : 0
  return {
    rows: rows.map((row) => ({
      ...row,
      line: priced.get(row.line.key) ?? priceCart([row.line]).items[0],
    })),
    items,
    eligibleCount: rows.filter((row) => row.eligible).length,
    selectedQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotal,
    shipping,
    total: subtotal + shipping,
  }
}

type ShopStore = {
  promoUsage: Record<string, number>
  userId: string | null
  permission?:string
  label?:string
  role: 'customer' | 'admin' | null
  authRequired: boolean
  requestAuth: () => void
  dismissAuth: () => void
  accounts: Record<
    string,
    { cart: CartEntry[]; addresses: Address[]; orders: DemoOrder[]; profile: ShopStore['profile'] }
  >
  cart: CartEntry[]
  guestFavorites?: string[]
  favorites: string[]
  compare: string[]
  addresses: Address[]
  orders: DemoOrder[]
  profile: { name: string; email: string; phone: string; avatar?: string }
  demoSignedIn: boolean
  cartOpen: boolean
  quickView: QuickView | null
  toast: string
  notify: (message: string) => void
  setCartOpen: (open: boolean) => void
  setQuickView: (view: QuickView | null) => void
  addToCart: (
    productId: string,
    selection: CartSelection | StudioDesign,
    designFee?: number,
  ) => void
  updateQuantity: (key: string, quantity: number) => void
  selectCartItems: (selected: boolean, key?: string) => void
  removeFromCart: (key: string) => void
  toggleFavorite: (id: string) => void
  toggleCompare: (id: string) => void
  saveAddress: (address: Address) => void
  removeAddress: (id: string) => void
  saveProfile: (profile: ShopStore['profile']) => void
  setAvatar: (avatar: string | undefined) => void
  signIn: (
    value: boolean,
    identity?: import('../services/auth').AuthIdentity,
  ) => void
  placeDemoOrder: (order: DemoOrder) => void
}
let toastTimeout: ReturnType<typeof setTimeout>
export const useShop = create<ShopStore>()(
  persist(
    (set, get) => ({
      userId: null,
      role: null,
      promoUsage: {},
      accounts: {},
      authRequired: false,
      requestAuth: () => set({ authRequired: true, quickView: null, cartOpen: false }),
      dismissAuth: () => set({ authRequired: false }),
      cart: [],
      favorites: [],
      compare: [],
      addresses: [],
      orders: [],
      profile: { name: '', email: '', phone: '' },
      demoSignedIn: false,
      cartOpen: false,
      quickView: null,
      toast: '',
      notify: (toast) => {
        clearTimeout(toastTimeout)
        set({ toast })
        toastTimeout = setTimeout(() => set({ toast: '' }), 3800)
      },
      setCartOpen: (cartOpen) => {
        if (cartOpen && !get().demoSignedIn) return get().requestAuth()
        set({ cartOpen })
      },
      setQuickView: (quickView) => set({ quickView, cartOpen: false }),
      addToCart: (productId, selection, designFee = 0) => {
        if (!get().demoSignedIn || !get().userId) return get().requestAuth()
        const product = products.find((p) => p.id === productId)
        if (!product || !Number.isFinite(designFee) || designFee < 0) return
        const { cart } = get()
        const choice = typeof selection === 'string' ? undefined : selection
        const sku = choice?.variant
        const variant = typeof selection === 'string' ? selection : selection.variant.label
        const key = sku ? `${productId}#${sku.id}` : `${productId}-${variant}`
        const previous = cart.find((item) => item.key === choice?.replaceKey)
        if (
          choice?.replaceKey &&
          (!previous || previous.productId !== productId || !needsVariant(previous))
        )
          return
        const amount = previous?.quantity ?? choice?.quantity ?? 1
        if (!Number.isInteger(amount) || amount < 1) return
        const existing = cart.find((item) => item.key === key)
        const quantity = (existing?.quantity ?? 0) + amount
        const line: CartEntry = {
          key,
          productId,
          variant,
          variantId: sku?.id,
          quantity,
          stock: sku?.stock,
          selected: existing?.selected ?? false,
          extraPrice: sku ? sku.price - product.price : designFee,
        }
        const remaining = cart.filter((item) => item !== previous)
        const stock = quantityLimit(line, remaining)
        if (quantity > stock)
          return get().notify(
            stock ? `Chỉ còn ${stock} sản phẩm. Vui lòng điều chỉnh số lượng.` : 'Hết hàng',
          )
        set({
          cart: existing
            ? remaining.map((item) => (item === existing ? line : item))
            : [...remaining, line],
          quickView: null,
        })
        get().notify(
          previous ? 'Đã cập nhật phiên bản trong giỏ' : `Đã thêm ${product.name} vào giỏ hàng`,
        )
      },
      selectCartItems: (selected, key) => {
        const { demoSignedIn, cart } = get()
        if (!demoSignedIn) return
        set({
          cart: cartRows(cart).map(({ line, eligible, checked }) => ({
            ...line,
            selected: key == null || line.key === key ? selected && eligible : checked,
          })),
        })
      },
      updateQuantity: (key, quantity) => {
        if (!get().demoSignedIn || !Number.isInteger(quantity)) return
        const line = get().cart.find((item) => item.key === key)
        if (!line) return
        const stock = quantityLimit(line, get().cart)
        if (quantity < 1 || (quantity > stock && quantity >= line.quantity))
          return get().notify('Số lượng nằm ngoài tồn kho.')
        set({ cart: get().cart.map((item) => (item.key === key ? { ...item, quantity } : item)) })
      },
      removeFromCart: (key) => {
        if (get().demoSignedIn) set({ cart: get().cart.filter((item) => item.key !== key) })
      },
      toggleFavorite: (id) => {
        const session = favoriteSession
        if (!onlineFavorites || !get().userId) {
          const { favorites } = get()
          const next = favorites.includes(id)
            ? favorites.filter((item) => item !== id)
            : [...favorites, id]
          set({ favorites: next, guestFavorites: next })
          return
        }
        if (!session) return
        const { signal } = session
        favoriteQueue = favoriteQueue.then(async () => {
          if (signal.aborted) return
          const [slug, rawId] = id.split('#')
          let variantId = Number(rawId)
          if (!variantId) {
            const product = await fetchProduct(slug, signal)
            variantId = product.variants.reduce((a, b) => a.price <= b.price ? a : b).id
          }
          const key = slug + '#' + variantId
          const { favorites } = get()
          const remove = favorites.includes(key)
          await api.request({
            url: '/favorites/' + variantId,
            method: remove ? 'DELETE' : 'PUT',
            withCredentials: true,
            signal,
          })
          if (!signal.aborted) {
            set({ favorites: remove ? favorites.filter((item) => item !== key) : [...favorites, key] })
          }
        }).catch(() => {
          if (!signal.aborted) get().notify('Không thể cập nhật yêu thích. Vui lòng thử lại.')
        })
      },
      toggleCompare: (id) => {
        if (get().compare.includes(id))
          return set({ compare: get().compare.filter((item) => item !== id) })
        if (get().compare.length >= 3) return get().notify('Bạn có thể so sánh tối đa 3 sản phẩm.')
        set({ compare: [...get().compare, id] })
        get().notify('Đã thêm vào danh sách so sánh')
      },
      saveAddress: (address) => {
        if (!get().demoSignedIn) return get().requestAuth()
        const existing = get().addresses.filter((item) => item.id !== address.id)
        set({
          addresses: [
            ...existing.map((item) => (address.isDefault ? { ...item, isDefault: false } : item)),
            address,
          ],
        })
        get().notify('Đã lưu địa chỉ trên thiết bị này')
      },
      removeAddress: (id) => {
        if (!get().demoSignedIn) return
        const addresses = get().addresses.filter((item) => item.id !== id)
        if (addresses.length && !addresses.some((item) => item.isDefault))
          addresses[0] = { ...addresses[0], isDefault: true }
        set({ addresses })
      },
      saveProfile: (profile) => {
        if (!get().demoSignedIn) return get().requestAuth()
        set({ profile: { ...get().profile, ...profile } })
        get().notify('Đã lưu hồ sơ')
      },
      setAvatar: (avatar) => {
        if (!get().demoSignedIn || !get().userId) return get().requestAuth()
        set({ profile: { ...get().profile, avatar } })
        get().notify(avatar ? 'Đã cập nhật ảnh đại diện' : 'Đã xóa ảnh đại diện')
      },
      signIn: (demoSignedIn, identity) => {
        const current = get()
        favoriteSession?.abort()
        const guestFavorites = current.guestFavorites ?? current.favorites
        const accounts = { ...current.accounts }
        if (current.userId)
          accounts[current.userId] = {
            cart: current.cart,
            addresses: current.addresses,
            orders: current.orders,
            profile: current.profile,
          }
        if (!demoSignedIn) {
          set({
            accounts,
            demoSignedIn: false,
            favorites: guestFavorites,
            guestFavorites,
            userId: null,
            role: null,permission:undefined,label:undefined,
            cart: [],
            addresses: [],
            orders: [],
            profile: { name: '', email: '', phone: '' },
            cartOpen: false,
            quickView: null,
            authRequired: false,
          })
          return
        }
        const user = identity ?? {
          id: 'customer-demo',
          name: 'Nguyễn Minh Anh',
          email: 'minhanh@example.com',
          role: 'customer' as const,
        }
        const saved = accounts[user.id]
        if (!saved)
          accounts[user.id] = {
            cart: [],
            addresses: user.id === 'customer-demo' ? initialAddresses : [],
            orders: user.id === 'customer-demo' ? initialOrders : [],
            profile: {
              name: user.name,
              email: user.email,
              phone: user.id === 'customer-demo' ? '0900000000' : '',
            },
          }
        set({
          accounts,
          demoSignedIn: true,
          guestFavorites,
          favorites: onlineFavorites ? [] : current.favorites,
          userId: user.id,
          role: user.role,permission:identity?.permission,label:identity?.label,
          authRequired: false,
          cart: saved?.cart ?? [],
          addresses: saved?.addresses ?? (user.id === 'customer-demo' ? initialAddresses : []),
          orders: saved?.orders ?? (user.id === 'customer-demo' ? initialOrders : []),
          profile: { ...saved?.profile,avatar:saved?.profile.avatar??identity?.avatar??undefined,
            name: user.name,
            email: user.email,
            phone: user.id === 'customer-demo' ? '0900000000' : '',
          },
        })
        if (onlineFavorites) {
          favoriteSession = new AbortController()
          const { signal } = favoriteSession
          favoriteQueue = api.get<string[]>('/favorites', { withCredentials: true, signal })
            .then(({ data }) => {
              if (!signal.aborted) set({ favorites: data })
            })
            .catch(() => {
              if (!signal.aborted) get().notify('Chưa tải được danh sách yêu thích.')
            })
        }
      },
      placeDemoOrder: (order) => {
        if (!get().demoSignedIn || !get().userId || !get().cart.length) return get().requestAuth()
        const bought = new Map(order.items.map((item) => [item.key, item.quantity]))
        set({
          orders: [{ ...order, userId: get().userId! }, ...get().orders],
          cart: get().cart.flatMap((line) => {
            const amount = bought.get(line.key)
            if (!amount) return [line]
            if (amount >= line.quantity) return []
            return [{ ...line, quantity: line.quantity - amount, selected: false }]
          }),
        })
      },
    }),
    {
      name: 'badmilux-demo-v1',
      version: 2,
      migrate: () => ({}),
      partialize: (state) => ({
        userId: state.userId,
        role: state.role,
        promoUsage: state.promoUsage,
        accounts: state.accounts,
        cart: state.cart,
        favorites: state.guestFavorites ?? state.favorites,
        compare: state.compare,
        addresses: state.addresses,
        orders: state.orders,
        profile: state.profile,
        demoSignedIn: state.demoSignedIn,
      }),
    },
  ),
)

export function priceCart(cart: CartLine[]) {
  const usage: Record<string, number> = {}
  const items = cart.map((line) => {
    if (line.lineId != null && line.unitPrice != null && line.lineTotal != null) {
      return {
        ...line, base: line.unitPrice, unitPrice: line.unitPrice,
        lineTotal: line.lineTotal, discounted: 0,
      }
    }
    const product = products.find((p) => p.id === line.productId)
    const base = (product?.price ?? 0) + line.extraPrice
    const deal =
      product &&
      offer(
        { ...product, price: isDesign(line) ? product.price : base },
        line.variant,
        undefined,
        usage,
      )
    const keys = deal?.keys ?? []

    const quantity = deal?.rate ? Math.min(line.quantity, deal.remaining) : 0
    for (const key of keys) usage[key] = (usage[key] ?? 0) + quantity
    const unitPrice = base - (deal?.saving ?? 0)
    return {
      ...line,
      unitPrice,
      discounted: quantity,
      base,
      lineTotal: unitPrice * quantity + base * (line.quantity - quantity),
    }
  })
  return { items, usage, total: items.reduce((sum, line) => sum + line.lineTotal, 0) }
}
