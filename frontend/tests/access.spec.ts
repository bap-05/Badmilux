import { submitLogin, test, expect } from './fixtures'
import type { Page } from '@playwright/test'

test('admin login opens dashboard and storefront exposes the admin entry', async ({ page }) => {
  await page.goto('/dang-nhap')
  await login(page, 'admin')
  await expect(page).toHaveURL(/\/admin$/)
  await expect(page.locator('.metric-card')).toHaveCount(4)
  await page.goto('/')
  await page.getByRole('link', { name: 'Trang quản trị', exact: true }).click()
  await expect(page).toHaveURL(/\/admin$/)
  await page.goto('/tai-khoan')
  await page.getByRole('link', { name: 'Vào trang quản trị', exact: true }).click()
  await expect(page.locator('.admin-sidebar')).toBeVisible()
})

test('admin messages badge updates on new and read messages', async ({ page }) => {
  const identity = { id: '81', name: 'Admin test', email: 'admin@example.test', role: 'admin', permission: 'ADMIN' }
  let unread = 0
  let handoff = false
  let handoffRead = false
  let sendUpdate: (() => void) | undefined
  let inboxLoads = 0
  await page.routeWebSocket('**/api/v1/chat/ws', (socket) => {
    sendUpdate = () => socket.send(JSON.stringify({ type: 'chat.changed' }))
  })
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/staff') || path.endsWith('/auth/session'))
      return route.fulfill({ json: { identity } })
    if (path.endsWith('/admin/notifications')) {
      const stock = { id: '2', text: 'Sắp hết hàng', body: '', level: 'warning', to: '/admin/san-pham', read: false }
      const chat = { id: '3', text: 'Khách yêu cầu hỗ trợ', body: '', level: 'info', to: '/admin/hoi-thoai?id=1', read: handoffRead }
      return route.fulfill({ json: handoff ? [stock, chat] : [stock] })
    }
    if (path.endsWith('/admin/notifications/3/read')) {
      handoffRead = true
      return route.fulfill({ status: 204 })
    }
    if (path.endsWith('/chat/inbox')) {
      inboxLoads++
      return route.fulfill({ json: [{ id: 1, name: 'Khách test', unread, online: false }] })
    }
    if (path.endsWith('/chat/inbox/1')) {
      return route.fulfill({ json: {
        id: 1, status: 'NHAN_VIEN_DANG_XU_LY', has_more: false,
        messages: unread ? [{
          id: 2, sender: 'KHACH', text: 'Shop ơi', read: false,
          sent_at: '2026-01-01T12:00:00Z', products: [], links: [],
        }] : [],
      } })
    }
    if (path.endsWith('/chat/threads/1/read')) {
      unread = 0
      return route.fulfill({ json: { ok: true } })
    }
    return route.fallback()
  })

  await page.goto('/admin')
  const menu = page.locator('.admin-sidebar')
  const badge = menu.locator('.admin-chat-unread')
  await expect(menu.getByRole('link', { name: 'Tin nhắn', exact: true })).toBeVisible()
  await expect.poll(() => inboxLoads).toBeGreaterThan(0)
  await expect.poll(() => Boolean(sendUpdate)).toBe(true)
  await expect(badge).toHaveCount(0)
  const bell = page.getByRole('button', { name: 'Thông báo', exact: true })
  await expect(bell.locator('sup')).toHaveText('1')

  unread = 2
  handoff = true
  sendUpdate?.()
  await expect(badge).toHaveText('2')
  await expect(bell.locator('sup')).toHaveText('2')
  await bell.click()
  await expect(page.getByRole('link', { name: /Khách yêu cầu hỗ trợ/ })).toHaveCount(1)
  await page.getByRole('link', { name: /Khách yêu cầu hỗ trợ/ }).click()
  await expect(page.getByRole('heading', { name: 'Tin nhắn', exact: true })).toBeVisible()
  await expect(badge).toHaveCount(0)
  await expect(bell.locator('sup')).toHaveText('1')
})

