import { api } from './api'
import type { RacketSuggestion } from './advice'

export const advisorSteps = [
  {
    id: 'level',
    title: 'Bạn chơi cầu lông ở trình độ nào?',
    label: 'Trình độ',
    options: ['Mới bắt đầu', 'Chơi thường xuyên', 'Thi đấu phong trào'],
    values: ['beginner', 'regular', 'competitive'],
  },
  {
    id: 'style',
    title: 'Bạn thích lối chơi nào?',
    label: 'Lối chơi',
    options: ['Tấn công', 'Phòng thủ', 'Toàn diện'],
    values: ['attack', 'defense', 'all_round'],
  },
  {
    id: 'wrist',
    title: 'Bạn cảm thấy lực cổ tay của mình thế nào?',
    label: 'Lực cổ tay',
    options: ['Cần trợ lực', 'Trung bình', 'Khỏe, kiểm soát tốt'],
    values: ['assisted', 'average', 'strong'],
  },
  {
    id: 'game',
    title: 'Bạn thường đánh đơn hay đánh đôi?',
    label: 'Hình thức',
    options: ['Đánh đơn', 'Đánh đôi', 'Cả hai'],
    values: ['singles', 'doubles', 'both'],
  },
  {
    id: 'price',
    title: 'Bạn muốn tìm vợt trong tầm giá nào?',
    label: 'Giá vợt',
    options: ['Dưới 1.500.000 ₫', '1.500.000 – dưới 3.000.000 ₫', '3.000.000 – 4.500.000 ₫', 'Trên 4.500.000 ₫'],
    values: ['under_1500', '1500_to_3000', '3000_to_4500', 'over_4500'],
  },
] as const

type AdvisorStep = (typeof advisorSteps)[number]
export type RacketProfile = {
  [Step in AdvisorStep as Step['id']]: Step['values'][number]
}
export type FinderResult = { answer: string; products: RacketSuggestion[] }

export function toRacketProfile(answers: number[]): RacketProfile {
  return Object.fromEntries(
    advisorSteps.map((step, index) => [step.id, step.values[answers[index]]]),
  ) as RacketProfile
}

export async function findRackets(profile: RacketProfile, signal: AbortSignal) {
  const { data } = await api.post<FinderResult>('/advice/rackets/find', profile, { signal, timeout: 10000 })
  return data
}
