import { test, expect, type Page } from '@playwright/test'

async function login(page: Page, username = 'minhanh') {
  await page.goto('/dang-nhap')
  await page.getByLabel('Tên đăng nhập hoặc email').fill(username)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Badmilux123')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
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
  expect(backendRequests).toEqual([])
})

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
  const remove = page.locator('.model-grid').getByRole('button', { name: 'Xóa mẫu ảnh' }).first()
  for (let i = 0; i < 4; i++) {
    await remove.click()
    await page.locator('.decision-box .accept').click()
  }
  await expect(remove).toBeDisabled()
  const publish = page.getByRole('button', { name: 'Xuất bản' })
  if (await publish.isEnabled()) {
    await publish.click()
    await page.goto('/')
    await expect(page.locator('.carousel-athlete')).toHaveCount(1)
    await expect(page.locator('.carousel-controls')).toHaveCount(0)
  }
})

test('advisor uses answers and builder previews a design without adding it to the cart', async ({ page }) => {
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
  await page.goto('/ca-nhan-hoa')
  await page.getByLabel('Mẫu vợt', { exact: true }).selectOption('arcsaber-7')
  await page.getByRole('button', { name: 'Dây Lime', exact: true }).click()
  await page.getByRole('button', { name: 'Cán Cam đất', exact: true }).click()
  await page.getByLabel('Mức căng dây', { exact: false }).fill('11.5')
  await page.screenshot({ path: 'qa/builder-1440.png', fullPage: true })
  await expect(page.getByRole('button', { name: 'Thêm thiết kế vào giỏ' })).toBeDisabled()
  await expect(page.locator('.builder-pricing .total')).toContainText('1.570.000')
})

test('registration validation, OTP simulation, and address CRUD', async ({ page }) => {
  await page.goto('/dang-ky')
  await page.getByLabel('Họ và tên', { exact: true }).fill('Người dùng demo')
  await page.getByLabel('Địa chỉ email').fill('demo@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('demo-only-123')
  await page.getByLabel('Nhập lại mật khẩu').fill('demo-other-123')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('chưa khớp')
  await page.getByLabel('Nhập lại mật khẩu').fill('demo-only-123')
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await page.getByLabel('Mã xác thực 6 chữ số').fill('111111')
  await page.getByRole('button', { name: 'Xác nhận mã' }).click()
  await expect(page.getByRole('alert')).toContainText('không chính xác')
  await page.getByLabel('Mã xác thực 6 chữ số').fill('123456')
  await page.getByRole('button', { name: 'Xác nhận mã' }).click()
  await expect(page.locator('.auth-fields')).toHaveCount(0)
  await expect(page).toHaveURL(/tai-khoan$/)
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('demo-only-123')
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
  await page.getByRole('button', { name: 'Sửa Danh mục kiểm thử' }).click()
  await page.getByLabel('Tên danh mục', { exact: true }).fill('Danh mục đã sửa')
  await page.getByRole('button', { name: 'Lưu danh mục' }).click()
  await page.reload()
  await expect(page.locator('table')).toContainText('Danh mục đã sửa')
  await page.getByRole('button', { name: 'Xóa Danh mục đã sửa' }).click()
  await page.getByRole('button', { name: 'Xác nhận xóa' }).click()
  await expect(page.locator('table')).not.toContainText('Danh mục đã sửa')
  await page.goto('/admin/don-hang')
  const orderStatus = page.getByRole('combobox', { name: 'Trạng thái BL-1027', exact: true })
  await expect(orderStatus).toHaveValue('Đang giao')
  await orderStatus.selectOption('Đã giao')
  await page.locator('.decision-box .accept').click()
  await expect(orderStatus).toHaveValue('Đã giao')
  await page.reload()
  await expect(orderStatus).toHaveValue('Đã giao')
  await page.goto('/admin/hoi-thoai')
  await page.getByLabel('Nội dung trả lời').fill('Đây là phản hồi kiểm thử demo.')
  await page.getByRole('button', { name: 'Gửi', exact: true }).click()
  await expect(page.locator('.admin-messages')).toContainText('Đây là phản hồi kiểm thử demo.')
})

test('mobile navigation, filters and route coverage without overflow', async ({ page }) => {
  await login(page, 'admin')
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
    await page.locator('main :is(h1, h2):visible').first().waitFor()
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
