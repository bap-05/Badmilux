import { useShop } from '../stores/shop'
import { safeReturn } from '../routes/RequireSession'
export type AuthIdentity = {
  id: string
  name: string
  email: string
  role: 'customer' | 'admin'
  permission?: string
  label?: string
  avatar?: string
}
export type AuthMode = 'login' | 'register' | 'forgot' | 'otp'
export type AuthResult = { identity?: AuthIdentity; nextStep?: 'otp' | 'login' }
export interface AuthService {
  submit(mode: AuthMode, fields: Record<string, string>): Promise<AuthResult>
  social(provider: 'Google' | 'Facebook'): Promise<AuthResult>
  resend(): Promise<void>
}

const base =
  (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '') +
  '/auth/'
async function call(path: string, data?: Record<string, string>) {
  const response = await fetch(base + path, {
    signal: AbortSignal.timeout(12000),
    credentials: 'include',
    cache: 'no-store',
    ...(data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {}),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw Object.assign(
      new Error(typeof body.detail === 'string' ? body.detail : 'Không thể xác thực tài khoản.'),
      { status: response.status },
    )
  }
  return response.json()
}
export const authService: AuthService = {
  submit(mode, fields) {
    if (mode !== 'login' && mode !== 'register')
      throw new Error('Khôi phục mật khẩu qua email chưa được cấu hình.')
    return call(mode, fields)
  },
  async social(provider) {
    sessionStorage.setItem(
      'auth-next',
      safeReturn(new URLSearchParams(location.search).get('next')),
    )
    location.assign(base + provider.toLowerCase() + '/start')
    return {}
  },
  async resend() {
    throw new Error('Chưa cấu hình gửi mã.')
  },
}
async function check(path: string) {
  try {
    return await call(path)
  } catch (e) {
    if ((e as { status: number }).status !== 401) throw e
    try {
      await call('refresh', {})
    } catch (err) {
      if ((err as { status: number }).status !== 401) throw err
      return call(path)
    }
    return call(path)
  }
}
export async function teamRequest(path = '', data?: Record<string, string>) {
  if (!data) return check(path ? 'team/' + path : 'team')
  try {
    return await call('team/' + path, data)
  } catch (e) {
    if ((e as { status: number }).status !== 401) throw e
    await check('me')
    return call('team/' + path, data)
  }
}
export const listAccounts = () => check('accounts')
export async function logout(all = false) {
  try {
    if (all) await check('me')
    await call(all ? 'logout-all' : 'logout', {})
    useShop.getState().signIn(false)
    location.replace('/dang-nhap')
  } catch {
    useShop.getState().notify('Đăng xuất chưa thành công. Hãy thử lại.')
  }
}
export async function syncAuth(initial = false) {
  const shop = useShop.getState()
  try {
    const { identity } = await check(location.pathname.startsWith('/admin') ? 'staff' : 'session')
    if (!identity) {
      if (initial || shop.userId) shop.signIn(false)
      return
    }
    if (initial || shop.userId !== identity.id || shop.permission !== identity.permission)
      shop.signIn(true, identity)
    if (
      initial &&
      location.pathname === '/dang-nhap' &&
      new URLSearchParams(location.search).get('oauth') === 'ok'
    ) {
      const next = safeReturn(sessionStorage.getItem('auth-next'))
      sessionStorage.removeItem('auth-next')
      history.replaceState(
        null,
        '',
        identity.role === 'admin' && next === '/tai-khoan' ? '/admin' : next,
      )
    }
  } catch (e) {
    if ((e as { status: number }).status === 403 && location.pathname.startsWith('/admin')) {
      location.replace('/')
      return
    }
    if (initial || (e as { status: number }).status === 401) shop.signIn(false)
  }
}
