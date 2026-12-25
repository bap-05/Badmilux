import greenAthlete from '../assets/athlete-green-cutout.png'
import creamAthlete from '../assets/athlete-cream.png'
import sageAthlete from '../assets/athlete-sage.png'
import oliveAthlete from '../assets/athlete-olive.png'
import ivoryAthlete from '../assets/athlete-ivory.png'
export const athletes = [
  {
    image: greenAthlete,
    name: 'Lối chơi mạnh mẽ',
    subtitle: 'POWER IN EVERY SHOT',
    products: ['astrox-100', 'court-shirt', 'power-cushion'],
  },
  {
    image: creamAthlete,
    name: 'Lối chơi linh hoạt',
    subtitle: 'MOVE YOUR OWN WAY',
    products: ['nanoflare-800', 'court-shirt', 'wave-claw'],
  },
  {
    image: sageAthlete,
    name: 'Lối chơi toàn diện',
    subtitle: 'READY FOR EVERY RALLY',
    products: ['aeronaut-9000', 'court-shirt', 'power-cushion'],
  },
  {
    image: oliveAthlete,
    name: 'Lối chơi tốc độ',
    subtitle: 'FIND YOUR MOMENT',
    products: ['nanoflare-800', 'court-shirt', 'power-cushion'],
  },
  {
    image: ivoryAthlete,
    name: 'Khởi đầu tự tin',
    subtitle: 'YOUR GAME STARTS HERE',
    products: ['arcsaber-7', 'court-shirt', 'wave-claw'],
  },
]

export const bannerKey = 'badmilux-banner-live'
export type LookProduct = { id: string; name: string; brand: string; price: number; image: string }
export type Slide = { index: number; custom: string; items?: LookProduct[] }
export const initialBanner = {
  title: 'ELEVATE YOUR GAME.',
  description: 'Nâng tầm cuộc chơi. Khẳng định phong cách.',
  eyebrow: 'BADMILUX / THE COURT CLUB',
  buttons: [
    { label: 'Khám phá ngay', url: '/san-pham' },
    { label: 'Tìm vợt phù hợp', url: '/tu-van' },
  ],
  seconds: 0,
  slides: athletes.map((_, index): Slide => ({ index, custom: '' })),
}
export type Banner = typeof initialBanner
export function published(): Banner {
  try {
    return JSON.parse(localStorage.getItem(bannerKey) || 'null') ?? initialBanner
  } catch {
    return initialBanner
  }
}
export function validUrl(url: string) {
  if (url.includes('\\') || /\s/.test(url)) return false
  try {
    const target = new URL(url, window.location.origin)
    return (
      (url.startsWith('/') && target.origin === window.location.origin) ||
      url.startsWith('https://')
    )
  } catch {
    return false
  }
}
