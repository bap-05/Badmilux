import axios from 'axios'
import { api } from './api'

export type AuthIdentity = { id: string; name: string; email: string; role: 'customer' | 'admin' }
export type AuthMode = 'login' | 'register' | 'forgot' | 'otp'
export type AuthResult = { identity?: AuthIdentity; nextStep?: 'otp' | 'login'; message?: string }
export interface AuthService {
  submit(mode: AuthMode, fields: Record<string, string>): Promise<AuthResult>
  social(provider: 'Google' | 'Facebook'): Promise<AuthResult>
  resend(): Promise<void>
  logout(): Promise<void>
}

const pendingKey = 'badmilux-pending-registration'
const flowKey = 'badmilux-pending-flow'
export const pendingAuthFlow = () => sessionStorage.getItem(flowKey) === 'forgot' ? 'forgot' : 'register'
const unavailable = () => Promise.reject(new Error('Chức năng này chưa được kết nối.'))
async function post(path: string, data?: unknown) {
  try {
    return (await api.post(path, data, { withCredentials: true, timeout: 20000 })).data
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status
      if (status === 409) throw new Error('Email này đã được đăng ký.')
      if (status === 401) throw new Error('Email hoặc mật khẩu không đúng.')
      if (status === 403) throw new Error('Tài khoản chưa xác minh email hoặc không khả dụng.')
      if (status === 429) throw new Error('Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.')
      if (status === 400) throw new Error('Mã xác thực không đúng hoặc đã hết hạn.')
      if (status === 503) throw new Error('Không thể gửi email lúc này. Vui lòng thử lại sau.')
    }
    throw new Error('Không thể kết nối dịch vụ tài khoản. Vui lòng thử lại.')
  }
}
export const authService: AuthService = {
  async submit(mode, fields) {
    if (mode === 'register') {
      const email = fields.email.trim().toLowerCase()
      sessionStorage.setItem(pendingKey, email)
      sessionStorage.setItem(flowKey, 'register')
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
        email, otp: fields.otp, ...(forgot ? { password: fields.password } : {}),
      })
      sessionStorage.removeItem(pendingKey)
      sessionStorage.removeItem(flowKey)
      return { nextStep: 'login', message: forgot ? 'Đã đổi mật khẩu. Hãy đăng nhập lại.' : 'Email đã được xác minh. Hãy đăng nhập.' }
    }
    if (mode === 'login') {
      const identity: AuthIdentity = await post('/auth/login', { email: fields.email, password: fields.password })
      return { identity }
    }
    return unavailable()
  },
  social: unavailable,
  async resend() {
    const email = sessionStorage.getItem(pendingKey)
    if (!email) throw new Error('Hãy bắt đầu từ trang đăng ký.')
    await post(pendingAuthFlow() === 'forgot' ? '/auth/forgot-password' : '/auth/resend-registration', { email })
  },
  async logout() {
    await post('/auth/logout')
  },
}
