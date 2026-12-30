import { isAxiosError } from 'axios'
import { z } from 'zod'
import { useShop } from '../stores/shop'
import { api } from './api'
import { syncAuth } from './auth'

export const addressApiEnabled =
  Boolean(import.meta.env.VITE_API_BASE_URL) &&
  !(import.meta.env.DEV && import.meta.env.VITE_CART_MODE === 'demo')

const row = z.object({
  id: z.number().int().positive().transform(String),
  name: z.string(),
  phone: z.string(),
  areaCode: z.string().nullable(),
  detail: z.string(),
  isDefault: z.boolean(),
  province: z.string().nullable(),
  ward: z.string().nullable(),
})

const directory = z.record(z.string(), z.record(z.string(), z.string().regex(/^[0-9]{5}$/)))
export type Areas = z.infer<typeof directory>
export type AddressData = { name: string; phone: string; detail: string; areaCode: string }
const config = { withCredentials: true }
const base = '/addresses'

async function authenticated<T>(send: () => Promise<T>) {
  const { userId } = useShop.getState()
  if (!userId) throw new Error('Vui lòng đăng nhập lại.')
  try {
    return await send()
  } catch (err) {
    if (!isAxiosError(err) || err.response?.status !== 401) throw err
    if (useShop.getState().userId === userId) await syncAuth()
    if (useShop.getState().userId !== userId) throw err
    return send()
  }
}

export const listAddresses = (signal: AbortSignal) =>
  authenticated(async () => row.array().parse((await api.get(base, { ...config, signal })).data))

let areaRequest: Promise<Areas> | undefined
export function loadAreas() {
  areaRequest ??= authenticated(async () =>
    directory.parse((await api.get(base + '/areas', config)).data),
  ).catch((error) => {
    areaRequest = undefined
    throw error
  })
  return areaRequest
}

export const addAddress = (data: AddressData, isDefault: boolean) =>
  authenticated(async () => row.parse((await api.post(base, { ...data, isDefault }, config)).data))

export const editAddress = (id: string, data: AddressData) =>
  authenticated(async () => row.parse((await api.patch(base + '/' + id, data, config)).data))

export const deleteAddress = (id: string) =>
  authenticated(async () => {
    await api.delete(base + '/' + id, config)
  })

export const setDefaultAddress = (id: string) =>
  authenticated(async () =>
    row.array().parse((await api.put(base + '/' + id + '/default', null, config)).data),
  )

export function addressError(err: unknown): string {
  const response = isAxiosError(err) ? err.response : undefined
  if (response?.status === 422) return 'Vui lòng kiểm tra tên, số điện thoại và địa chỉ giao hàng.'
  if (response?.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
  if (typeof response?.data?.detail === 'string' && response.data.detail !== 'Not Found')
    return response.data.detail
  return 'Không thể kết nối sổ địa chỉ. Vui lòng tải lại và kiểm tra trước khi thử lại.'
}
