import { isAxiosError } from 'axios'
import { useEffect, useState } from 'react'
import { api } from './api'

export type Selection =
  | { source: 'CART'; items: { lineId: number; quantity: number }[] }
  | { source: 'BUY_NOW'; items: { variantId: number; quantity: number }[] }

export type Quote = {
  quoteVersion: string
  total: number
  items: {
    variantId: number
    name: string
    label: string
    image: string | null
    quantity: number
    unitPrice: number
    lineTotal: number
  }[]
}
export type Receipt = { id: number; orderCode: string; total: number; status: string }
const config = { withCredentials: true, timeout: 20000 }

export function checkoutError(error: unknown) {
  if (isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (typeof detail?.message === 'string') return detail.message
    if (error.response?.status === 422)
      return 'Kiểm tra lại tên, số điện thoại và địa chỉ nhận hàng.'
  }
  return 'Không thể kết nối dịch vụ đặt hàng. Vui lòng thử lại.'
}

export function usePreview(selection: Selection | null) {
  const request = selection && JSON.stringify(selection)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ request: string; quote?: Quote; error?: string }>()
  useEffect(() => {
    if (!request) return
    const controller = new AbortController()
    api
      .post<Quote>('/checkout/preview', JSON.parse(request), {
        ...config,
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult({ request, quote: data })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ request, error: checkoutError(error) })
      })
    return () => controller.abort()
  }, [request, attempt])
  return {
    ...(result?.request === request ? result : undefined),
    reload: () => {
      setResult(undefined)
      setAttempt((n) => n + 1)
    },
  }
}

export async function createOrder(selection: Selection, quote: Quote, key: string, data: FormData, paymentMethod: 'COD' | 'STRIPE' = 'COD') {
  return (
    await api.post<Receipt>(
      '/orders',
      {
        ...selection,
        quoteVersion: quote.quoteVersion,
        confirmationKey: key,
        confirmed: true,
        paymentMethod,
        address: {
          name: data.get('name'),
          phone: data.get('phone'),
          areaCode: data.get('areaCode'),
          detail: data.get('detail'),
        },
        note: data.get('note') ?? '',
      },
      config,
    )
  ).data
}

export async function openStripeCheckout(orderId: number) {
  const { data } = await api.post<{ checkout_url: string }>(
    `/payments/stripe/orders/${orderId}/checkout`, {}, config,
  )
  const url = new URL(data.checkout_url)
  if (url.origin !== 'https://checkout.stripe.com') throw new Error('Invalid Stripe Checkout URL')
  window.location.assign(url.href)
}
