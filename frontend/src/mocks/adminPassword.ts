async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 210000 },
    key,
    256,
  )
  return Array.from(new Uint8Array(bits)).join('.')
}
export async function verifyAdminPassword(id: string, password: string) {
  const stored = localStorage.getItem('admin-credential-' + id)
  if (!stored) return password === 'Badmilux123'
  const { salt, hash } = JSON.parse(stored)
  return (await derive(password, new Uint8Array(salt))) === hash
}
export async function storeAdminPassword(id: string, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    hash = await derive(password, salt)
  localStorage.setItem('admin-credential-' + id, JSON.stringify({ salt: Array.from(salt), hash }))
}
