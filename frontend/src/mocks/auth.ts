import { useShop } from '../stores/shop'
import type { AuthService } from '../services/auth'
type Pending = { name: string; email: string; flow: string; expires: number; attempts: number }
const key = 'badmilux-pending-otp'
function pending(): Pending | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 300))
export const localAuth: AuthService = {
  async logout() {},
  async submit(mode, fields) {
    await pause()
    const email = (fields.email ?? '').trim().toLowerCase()
    if (mode === 'register' || mode === 'forgot') {
      if (mode === 'register' && fields.password !== fields.confirm)
        throw new Error('Mật khẩu xác nhận chưa khớp.')
      if (
        mode === 'register' &&
        (useShop.getState().accounts[`email:${email}`] ||
          ['minhanh@example.com', 'admin@badmilux.demo'].includes(email))
      )
        throw new Error('Email đã được sử dụng. Vui lòng đăng nhập.')
      sessionStorage.setItem(
        key,
        JSON.stringify({
          name: fields.name || 'Khách hàng',
          email,
          flow: mode,
          expires: Date.now() + 300000,
          attempts: 0,
        }),
      )
      return { nextStep: 'otp' }
    }
    if (mode === 'otp') {
      const value = pending()
      if (!value)
        throw new Error('Hãy bắt đầu từ đăng ký hoặc quên mật khẩu để yêu cầu mã xác thực.')
      if (value.expires < Date.now() || value.attempts >= 5)
        throw new Error('Mã đã hết hạn hoặc vượt quá số lần thử. Vui lòng yêu cầu mã mới.')
      if (fields.otp !== '123456') {
        sessionStorage.setItem(key, JSON.stringify({ ...value, attempts: value.attempts + 1 }))
        throw new Error('Mã xác thực không chính xác. Vui lòng kiểm tra lại.')
      }
      sessionStorage.removeItem(key)
      return value.flow === 'forgot'
        ? { nextStep: 'login' }
        : {
            identity: {
              id: `email:${value.email}`,
              name: value.name,
              email: value.email,
              role: 'customer',
            },
          }
    }
    const { readAdminTeam } = await import('../pages/AdminTeam')
    const team = readAdminTeam(),
      alias = email === 'admin' || email === 'admin@badmilux.demo'
    const member = team.people.find(
      (p) => p.id === (alias ? team.owner : '') || (!alias && p.email.toLowerCase() === email),
    )
    if (
      member &&
      (member.id === team.owner ||
        team.managers.includes(member.id) ||
        (team.temp?.id === member.id &&
          team.temp.start <= Date.now() &&
          Date.now() < team.temp.end))
    ) {
      const { verifyAdminPassword } = await import('./adminPassword')
      if (
        member.status !== 'Hoạt động' ||
        !(await verifyAdminPassword(member.id, fields.password || ''))
      )
        throw Error('Tên đăng nhập hoặc mật khẩu không chính xác.')
      sessionStorage.setItem('admin-preview', member.id)
      return { identity: { id: member.id, name: member.name, email: member.email, role: 'admin' } }
    }
    if (alias || fields.password !== 'Badmilux123')
      throw new Error('Tên đăng nhập hoặc mật khẩu không chính xác.')
    if (email === 'minhanh' || email === 'minhanh@example.com')
      return {
        identity: {
          id: 'customer-demo',
          name: 'Nguyễn Minh Anh',
          email: 'minhanh@example.com',
          role: 'customer',
        },
      }
    const account = useShop.getState().accounts[`email:${email}`]
    if (!account) throw new Error('Tên đăng nhập hoặc mật khẩu không chính xác.')
    return {
      identity: { id: `email:${email}`, name: account.profile.name, email, role: 'customer' },
    }
  },
  async social(provider) {
    await pause()
    return {
      identity: {
        id: `social:${provider}`,
        name: `Khách ${provider}`,
        email: `${provider.toLowerCase()}@example.com`,
        role: 'customer',
      },
    }
  },
  async resend() {
    await pause()
    const value = pending()
    if (!value) throw new Error('Hãy bắt đầu từ đăng ký hoặc quên mật khẩu.')
    sessionStorage.setItem(
      key,
      JSON.stringify({ ...value, expires: Date.now() + 300000, attempts: 0 }),
    )
  },
}
