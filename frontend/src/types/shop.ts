export type Category =
  'Vợt cầu lông' | 'Giày cầu lông' | 'Trang phục' | 'Dây cước' | 'Túi đựng vợt' | 'Phụ kiện'
export type Product = {
  id: string
  name: string
  brand: string
  category: Category
  price: number
  originalPrice: number
  color: string
  accent: string
  tag?: string
  style: string
  weight: string
  balance: string
  flex: string
  description: string
  stock: number
  power: number
  control: number
  speed: number
}
export type CartLine = {
 name?:string
 unitPrice?:number
 lineTotal?:number
  key: string
  productId: string
  quantity: number
  variant: string
  extraPrice: number
}
export type Address = {
  id: string
  name: string
  phone: string
  detail: string
  isDefault: boolean
}
export type DemoOrder = {
  userId?: string
  phone?: string
  note?: string
  paymentStatus?: string
  id: string
  date: string
  status: string
  total: number
  items: CartLine[]
  name: string
  address: string
  payment: string
}
