import { isAxiosError } from 'axios'
import { z } from 'zod'
import { api } from './api'

// A failed request must never switch a signed-in customer to the demo cart.
export const cartApiEnabled =
  Boolean(import.meta.env.VITE_API_BASE_URL) &&
  !(import.meta.env.DEV && import.meta.env.VITE_CART_MODE === 'demo')

const amount = z.number().int().nonnegative()
const id = z.number().int().positive()
export const snapshot = z.object({
  totalQuantity: amount,
  subtotal: amount,
  items: z.array(
    z.object({
      category: z.string().optional(),
      isGrip: z.boolean().optional(),
      minimum: z.number().nullish(),
      maximum: z.number().nullish(),
      fee: amount.nullish(),
      gripFee: amount.nullish(),
      designSummary: z.string().nullish(),
      lineId: id,
      variantId: id,
      sku: z.string(),
      slug: z.string(),
      name: z.string(),
      label: z.string(),
      image: z.string().nullable(),
      quantity: id,
      available: amount,
      unitPrice: amount,
      lineTotal: amount,
      canCheckout: z.boolean(),
      issueCode: z
        .enum(['DESIGN_UNAVAILABLE', 'NOT_FOR_SALE', 'OUT_OF_STOCK', 'INSUFFICIENT_STOCK'])
        .nullable(),
    }),
  ),
})

export type CartSnapshot = z.infer<typeof snapshot>
export type CartItem = CartSnapshot['items'][number]

const config = { withCredentials: true }

export async function fetchCart(signal: AbortSignal) {
  return snapshot.parse((await api.get('/cart', { ...config, signal })).data)
}

export type Design = {
  stringId: number
  gripId?: number
  tension: number
  stringColor: string
  gripColor?: string
  note: string
}
export async function addItem(variantId: number, quantity: number, design?: Design) {
  return snapshot.parse(
    (await api.post('/cart/items', { variantId, quantity, design }, config)).data,
  )
}

export type Bundle = { stringLineId?: number; gripLineId?: number; tension?: number; note: string }
export async function bundleItem(id: number, body: Bundle) {
  return snapshot.parse((await api.post('/cart/items/' + id + '/service', body, config)).data)
}

export async function changeQuantity(lineId: number, quantity: number) {
  return snapshot.parse((await api.patch(`/cart/items/${lineId}`, { quantity }, config)).data)
}

export async function deleteItem(lineId: number) {
  return snapshot.parse((await api.delete(`/cart/items/${lineId}`, config)).data)
}

export function cartFailure(error: unknown) {
  const response = isAxiosError(error) ? error.response : undefined
  const detail = response?.data?.detail
  const message = typeof detail === 'string' ? detail : detail?.message
  return {
    status: response?.status,
    message:
      typeof message === 'string' && message !== 'Not Found'
        ? message
        : 'Không thể đồng bộ giỏ hàng. Vui lòng tải lại giỏ.',
  }
}
