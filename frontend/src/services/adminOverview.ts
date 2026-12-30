import { useQuery } from '@tanstack/react-query'
import { api } from './api'

type Overview = {
  revenue: number
  orders: number
  customers: number
  average: number
  buckets: { key: string; value: number }[]
  tasks: { orders: number; stock: number; payments: number; chats: number }
  recent: { id: number; code: string; name: string; total: number; status: string }[]
  ranking: {
    id: number
    name: string
    brand: string
    photo: string | null
    views: number
    sold: number
    likes: number
  }[]
}

export function useAdminOverview(
  start: string,
  end: string,
  enabled: boolean,
  userId: string | number | null,
) {
  return useQuery({
    queryKey: ['admin-overview', userId, start, end],
    enabled,
    retry: false,
    refetchInterval: 60000,
    queryFn: async ({ signal }) =>
      (
        await api.get<Overview>('/admin/overview', {
          params: { start, end },
          withCredentials: true,
          signal,
          timeout: 20000,
        })
      ).data,
  })
}

export const orderStatusLabels: Record<string, string> = {
  CHO_THANH_TOAN: 'Chờ thanh toán',
  CHO_XAC_NHAN: 'Chờ xác nhận',
  DA_THANH_TOAN: 'Đã thanh toán',
  DANG_DONG_GOI: 'Đang đóng gói',
  DANG_GIAO: 'Đang giao',
  DA_GIAO: 'Đã giao',
  HET_HAN: 'Hết hạn',
  DA_HUY: 'Đã hủy',
  DA_XAC_NHAN: 'Đã xác nhận',
  HOAN_THANH: 'Hoàn thành',
  GIAO_THAT_BAI: 'Giao thất bại',
  HOAN_HANG: 'Hoàn hàng',
}