async function login(page: Page, username = 'minhanh') {
  await submitLogin(page, username === 'admin' ? 'admin@example.test' : 'buyer@example.test')
}

test('guest routes are gated and customer cannot open admin', async ({ page }) => {
  for (const path of [
    '/gio-hang',
    '/thanh-toan',
    '/tai-khoan/dia-chi',
    '/tai-khoan/don-hang',
    '/dat-hang-thanh-cong/unknown',
    '/admin',
  ]) {
    await page.goto(path)
    await expect(page).toHaveURL(/dang-nhap\?next=/)
    await expect(page.locator('.account-content, .admin-sidebar')).toHaveCount(0)
  }
  await login(page)
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'ELEVATE YOUR GAME.' })).toBeVisible()
  await page.goto('/admin/don-hang')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.admin-sidebar')).toHaveCount(0)
})

test('guest add-to-cart asks for login, restores route, logout hides data', async ({ page }) => {
  await page.goto('/san-pham/astrox-100')
  await page.getByRole('button', { name: '4U / G5', exact: true }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Đăng nhập để tiếp tục')
  await page.getByRole('dialog').getByRole('link', { name: 'Đăng nhập', exact: true }).click()
  await login(page)
  await expect(page).toHaveURL(/san-pham\/astrox-100$/)
  await page.getByRole('button', { name: '4U / G5', exact: true }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng', exact: true }).click()
  await page.goto('/tai-khoan')
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await expect(page).toHaveURL(/dang-nhap/)
  await submitLogin(page, 'other@example.test')
  await expect(page).toHaveURL(/\/tai-khoan$/)
  await page.goto('/gio-hang')
  await expect(page.getByRole('heading', { name: 'Giỏ hàng của bạn đang trống' })).toBeVisible()
  await page.goto('/tai-khoan/don-hang/BL-DEMO-001')
  await expect(page.getByRole('heading', { name: 'Không tìm thấy đơn hàng' })).toBeVisible()
  await page.goto('/tai-khoan')
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await login(page)
  await page.goto('/gio-hang')
  await expect(page.locator('main')).toContainText('Astrox 100 ZZ')
})

test('Menu tài khoản chỉ đăng xuất phiên hiện tại', async ({ page }) => {
  const identity = { id: 'test-logout', name: 'Test', email: 'logout@example.test', role: 'customer' }
  const requests: string[] = []
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/session')) {
      return route.fulfill({ json: { identity: requests.length ? null : identity } })
    }
    if (path.includes('/auth/logout')) {
      requests.push(route.request().method() + ' ' + path)
      return route.fulfill({ json: { ok: true } })
    }
    return route.abort()
  })
  await page.goto('/tai-khoan/don-hang')
  const menu = page.locator('.account-sidebar nav')
  await expect(menu.getByRole('button')).toHaveCount(1)
  await menu.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await expect(page).toHaveURL(/\/dang-nhap$/)
  expect(requests).toEqual(['POST /api/v1/auth/logout'])
})

test('direct OTP cannot create a session; failed payment preserves cart', async ({ page }) => {
  await page.goto('/xac-thuc-otp')
  await page.getByLabel('Mã xác thực 6 chữ số').fill('123456')
  await page.getByRole('button', { name: 'Xác nhận mã' }).click()
  await expect(page.getByRole('alert')).toContainText('Hãy bắt đầu')
  await page.goto('/dang-nhap')
  await login(page)
  await page.goto('/san-pham/astrox-100')
  await page.getByRole('button', { name: '4U / G5', exact: true }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng', exact: true }).click()
  await page.goto('/gio-hang')
  await page.locator('.cart-line').getByRole('checkbox').check()
  await page.getByRole('link', { name: 'Thanh toán', exact: true }).click()
  await page.getByRole('radio', { name: /Stripe/ }).check()
  await page.getByLabel('Trạng thái thanh toán').selectOption('failed')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Xác nhận đơn hàng' }).click()
  await expect(page.getByRole('alert')).toContainText('thất bại')
  await page.goto('/gio-hang')
  await expect(page.locator('main')).toContainText('Astrox 100 ZZ')
})
