import { products } from '../mocks/catalog'
import { visibleProducts } from '../pages/brandSettings'
import { fetchProduct, type ProductDetail } from '../services/catalog'
import { useShop } from '../stores/shop'
import { addCartItem } from '../stores/cart'
import { demoDetails } from './catalogCards'

let pending: AbortController | undefined

// Related products and old cart lines only carry a slug. Never invent live SKUs from labels.
export async function openCartProduct(
  id: string,
  action: 'view' | 'add',
  detail?: ProductDetail,
  { replaceKey, variantId }: { replaceKey?: string; variantId?: number } = {},
) {
  pending?.abort()
  const shop = useShop.getState()
  if (action === 'add' && !shop.demoSignedIn) return shop.requestAuth()
  let product = detail
  if (!product && import.meta.env.VITE_API_BASE_URL) {
    const controller = new AbortController()
    pending = controller
    try {
      product = await fetchProduct(id, controller.signal)
    } catch {
      if (!controller.signal.aborted) shop.notify('Chưa tải được phiên bản. Vui lòng thử lại.')
      return
    }
    const current = useShop.getState()
    if (
      controller.signal.aborted ||
      current.userId !== shop.userId ||
      current.cartOpen !== shop.cartOpen
    )
      return
  } else if (!product) {
    const demo = products.find((item) => item.id === id)
    if (demo) product = demoDetails(demo)
  }
  if (!product?.variants.length || !visibleProducts([product]).length)
    return shop.notify('Sản phẩm không còn được bán')
  if (action === 'add' && product.variants.length === 1 && !replaceKey) {
    await addCartItem(id, product.variants[0])
    return
  }
  const selectedId = product.variants.find((item) => item.id === variantId && item.stock > 0)?.id
  shop.setQuickView({ product, picking: action === 'add', replaceKey, selectedId })
}
