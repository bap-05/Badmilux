export const money = (value: number) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)
export const shortDate = (value: string) => new Intl.DateTimeFormat('vi-VN').format(new Date(value))
