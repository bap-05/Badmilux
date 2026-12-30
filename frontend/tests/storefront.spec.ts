import { submitLogin, test, expect } from './fixtures'
import type { Page } from '@playwright/test'
import type { ChatMessage } from '../src/services/chat'

async function login(page: Page, username = 'minhanh') {
  await page.goto('/dang-nhap')
  await submitLogin(page, username === 'admin' ? 'admin@example.test' : 'buyer@example.test')
  await expect(page).toHaveURL(username === 'admin' ? /admin$/ : /tai-khoan$/)
}

async function selectLocation(page:Page){
  const city = page.getByRole('combobox',{name:'Tỉnh/Thành phố'})
  await city.fill('hue')
  await city.press('Enter')
  await expect(city).toHaveValue('Thành phố Huế')
  const ward = page.getByRole('combobox',{name:'Phường/Xã'})
  await ward.fill('an cuu')
  await page.getByRole('option',{name:'Phường An Cựu'}).click()
  await expect(ward).toHaveValue('Phường An Cựu')
}

test('responsive demo homepage at all requested sizes', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const backendRequests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes(':8000') || request.url().includes('/api/'))
      backendRequests.push(request.url())
  })
  for (const width of [375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'ELEVATE YOUR GAME.' })).toBeVisible()
    await page.evaluate(async () => {
      await document.fonts.ready
      window.scrollTo(0, document.body.scrollHeight)
    })
    await page.waitForTimeout(300)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(250)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `overflow at ${width}`,
    ).toBeTruthy()
    await page.screenshot({ path: `qa/home-${width}.png`, fullPage: true })
  }
  expect(errors).toEqual([])
  expect(backendRequests.some(url => url.endsWith('/auth/session'))).toBe(true)
})

