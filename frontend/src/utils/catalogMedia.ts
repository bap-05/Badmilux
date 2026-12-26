import legacyMedia from './legacyMedia.json'

const base = 'https://res.cloudinary.com/ir29waa7/image/upload/'
const legacyAssets: Record<string, string> = legacyMedia

export function catalogMediaUrl(url: string) {
  const asset = Object.hasOwn(legacyAssets, url) ? legacyAssets[url] : undefined
  return asset ? base + asset : url
}

export const editorialImage = base + 'badmilux-bo-suu-tap-vot.png'
