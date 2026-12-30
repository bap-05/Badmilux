export type RacketSuggestion = {
  slug: string
  name: string
  sku: string
  variant: string
  price: number
  stock: number
  evidence: Record<string, string>
  image?: string | null
}

export type AdviceLink = {
  label: string
  href: string
}
