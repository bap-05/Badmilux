import { offer } from '../utils/promotions'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { initialAddresses, initialOrders, products } from '../mocks/catalog'
import type { Address, CartLine, DemoOrder } from '../types/shop'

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
    { cart: CartLine[]; addresses: Address[]; orders: DemoOrder[]; profile: ShopStore['profile'] }
  >
  cart: CartLine[]
  favorites: string[]
  compare: string[]
  addresses: Address[]
  orders: DemoOrder[]
  profile: { name: string; email: string; phone: string; avatar?: string }
  demoSignedIn: boolean
  cartOpen: boolean
  quickView: string | null
  toast: string
  notify: (message: string) => void
  setCartOpen: (open: boolean) => void
  setQuickView: (id: string | null) => void
  addToCart: (productId: string, variant?: string, extraPrice?: number, quantity?: number) => void
  updateQuantity: (key: string, quantity: number) => void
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
      setQuickView: (quickView) => set({ quickView }),
      addToCart: (productId, variant = 'Tiêu chuẩn', extraPrice = 0, quantity = 1) => {
        if (!get().demoSignedIn || !get().userId) return get().requestAuth()
        if (
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          !Number.isFinite(extraPrice) ||
          extraPrice < 0
        )
          return
        const product = products.find((p) => p.id === productId)
        if (!product) return
        const key = `${productId}-${variant}`
        const line = get().cart.find((item) => item.key === key)
        const total = get()
          .cart.filter((item) => item.productId === productId)
          .reduce((sum, item) => sum + item.quantity, 0)
        const amount = Math.min(quantity, product.stock - total)
        if (amount <= 0) return get().notify('Đã đạt số lượng tồn kho.')
        set({
          cart: line
            ? get().cart.map((item) =>
                item.key === key ? { ...item, quantity: item.quantity + amount } : item,
              )
            : [...get().cart, { key, productId, variant, extraPrice, quantity: amount }],
        })
        get().notify(`Đã thêm ${product.name} vào giỏ hàng`)
      },
      updateQuantity: (key, quantity) => {
        if (!get().demoSignedIn || !Number.isInteger(quantity)) return
        const line = get().cart.find((item) => item.key === key)
        if (!line) return
        const product = products.find((p) => p.id === line.productId)!
        const others = get()
          .cart.filter((item) => item.productId === line.productId && item.key !== key)
          .reduce((sum, item) => sum + item.quantity, 0)
        if (quantity < 1 || quantity > product.stock - others)
          return get().notify('Số lượng nằm ngoài tồn kho.')
        set({ cart: get().cart.map((item) => (item.key === key ? { ...item, quantity } : item)) })
      },
      removeFromCart: (key) => {
        if (get().demoSignedIn) set({ cart: get().cart.filter((item) => item.key !== key) })
      },
      toggleFavorite: (id) =>
        set({
          favorites: get().favorites.includes(id)
            ? get().favorites.filter((item) => item !== id)
            : [...get().favorites, id],
        }),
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
      },
      placeDemoOrder: (order) => {
        if (!get().demoSignedIn || !get().userId || !get().cart.length) return get().requestAuth()
        set({
          orders: [{ ...order, userId: get().userId! }, ...get().orders],
          cart: [],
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
        favorites: state.favorites,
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
    const product = products.find((p) => p.id === line.productId)
    const base = (product?.price ?? 0) + line.extraPrice
    const deal =
      product &&
      offer(
        { ...product, price: line.variant.includes(' · ') ? product.price : base },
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
