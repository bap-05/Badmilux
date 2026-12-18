export type AuthIdentity = { id: string; name: string; email: string; role: 'customer' | 'admin' }
export type AuthMode = 'login' | 'register' | 'forgot' | 'otp'
export type AuthResult = { identity?: AuthIdentity; nextStep?: 'otp' | 'login' }
export interface AuthService {
  submit(mode: AuthMode, fields: Record<string, string>): Promise<AuthResult>
  social(provider: 'Google' | 'Facebook'): Promise<AuthResult>
  resend(): Promise<void>
}

// Replace this adapter with the agreed backend contract; presentation stays unchanged.
// Local fixtures are only loaded by the development server, never as live authentication.
const unavailable = () =>
  Promise.reject(new Error('Dịch vụ tài khoản chưa sẵn sàng. Vui lòng thử lại sau.'))
export const authService: AuthService = import.meta.env.DEV
  ? {
      submit: async (...args) => (await import('../mocks/auth')).localAuth.submit(...args),
      social: async (...args) => (await import('../mocks/auth')).localAuth.social(...args),
      resend: async () => (await import('../mocks/auth')).localAuth.resend(),
    }
  : { submit: unavailable, social: unavailable, resend: unavailable }
