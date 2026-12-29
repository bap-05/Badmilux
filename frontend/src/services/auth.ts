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
export type AuthResult = { identity?: AuthIdentity; nextStep?: 'otp' | 'login'; message?: string }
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
    signal: AbortSignal.timeout(40000),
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
const pendingKey = 'badmilux-pending-registration'
const flowKey = 'badmilux-pending-flow'
export const pendingAuthFlow = () =>
  sessionStorage.getItem(flowKey) === 'forgot' ? 'forgot' : 'register'
const unavailable = () => Promise.reject(new Error('Chức năng này chưa được kết nối.'))
async function post(path: string, data: Record<string, string>) {
  try {
    return await call(path.replace('/auth/', ''), data)
  } catch (err) {
    const status = (err as { status?: number }).status
    if (status === 409) throw new Error('Email này đã được đăng ký.', { cause: err })
    if (status === 400) throw new Error('Mã xác thực không đúng hoặc đã hết hạn.', { cause: err })
    if (status === 503)
      throw new Error('Không thể gửi thư xác minh lúc này. Hãy thử gửi lại mã.', { cause: err })
    if (status === 429 && path.includes('resend'))
      throw new Error('Vui lòng chờ 60 giây trước khi gửi lại mã.', { cause: err })
    throw err
  }
}
export const authService: AuthService = {
  async submit(mode, fields) {
    if (mode === 'register') {
      const email = fields.email.trim().toLowerCase()
      sessionStorage.setItem(pendingKey, email)
      sessionStorage.setItem(flowKey, 'register')
      const invite = new URLSearchParams(location.hash.slice(1)).get('invite')
      if (invite) {
        await call('team/accept', { name: fields.name, email, password: fields.password, invite })
        sessionStorage.removeItem(pendingKey)
        sessionStorage.removeItem(flowKey)
        return { nextStep: 'login', message: 'Đã nhận lời mời. Hãy đăng nhập.' }
      }
      await post('/auth/register', { name: fields.name, email, password: fields.password })
      return { nextStep: 'otp' }
    }
    if (mode === 'forgot') {
      const email = fields.email.trim().toLowerCase()
      sessionStorage.setItem(pendingKey, email)
      sessionStorage.setItem(flowKey, 'forgot')
      await post('/auth/forgot-password', { email })
      return { nextStep: 'otp' }
    }
    if (mode === 'otp') {
      const email = sessionStorage.getItem(pendingKey)
      if (!email) throw new Error('Hãy bắt đầu từ trang đăng ký hoặc quên mật khẩu.')
      const forgot = pendingAuthFlow() === 'forgot'
      await post(forgot ? '/auth/reset-password' : '/auth/verify-registration', {
        email,
        otp: fields.otp,
        ...(forgot ? { password: fields.password } : {}),
      })
      sessionStorage.removeItem(pendingKey)
      sessionStorage.removeItem(flowKey)
      return {
        nextStep: 'login',
        message: forgot
          ? 'Đã đổi mật khẩu. Hãy đăng nhập lại.'
          : 'Email đã được xác minh. Hãy đăng nhập.',
      }
    }
    if (mode === 'login') {
      const { identity } = await post('/auth/login', {
        email: fields.email,
        password: fields.password,
      })
      return { identity }
    }
    return unavailable()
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
    const email = sessionStorage.getItem(pendingKey)
    if (!email) throw new Error('Hãy bắt đầu từ trang đăng ký.')
    await post(
      pendingAuthFlow() === 'forgot' ? '/auth/forgot-password' : '/auth/resend-registration',
      { email },
    )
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
