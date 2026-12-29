import { execFileSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'

const api = 'http://127.0.0.1:8011/api/v1'

function buyer() {
  const output = execFileSync(
    'docker',
    ['exec', 'badmilux-cart-local-api-1', 'python', '-m', 'scripts.cart_local_customer'],
    { encoding: 'utf8' },
  )
  const [email, password] = output
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(': ')[1])
  return { email, password }
}

async function login(page: Page, customer: ReturnType<typeof buyer>) {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    return ['http://127.0.0.1:5180', 'http://127.0.0.1:8011'].includes(url.origin)
      ? route.continue()
      : route.abort()
  })
  await page.goto('/dang-nhap?next=/gio-hang')
  await page.locator('input[name="email"]').fill(customer.email)
  await page.locator('input[name="password"]').fill(customer.password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).toHaveURL(/\/gio-hang$/)
  await expect(page.locator('.cart-line, .empty-state')).not.toHaveCount(0)
}

async function readCart(page: Page) {
  const response = await page.request.get(api + '/cart')
  expect(response.status()).toBe(200)
  return response.json()
}

// This fixture runs only on the disposable MySQL database shipped with the test stack.
function setInventory(stock: number, active: boolean) {
  const input = `
from sqlalchemy import select
from app.db.session import engine, SessionLocal
from app.models.catalog import ProductVariant
url = engine.url
if (url.host, url.database, url.username) != ("cart-mysql", "badmilux_cart_test", "cart_test"):
    raise SystemExit("Only the isolated cart fixture is allowed.")
with SessionLocal.begin() as db:
    item = db.scalars(select(ProductVariant).where(ProductVariant.sku == "AERONAUT-9000-4U-G5")).one()
    item.stock = ${stock}
    item.active = ${active ? 'True' : 'False'}
`
  execFileSync('docker', ['exec', '-i', 'badmilux-cart-local-api-1', 'python', '-'], { input })
}

test('Tồn giảm, hết hàng, ngừng bán đều giữ dòng cho tới khi khách sửa hoặc xóa', async ({
  page,
}) => {
  await login(page, buyer())
  await page.goto('/san-pham/aeronaut-9000')
  await page.getByRole('button', { name: '4U / G5' }).click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Tăng số lượng' }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng' }).click()
  await expect(page.getByRole('button', { name: 'Giỏ hàng (4)' })).toBeVisible()
  await page.goto('/gio-hang')
  const line = page.locator('.cart-line')
  const check = line.getByRole('checkbox')
  await check.check()
  try {
    setInventory(2, true)
    await page.reload()
    await expect(line).toContainText('Chỉ còn 2 sản phẩm')
    await expect(line).toContainText('4 × 4.150.000')
    await expect(check).toBeDisabled()
    await expect(check).not.toBeChecked()
    await expect(page.getByRole('button', { name: 'Thanh toán', exact: true })).toBeDisabled()
    expect((await readCart(page)).totalQuantity).toBe(4)
    await line.getByRole('button', { name: 'Giảm còn 2' }).click()
    await expect(line.locator('.quantity')).toHaveText('2')
    await check.check()
    setInventory(0, true)
    await page.getByRole('button', { name: 'Giỏ hàng (2)' }).click()
    const drawerLine = page.locator('.mini-cart-line')
    await expect(drawerLine).toContainText('Hết hàng')
    await expect(drawerLine.getByRole('checkbox')).toBeDisabled()
    await expect(drawerLine.locator('.quantity')).toHaveText('2')
    await expect(page.getByRole('button', { name: 'Tiến hành thanh toán' })).toBeDisabled()
    setInventory(0, false)
    await page.reload()
    await expect(line).toContainText('Sản phẩm không còn được bán')
    await expect(check).toBeDisabled()
    expect((await readCart(page)).totalQuantity).toBe(2)
    await line.getByRole('button', { name: 'Xóa' }).click()
    await expect(page.locator('.empty-state')).toBeVisible()
    expect((await readCart(page)).items).toEqual([])
  } finally {
    setInventory(8, true)
  }
})

