import { test, expect, type Page } from '@playwright/test'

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

async function login(page: Page, username = 'minhanh') {
  await page.getByLabel('Tên đăng nhập hoặc email').fill(username)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Badmilux123')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.locator('.auth-fields')).toHaveCount(0)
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
  await page.getByRole('button', { name: 'Google', exact: true }).click()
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