for (const width of [1440, 375]) {
  test(`racket catalog opens the chat finder at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    const rackets = '/san-pham?category=' + encodeURIComponent('Vợt cầu lông')
    await page.goto(rackets)

    const desktopMenu = page.getByRole('navigation', { name: 'Điều hướng chính', includeHidden: true })
    await expect(desktopMenu.getByText('Tìm vợt của bạn', { exact: true })).toHaveCount(0)
    await expect(desktopMenu.getByText('Racket Studio', { exact: true })).toHaveCount(1)
    if (width === 375) {
      await page.getByRole('button', { name: 'Mở menu' }).click()
      const mobileMenu = page.getByRole('dialog', { name: 'Khám phá Badmilux' })
      await expect(mobileMenu).toBeVisible()
      await expect(mobileMenu.getByText('Tìm vợt của bạn', { exact: true })).toHaveCount(0)
      await expect(mobileMenu.getByRole('link', { name: 'Racket Studio', exact: true })).toBeVisible()
      await mobileMenu.getByRole('button', { name: 'Đóng', exact: true }).click()
      await expect(mobileMenu).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Bộ lọc', exact: true })).toBeVisible()
    }

    const advice = page.getByRole('button', { name: 'Chưa biết chọn vợt nào?' })
    await expect(advice).toBeVisible()
    const url = page.url()
    await advice.click()
    const chat = page.getByRole('dialog', { name: 'Badmilux Companion' })
    await expect(chat.locator('.chat-links').getByText('Racket Studio', { exact: true })).toHaveCount(0)
    await expect(chat.getByRole('button', { name: 'Đóng cửa sổ chat' })).toHaveCount(0)
    const finder = chat.getByRole('region', { name: 'Tìm vợt của bạn' })
    await expect(finder).toBeVisible()
    await expect(finder.getByRole('button', { name: 'Mới bắt đầu' })).toBeFocused()
    await expect(page).toHaveURL(url)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()

    await finder.getByRole('button', { name: 'Đóng phần tìm vợt' }).click()
    await chat.getByRole('button', { name: 'Tìm vợt', exact: true }).click()
    await expect(finder).toBeVisible()
    await chat.getByRole('heading', { name: 'Badmilux Companion' }).click()
    await expect(finder).toBeVisible()
    await page.mouse.click(2, 2)
    await expect(chat).toHaveCount(0)
    await expect(page).toHaveURL(url)
    await page.getByRole('button', { name: 'Trợ lý mua sắm', exact: true }).click()
    await expect(chat).toBeVisible()
    await page.getByRole('button', { name: 'Đóng trợ lý mua sắm' }).click()
    await expect(chat).toHaveCount(0)

    await page.goto('/san-pham?category=' + encodeURIComponent('Giày cầu lông'))
    await expect(advice).toHaveCount(0)
    await page.goto('/san-pham')
    await expect(advice).toHaveCount(0)
  })
}

test('search, filters, comparison, favorites persistence, quick view and cart drawer', async ({
  page,
}) => {
  await login(page)
  await page.goto('/san-pham')
  await page.getByRole('radio', { name: 'Giày cầu lông', exact: true }).click()
  await expect(page.locator('.product-card')).toHaveCount(2)
  await page.getByRole('button', { name: 'Đặt lại' }).click()
  await page.getByLabel('Sắp xếp').selectOption('price-asc')
  await expect(page.locator('.product-card h3').first()).toHaveText('Super Grap · 3 cuộn')
  await page.goto('/tim-kiem?q=astrox')
  await expect(page.locator('.product-card')).toHaveCount(1)
  await page.getByRole('button', { name: 'Yêu thích Astrox 100 ZZ', exact: true }).click()
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Yêu thích Astrox 100 ZZ', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.product-card').hover()
  await page.getByRole('button', { name: 'Xem nhanh Astrox 100 ZZ' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'So sánh Astrox 100 ZZ', exact: true }).click()
  await page.getByRole('link', { name: 'So sánh ngay' }).click()
  await expect(page.locator('.comparison-card')).toHaveCount(1)
  await page.goto('/san-pham/astrox-100')
  await page.getByRole('button', { name: '3U / G5', exact: true }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng', exact: true }).click()
  await page.getByRole('button', { name: 'Giỏ hàng (1)', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('3U / G5')
  await page.getByRole('button', { name: 'Tăng Astrox 100 ZZ' }).click()
  await expect(page.getByRole('dialog').locator('.quantity')).toContainText('2')
  await page.keyboard.press('Escape')
  await page.goto('/yeu-thich')
  await expect(page.locator('.product-card')).toHaveCount(1)
})

test('checkout makes a local demo order and clears cart', async ({ page }) => {
  await login(page)
  await page.goto('/san-pham/astrox-100')
  await page.getByRole('button', { name: '4U / G5', exact: true }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng', exact: true }).click()
  await page.goto('/gio-hang')
  await page.locator('.cart-line').getByRole('checkbox').check()
  await expect(page.locator('.order-summary .total')).toContainText('4.590.000')
  await page.getByRole('link', { name: 'Thanh toán', exact: true }).click()
  await page.getByRole('radio', { name: 'Thẻ ngân hàng', exact: false }).check()
  await expect(page.locator('.demo-card')).toBeVisible()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Xác nhận đơn hàng' }).click()
  await expect(page).toHaveURL(/dat-hang-thanh-cong/)
  await expect(page.locator('.success-order')).toContainText('4.590.000')
  await page.getByRole('link', { name: 'Xem đơn hàng' }).click()
  await expect(page.locator('.account-content')).toContainText('Astrox 100 ZZ')
  await page.goto('/gio-hang')
  await expect(page.getByRole('heading', { name: 'Giỏ hàng của bạn đang trống' })).toBeVisible()
})

test('admin delivery waits for customer receipt and cancellation restores stock', async ({ page }) => {
  await login(page, 'admin')
  const confirm = () => page.locator('.decision-box .accept').click()
  const create = async () => {
    await page.goto('/admin/don-hang')
    await page.getByRole('button', { name: 'Thêm đơn hàng' }).click()
    const cards = page.locator('.order-products button')
    await cards.first().click()
    await cards.nth(1).click()
    await page.getByLabel('Họ tên', { exact: true }).fill('Nguyễn An')
    await page.getByLabel('Điện thoại', { exact: true }).fill('0912345678')
    await selectLocation(page)
    await page.getByLabel('Địa chỉ chi tiết').fill('12 Đường Số 5')
    await page.getByRole('button', { name: 'Tạo đơn hàng' }).click()
    await expect(page).toHaveURL(/\?id=/)
  }
  const stock = () => page.evaluate(() => Number(JSON.parse(localStorage['badmilux-admin-san-pham'])[0].stock))
  const state = page.locator('.order-state').first()
  await create()
  for (const status of ['Đã xác nhận', 'Đang chuẩn bị', 'Đang giao', 'Đã giao']) {
    await state.selectOption(status)
    await confirm()
    await expect(state).toHaveValue(status)
  }
  await expect(state.locator('option[value="Hoàn thành"]')).toHaveCount(0)
  const token = await page.evaluate(() => JSON.parse(localStorage['badmilux-admin-don-hang'])[0].token)
  await page.goto('/nhan-hang/' + token)
  await page.getByRole('button', { name: 'Đã nhận được hàng' }).click()
  await confirm()
  await expect(page.getByRole('button', { name: 'Đã nhận được hàng' })).toHaveCount(0)
  const before = await stock()
  await create()
  await page.goto('/admin/don-hang')
  await state.selectOption('Đã xác nhận')
  await confirm()
  await expect.poll(stock).toBe(before - 1)
  await state.selectOption('Đã hủy')
  await confirm()
  await expect.poll(stock).toBe(before)
})

test('admin tabs preserve the shell and support a single banner model', async ({ page }) => {
  await login(page, 'admin')
  const sidebar = await page.locator('.admin-sidebar').elementHandle()
  await page.locator('a[href="/admin/email"]').first().click()
  await expect(page.locator('.letter')).toBeVisible()
  expect(await sidebar?.evaluate((el) => el.isConnected)).toBe(true)
  const top = await page.locator('.mail-list, .letter').evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().top),
  )
  expect(top[0]).toBeCloseTo(top[1], 0)
  await page.locator('a[href="/admin/thanh-toan"]').first().click()
  await expect(page.locator('.pay-list > div')).toHaveCount(2)
  await page.getByRole('button', { name: 'Tạm dừng' }).click()
  await page.getByRole('button', { name: 'Bật lại' }).click()
  await page.locator('a[href="/admin/banner"]').first().click()
  const removeButtons = page.locator('.model-grid').getByRole('button', { name: 'Xóa mẫu ảnh' })
  const remove = removeButtons.first()
  for (let i = 0; i < 4; i++) {
    await remove.click()
    await page.locator('.decision-box .accept').click()
  }
  await expect(remove).toBeDisabled()
  const publish = page.getByRole('button', { name: 'Xuất bản' })
  await expect(publish).toBeEnabled()
  const [saved] = await Promise.all([
    page.waitForResponse('**/api/v1/admin/banner/publish'),
    publish.click(),
  ])
  expect(saved.ok()).toBe(true)
  expect(saved.request().postDataJSON().slides).toHaveLength(1)
  await page.reload()
  await expect(removeButtons).toHaveCount(1)
})

test('racket advisor keeps answers when going back and shows suggestions on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/tu-van')
  await expect(page.getByRole('heading', { name: 'Chọn vợt hợp lối chơi' })).toBeVisible()
  const next = page.getByRole('button', { name: 'Tiếp tục', exact: true })
  await expect(next).toBeDisabled()
  const level = page.getByRole('button', { name: 'Mới bắt đầu', exact: true })
  await level.click()
  await expect(level).toHaveAttribute('aria-pressed', 'true')
  await next.click()
  await expect(page.getByText('Câu 2 / 5', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Quay lại', exact: true }).click()
  await expect(level).toHaveAttribute('aria-pressed', 'true')
  await next.click()
  for (const answer of ['Phòng thủ', 'Khỏe, kiểm soát tốt', 'Đánh đôi']) {
    await page.getByRole('button', { name: answer, exact: true }).click()
    await next.click()
  }
  const priceRange = page.getByRole('button', { name: '3.000.000 – 4.500.000 ₫', exact: true })
  await priceRange.click()
  await page.getByRole('button', { name: 'Xem đề xuất', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Vợt đề xuất', exact: true })).toBeVisible()
  const cards = page.locator('.advisor-results .product-card')
  await expect(cards.first()).toBeVisible()
  await expect(cards.first()).toBeInViewport()
  const prices = await cards.locator('.product-price strong').allTextContents()
  for (const text of prices) {
    const price = Number(text.replace(/\D/g, ''))
    expect(price).toBeGreaterThanOrEqual(3_000_000)
    expect(price).toBeLessThanOrEqual(4_500_000)
  }
  await page.getByRole('button', { name: 'Điều chỉnh lựa chọn', exact: true }).click()
  await expect(level).toHaveAttribute('aria-pressed', 'true')
  for (let step = 0; step < 4; step++) await next.click()
  await expect(priceRange).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Dưới 1.500.000 ₫', exact: true }).click()
  await page.getByRole('button', { name: 'Xem đề xuất', exact: true }).click()
  await expect(page.locator('.advisor-results')).toContainText('Honor S6')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('advisor recommends rackets matching the chosen budget', async ({ page }) => {
  await login(page)
  await page.goto('/tu-van')
  for (const answer of [
    'Mới bắt đầu',
    'Phòng thủ',
    'Cần trợ lực',
    'Đánh đôi',
    'Dưới 1.500.000 ₫',
  ]) {
    await page.getByRole('button', { name: answer, exact: false }).click()
    await page
      .getByRole('button', {
        name: answer.includes('1.500') ? 'Xem đề xuất' : 'Tiếp tục',
        exact: true,
      })
      .click()
  }
  await expect(page.locator('.three-columns .product-card')).toHaveCount(2)
  await expect(page.locator('.three-columns')).toContainText('Honor S6')
})

test('registration validation, OTP simulation, and address CRUD', async ({ page }) => {
  await page.goto('/dang-ky')
  await page.getByLabel('Họ và tên', { exact: true }).fill('Người dùng demo')
  await page.getByLabel('Địa chỉ email').fill('demo@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Test-pass123')
  await page.getByLabel('Nhập lại mật khẩu').fill('demo-other-123')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('chưa khớp')
  await page.getByLabel('Nhập lại mật khẩu').fill('Test-pass123')
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await page.getByLabel('Mã xác thực 6 chữ số').fill('111111')
  await page.getByRole('button', { name: 'Xác nhận mã' }).click()
  await expect(page.getByRole('alert')).toContainText('không đúng')
  await page.getByLabel('Mã xác thực 6 chữ số').fill('123456')
  await page.getByRole('button', { name: 'Xác nhận mã' }).click()
  await expect(page).toHaveURL(/dang-nhap/)
  await submitLogin(page, 'demo@example.com')
  await expect(page).toHaveURL(/tai-khoan$/)
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Test-pass123')
  await page.goto('/tai-khoan/dia-chi')
  await page.getByRole('button', { name: 'Thêm địa chỉ', exact: true }).click()
  await page.getByLabel('Tên người nhận').fill('Địa chỉ kiểm thử')
  await page.getByLabel('Số điện thoại', { exact: true }).fill('0900123456')
  await selectLocation(page)
  await page.getByLabel('Địa chỉ chi tiết').fill('123 Đường Sân Cầu')
  await page.getByRole('button', { name: 'Lưu địa chỉ', exact: true }).click()
  const card = page.locator('.address-card').filter({ hasText: 'Địa chỉ kiểm thử' })
  await expect(card).toContainText('123 Đường Sân Cầu, Phường An Cựu, Thành phố Huế')
  await card.getByRole('button', { name: 'Chỉnh sửa' }).click()
  await expect(page.getByRole('combobox', { name: 'Phường/Xã' })).toHaveValue('Phường An Cựu')
  await page.getByLabel('Tên người nhận').fill('Địa chỉ đã sửa')
  await page.getByRole('button', { name: 'Lưu địa chỉ', exact: true }).click()
  await page
    .locator('.address-card')
    .filter({ hasText: 'Địa chỉ đã sửa' })
    .getByRole('button', { name: 'Xóa', exact: true })
    .click()
  await page.getByRole('button', { name: 'Xóa địa chỉ', exact: true }).click()
  await expect(page.locator('.address-card')).toHaveCount(0)
})

test('admin CRUD, revenue period and conversation reply', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00Z'))
  await login(page, 'admin')
  await page.goto('/admin')
  await expect(page.locator('.metric-card')).toHaveCount(4)
  await page.getByRole('button', { name: 'Tháng này', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Biểu đồ doanh thu Tháng này' })).toBeVisible()
  await expect(page.locator('.metric-card').filter({ hasText: 'Đơn hàng' }).locator('strong')).toHaveText('4')
  await page.screenshot({ path: 'qa/admin-1440.png', fullPage: true })
  await page.goto('/admin/danh-muc')
  await page.getByRole('button', { name: 'Thêm danh mục', exact: true }).click()
  await page.getByLabel('Tên danh mục', { exact: true }).fill('Danh mục kiểm thử')
  await page.getByLabel('Mô tả', { exact: true }).fill('Dữ liệu kiểm thử frontend')
  await page.getByRole('button', { name: 'Lưu danh mục' }).click()
  await page.getByRole('row').filter({ hasText: 'Danh mục kiểm thử' }).getByRole('button', { name: 'Sửa', exact: true }).click()
  await page.getByLabel('Tên danh mục', { exact: true }).fill('Danh mục đã sửa')
  await page.getByRole('button', { name: 'Lưu danh mục' }).click()
  await expect(page.locator('table')).toContainText('Danh mục đã sửa')
  await page.reload()
  await expect(page.locator('table')).toContainText('Danh mục đã sửa')
  await page.getByRole('button', { name: 'Xóa Danh mục đã sửa' }).click()
  await page.getByRole('button', { name: 'Xác nhận xóa' }).click()
  await expect(page.getByText('0 danh mục', { exact: true })).toBeVisible()
  await page.goto('/admin/don-hang')
  const orderStatus = page.getByRole('combobox', { name: 'Trạng thái BL-1027', exact: true })
  await expect(orderStatus).toHaveValue('Đang giao')
  await orderStatus.selectOption('Đã giao')
  await page.locator('.decision-box .accept').click()
  await expect(orderStatus).toHaveValue('Đã giao')
  await page.reload()
  await expect(orderStatus).toHaveValue('Đã giao')
  const messages: ChatMessage[] = []
  await page.routeWebSocket('**/api/v1/chat/ws', () => undefined)
  await page.route('**/api/v1/chat/inbox', (route) =>
    route.fulfill({ json: [{ id: 1, name: 'Khách thử', unread: 0, online: false }] }),
  )
  await page.route('**/api/v1/chat/inbox/1', (route) =>
    route.fulfill({ json: { id: 1, status: 'NHAN_VIEN_DANG_XU_LY', has_more: false, messages } }),
  )
  await page.route('**/api/v1/chat/inbox/1/messages', (route) => {
    const id = messages.length + 1
    messages.push({
      id,
      sender: 'ADMIN',
      text: route.request().postDataJSON().text,
      sent_at: new Date().toISOString(),
      read: false,
      image: false,
      products: [],
      links: [],
      offer_handoff: false,
      handoff_confirmed: false,
    })
    return route.fulfill({ json: { id } })
  })
  await page.goto('/admin/hoi-thoai')
  await page.getByLabel('Nội dung trả lời').fill('Đây là phản hồi kiểm thử demo.')
  await page.getByRole('button', { name: 'Gửi', exact: true }).click()
  const conversation = page.getByRole('region', { name: 'Tin nhắn với Khách thử' })
  await expect(conversation).toContainText('Đây là phản hồi kiểm thử demo.')
  await page.reload()
  await expect(conversation).toContainText('Đây là phản hồi kiểm thử demo.')
})

test('mobile navigation, filters and route coverage without overflow', async ({ page }) => {
  await login(page, 'admin')
  test.setTimeout(120000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.setViewportSize({ width: 375, height: 900 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Mở menu', exact: true }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Tất cả sản phẩm', exact: true }).click()
  await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click()
  await page.getByRole('dialog').getByRole('radio', { name: 'Giày cầu lông', exact: true }).click()
  await page.getByRole('button', { name: 'Xem 2 sản phẩm' }).click()
  await expect(page.locator('.product-card')).toHaveCount(2)
  const routes = [
    '/san-pham',
    '/san-pham/astrox-100',
    '/tim-kiem?q=khongtontai',
    '/so-sanh',
    '/yeu-thich',
    '/gio-hang',
    '/thanh-toan',
    '/dang-nhap',
    '/dang-ky',
    '/quen-mat-khau',
    '/xac-thuc-otp',
    '/tai-khoan',
    '/tai-khoan/dia-chi',
    '/tai-khoan/don-hang',
    '/tai-khoan/don-hang/BL-DEMO-001',
    '/tu-van',
    '/ca-nhan-hoa',
    '/lien-he',
    '/khong-co-trang',
    '/admin',
    '/admin/nguoi-dung',
    '/admin/danh-muc',
    '/admin/thuong-hieu',
    '/admin/san-pham',
    '/admin/bien-the',
    '/admin/don-hang',
    '/admin/thanh-toan',
    '/admin/khuyen-mai',
    '/admin/hoi-thoai',
  ]
  for (const route of routes) {
    await page.goto(route)
    if (route === '/ca-nhan-hoa') {
      await expect(page.getByRole('alert')).toContainText('Cần kết nối kho sản phẩm')
    } else {
      await expect(page.locator('main :is(h1, h2):visible').first(), route).toBeVisible()
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      route,
    ).toBeTruthy()
  }
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Tổng quan', exact: true })).toBeVisible()
  await page.screenshot({ path: 'qa/admin-375.png', fullPage: true })
  expect(errors).toEqual([])
})
