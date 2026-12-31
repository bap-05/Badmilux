import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'

type PaymentMethods = { cod: boolean; stripe: boolean; stripeAvailable?: boolean }
const key = ['payment-methods']
export function usePaymentMethods() {
  return useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      (await api.get<PaymentMethods>('/payments/methods', { signal })).data,
    refetchInterval: 15000,
  })
}

export function usePublishStripe() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (enabled: boolean) =>
      (await api.put<PaymentMethods>('/admin/payment-methods/stripe', { enabled }, { withCredentials: true })).data,
    onSuccess: async (methods) => {
      await cache.cancelQueries({ queryKey: key })
      cache.setQueryData(key, methods)
      await cache.invalidateQueries({ queryKey: key })
    },
  })
}