test('Làm mới phiên không thêm trùng, hết phiên ẩn giỏ và yêu cầu đăng nhập', async ({ page }) => {
  await login(page, buyer())
  await page.goto('/san-pham/astrox-100')
  await page.getByRole('button', { name: '4U / G5' }).click()
  await page.context().clearCookies({ name: 'access' })
  const refresh = page.waitForResponse(
    (r) => r.url() === api + '/auth/refresh' && r.status() === 200,
  )
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng' }).click()
  await refresh
  const badge = page.getByRole('button', { name: 'Giỏ hàng (1)' })
  await expect(badge).toBeVisible()
  expect((await readCart(page)).totalQuantity).toBe(1)
  await page.context().clearCookies()
  await badge.click()
  await expect(page.getByRole('dialog', { name: 'Đăng nhập để tiếp tục' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Giỏ hàng của bạn' })).toBeHidden()
  await expect(page.locator('.mini-cart-line')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Giỏ hàng (0)' })).toBeVisible()
})

test('Hai biến thể cùng sản phẩm tách dòng, chỉ chuyển dòng đã chọn sang thanh toán', async ({
  page,
}) => {
  await login(page, buyer())
  await page.goto('/san-pham/aeronaut-9000')
  const add = page.getByRole('button', { name: 'Thêm vào giỏ hàng' })
  await page.getByRole('button', { name: '4U / G5' }).click()
  await add.click()
  await expect(page.getByRole('button', { name: 'Giỏ hàng (1)' })).toBeVisible()
  await page.getByRole('button', { name: '3U / G5' }).click()
  await add.click()
  await page.getByRole('button', { name: 'Giỏ hàng (2)' }).click()
  const drawer = page.getByRole('dialog', { name: 'Giỏ hàng của bạn' })
  await expect(drawer.locator('.mini-cart-line')).toHaveCount(2)
  await drawer.getByRole('checkbox', { name: /3U/ }).check()
  await expect(drawer.locator('.drawer-summary strong')).toContainText('4.150.000')
  await drawer.getByRole('link', { name: 'Xem giỏ hàng' }).click()
  await expect(
    page.locator('.cart-line').filter({ hasText: '3U / G5' }).getByRole('checkbox'),
  ).toBeChecked()
  await page.getByRole('link', { name: 'Thanh toán', exact: true }).click()
  await expect(page.locator('.checkout-item')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.checkout-item')).toContainText('3U / G5')
  await expect(page.locator('.summary-row.total')).toContainText('4.150.000')
  expect((await readCart(page)).items).toHaveLength(2)
})

test('Ba cách thêm cùng SKU, chọn dòng, sửa và xóa đồng bộ qua MySQL giữa hai trình duyệt', async ({
  browser,
  page,
}) => {
  const customer = buyer()
  const writes: { method: string; url: string; data: unknown }[] = []
  page.on('request', (req) => {
    if (req.url().startsWith(api + '/cart/') && ['POST', 'PATCH', 'DELETE'].includes(req.method()))
      writes.push({ method: req.method(), url: req.url(), data: req.postDataJSON() })
  })
  await login(page, customer)
  await page.goto('/tim-kiem?q=Thruster%20Ryuga')
  const modal = page.getByRole('dialog')
  const confirm = modal.getByRole('button', { name: 'Thêm vào giỏ', exact: true })
  await page.getByRole('button', { name: 'Thêm Thruster Ryuga II vào giỏ' }).click()
  await expect(confirm).toBeDisabled()
  await modal.getByRole('button', { name: '3U / G5' }).click()
  await confirm.click()
  await expect(page.getByRole('button', { name: 'Giỏ hàng (1)' })).toBeVisible()
  const quick = page.getByRole('button', { name: 'Xem nhanh Thruster Ryuga II', exact: true })
  await page.locator('.product-card').filter({ has: quick }).hover()
  await quick.click()
  await confirm.click()
  await modal.getByRole('button', { name: '3U / G5' }).click()
  await confirm.click()
  await expect(page.getByRole('button', { name: 'Giỏ hàng (2)' })).toBeVisible()
  await page.goto('/san-pham/thruster-ryuga')
  await page.getByRole('button', { name: '3U / G5' }).click()
  await page.getByRole('button', { name: 'Tăng số lượng' }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng' }).click()
  await page.getByRole('button', { name: 'Giỏ hàng (4)' }).click()
  const line = modal.locator('.mini-cart-line')
  await expect(line).toHaveCount(1)
  await expect(line).toContainText('3U / G5')
  await line.getByRole('button', { name: /Giảm/ }).click()
  await expect(line.locator('.quantity')).toHaveText('3')
  await line.getByRole('checkbox').check()
  const saved = await readCart(page)
  expect(saved.items[0].quantity).toBe(3)
  const { lineId, variantId } = saved.items[0]
  expect(writes.slice(0, 3).map((write) => write.data)).toEqual(
    [1, 1, 2].map((quantity) => ({ variantId, quantity })),
  )
  expect(writes[3]).toEqual({
    method: 'PATCH',
    url: api + '/cart/items/' + lineId,
    data: { quantity: 3 },
  })
  await modal.getByRole('link', { name: 'Xem giỏ hàng' }).click()
  await page.reload()
  await expect(page.locator('.cart-line input')).toBeChecked()
  await page.getByRole('button', { name: /Tăng Thruster/ }).click()
  await expect(page.locator('.cart-line .quantity')).toHaveText('4')

  const other = await browser.newPage({ baseURL: 'http://127.0.0.1:5180' })
  await login(other, customer)
  await expect(other.locator('.cart-line .quantity')).toHaveText('4')
  await expect(other.locator('.cart-line input')).not.toBeChecked()
  await other.locator('.cart-line').getByRole('button', { name: 'Xóa' }).click()
  await expect(other.locator('.empty-state')).toBeVisible()
  await other.close()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.locator('.empty-state')).toBeVisible()
  expect((await readCart(page)).items).toEqual([])
})

test('Sản phẩm ngoài dữ liệu demo dùng đúng giá, ảnh, số lượng và tài khoản', async ({ page }) => {
  await login(page, buyer())
  await page.goto('/tim-kiem?q=Mavis%20350%20Nylon')
  await page.getByRole('button', { name: 'Thêm Mavis 350 Nylon vào giỏ' }).click()
  await page.getByRole('button', { name: 'Giỏ hàng (1)' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.mini-cart-line')).toContainText('Mavis 350 Nylon')
  await expect(dialog.locator('.mini-cart-line')).toContainText('170.000')
  const item = (await readCart(page)).items[0]
  await expect(dialog.locator('.mini-cart-line img')).toHaveAttribute('src', item.image)
  await dialog.getByRole('checkbox', { name: 'Chọn tất cả' }).check()
  await dialog.getByRole('link', { name: 'Tiến hành thanh toán' }).click()
  await expect(page.locator('.checkout-item')).toContainText('Mavis 350 Nylon')
  await expect(page.getByRole('button', { name: 'Xác nhận đơn hàng' })).toBeDisabled()
  await page.goto('/tai-khoan')
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page).toHaveURL(/dang-nhap/)
  await login(page, buyer())
  await expect(page.locator('.empty-state')).toBeVisible()
})

test('Mất phản hồi sau khi thêm trên điện thoại chỉ tải lại giỏ, không tự gửi lại POST', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await login(page, buyer())
  await page.goto('/san-pham/aeronaut-9000')
  await page.getByRole('button', { name: '3U / G5' }).click()
  let sends = 0
  await page.route(api + '/cart/items', async (route) => {
    sends++
    const result = await route.fetch()
    expect(result.ok()).toBeTruthy()
    await route.abort()
  })
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng' }).click()
  await expect(page.locator('.toast-region')).toContainText('kiểm tra số lượng trước khi thử lại')
  await page.getByRole('button', { name: 'Giỏ hàng (1)' }).click()
  const drawer = page.getByRole('dialog', { name: 'Giỏ hàng của bạn' })
  await drawer.getByRole('checkbox', { name: 'Chọn tất cả' }).check()
  await expect(drawer.locator('.mini-cart-line .quantity')).toHaveText('1')
  await drawer.getByRole('link', { name: 'Xem giỏ hàng' }).click()
  await expect(page.locator('.cart-line input')).toBeChecked()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  expect((await readCart(page)).totalQuantity).toBe(1)
  expect(sends).toBe(1)
})

test('Vượt tồn không cộng lặp, mất kết nối không ghi giả, có thể tải lại', async ({ page }) => {
  await login(page, buyer())
  await page.goto('/san-pham/astrox-100')
  await page.getByRole('button', { name: '4U / G5' }).click()
  const add = page.getByRole('button', { name: 'Thêm vào giỏ hàng' })
  await add.click()
  await expect(page.getByRole('button', { name: 'Giỏ hàng (1)' })).toBeVisible()
  const conflict = page.waitForResponse(
    (r) => r.url() === api + '/cart/items' && r.status() === 409,
  )
  await add.click()
  await conflict
  await expect(page.locator('.toast-region')).toContainText('Chỉ còn 1')
  expect((await readCart(page)).totalQuantity).toBe(1)
  await page.route(api + '/cart', (route) => route.abort())
  await page.goto('/gio-hang')
  await expect(page.getByRole('button', { name: 'Tải lại giỏ hàng' })).toBeVisible()
  await page.unroute(api + '/cart')
  await page.getByRole('button', { name: 'Tải lại giỏ hàng' }).click()
  await expect(page.locator('.cart-line')).toHaveCount(1)
  await page.getByRole('button', { name: 'Giỏ hàng (1)' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Xóa Astrox/ })
    .click()
  await expect(page.getByRole('button', { name: 'Giỏ hàng (0)' })).toBeVisible()
  expect((await readCart(page)).items).toEqual([])
})
