import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

const racket = {
  id: 'astrox-100',
  name: 'Astrox 100 ZZ',
  category: 'Vợt cầu lông',
  brand: 'Yonex',
  specifications: { balance: 'Nặng đầu' },
  views: 1,
  variants: [
    { id: 42, sku: 'A-4U', label: '4U / G5', price: 4590000, originalPrice: 5100000, stock: 6 },
    { id: 75, sku: 'A-3U', label: '3U / G5', price: 4690000, originalPrice: 5100000, stock: 4 },
  ],
}

async function catalog(page: Page, variants = racket.variants) {
  const item = { ...racket, variants }
  const identity = { id: 'test-cart', name: 'Test', email: 'cart@example.test', role: 'customer' }
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/session')) return route.fulfill({ json: { identity } })
    if (path.endsWith('/products')) return route.fulfill({ json: [item] })
    if (path.endsWith('/products/astrox-100')) return route.fulfill({ json: item })
    if (path.endsWith('/views')) return route.fulfill({ json: { views: 2 } })
    return route.abort()
  })
  await page.goto('/san-pham')
}

test('Dấu +, Xem nhanh và chi tiết gộp đúng SKU, giá và số lượng', async ({ page }) => {
  await catalog(page)
  const dialog = page.getByRole('dialog')
  const add = page.getByRole('button', { name: 'Thêm Astrox 100 ZZ vào giỏ' })
  await add.click()
  await expect(dialog).toBeVisible()
  const confirm = dialog.getByRole('button', { name: 'Thêm vào giỏ', exact: true })
  await expect(confirm).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Giỏ hàng (0)' })).toBeVisible()
  await add.click()
  await dialog.getByRole('button', { name: '3U / G5' }).click()
  await confirm.click()
  await page.locator('.product-card').hover()
  await page.getByRole('button', { name: 'Xem nhanh Astrox 100 ZZ' }).click()
  await expect(dialog.getByRole('link', { name: 'Xem chi tiết', exact: true })).toHaveAttribute(
    'href',
    '/san-pham/astrox-100',
  )
  await confirm.click()
  await expect(confirm).toBeDisabled()
  await dialog.getByRole('button', { name: '3U / G5' }).click()
  await confirm.click()
  await page.locator('.product-card h3 a').click()
  await expect(page).toHaveURL(/\/san-pham\/astrox-100$/)
  await expect(page.getByRole('button', { name: 'Thêm vào giỏ hàng' })).toBeDisabled()
  await page.getByRole('button', { name: '3U / G5' }).click()
  await page.getByRole('button', { name: 'Tăng số lượng' }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng' }).click()
  await page.getByRole('button', { name: 'Giỏ hàng (4)' }).click()
  const line = dialog.locator('.mini-cart-line')
  await expect(line).toHaveCount(1)
  await expect(line).toContainText('3U / G5')
  await expect(line).toContainText('4 × 4.690.000')
  await line.getByRole('button', { name: 'Tăng Astrox' }).click()
  await expect(line.locator('.quantity')).toHaveText('4')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '4U / G5' }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng' }).click()
  await page.goto('/gio-hang')
  await expect(page.locator('.cart-line')).toHaveCount(2)
  await expect(page.locator('.cart-line-info p')).toHaveText(['3U / G5', '4U / G5'])
  await expect(page.locator('.cart-lines')).not.toContainText('Tiêu chuẩn')
  await page.locator('.cart-line-info h2 a').first().click()
  await expect(page.getByRole('button', { name: '3U / G5' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('Một SKU thì thêm trực tiếp từ cả dấu + và Xem nhanh', async ({ page }) => {
  await catalog(page, [racket.variants[0]])
  await page.getByRole('button', { name: 'Thêm Astrox 100 ZZ vào giỏ' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.locator('.product-card').hover()
  await page.getByRole('button', { name: 'Xem nhanh Astrox 100 ZZ' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Thêm vào giỏ' }).click()
  await page.goto('/gio-hang')
  await expect(page.locator('.cart-line')).toHaveCount(1)
  await expect(page.locator('.cart-line-info p')).toHaveText('4U / G5')
  await expect(page.locator('.cart-line .quantity')).toHaveText('2')
})

test('Vẫn cần chọn khi chỉ một trong hai SKU còn hàng', async ({ page }) => {
  await catalog(page, [{ ...racket.variants[0], stock: 0 }, racket.variants[1]])
  await page.getByRole('button', { name: 'Thêm Astrox 100 ZZ vào giỏ' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: /4U \/ G5/ })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Thêm vào giỏ' })).toBeDisabled()
  await dialog.getByRole('button', { name: '3U / G5' }).click()
  await dialog.getByRole('button', { name: 'Thêm vào giỏ' }).click()
  await page.goto('/gio-hang')
  await expect(page.locator('.cart-line-info p')).toHaveText('3U / G5')
})

test('Giỏ cũ giữ cả hai dòng đến khi khách chọn lại, kể cả sau khi tải lại', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await catalog(page)
  await page.evaluate(() => {
    const key = 'badmilux-demo-v1'
    const data = JSON.parse(localStorage.getItem(key)!)
    data.state.cart = ['4U / G5', 'Tiêu chuẩn'].map((variant, i) => ({
      key: 'astrox-100-' + variant,
      productId: 'astrox-100',
      variant,
      quantity: i + 1,
      extraPrice: 0,
    }))
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.goto('/thanh-toan')
  await expect(page).toHaveURL(/\/gio-hang$/)
  const lines = page.locator('.cart-line')
  await expect(lines).toHaveCount(2)
  await expect(lines.locator('.quantity')).toHaveText(['1', '2'])
  const dialog = page.getByRole('dialog')
  const choose = page.getByRole('button', { name: 'Chọn lại phiên bản' })
  await choose.last().click()
  await dialog.getByRole('button', { name: '4U / G5' }).click()
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(lines.locator('.quantity')).toHaveText(['1', '2'])
  await choose.first().click()
  await dialog.getByRole('button', { name: '4U / G5' }).click()
  await dialog.getByRole('button', { name: 'Cập nhật giỏ hàng' }).click()
  await expect(choose).toHaveCount(1)
  await page.getByRole('button', { name: 'Giỏ hàng (3)' }).click()
  await dialog.getByRole('button', { name: 'Chọn lại phiên bản' }).click()
  await dialog.getByRole('button', { name: '4U / G5' }).click()
  await dialog.getByRole('button', { name: 'Cập nhật giỏ hàng' }).click()
  await page.reload()
  await expect(lines).toHaveCount(1)
  await expect(lines.locator('.cart-line-info p')).toHaveText('4U / G5')
  await expect(lines.locator('.quantity')).toHaveText('3')
  await lines.getByRole('checkbox').check()
  await expect(page.getByRole('link', { name: 'Thanh toán', exact: true })).toBeVisible()
})

test('Không tự giảm số lượng khi thêm vượt tồn kho của một SKU', async ({ page }) => {
  await catalog(page, [{ ...racket.variants[0], stock: 2 }, racket.variants[1]])
  await page.getByRole('button', { name: 'Thêm Astrox 100 ZZ vào giỏ' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '4U / G5' }).click()
  await dialog.getByRole('button', { name: 'Thêm vào giỏ' }).click()
  await page.goto('/san-pham/astrox-100?variant=42')
  await page.getByRole('button', { name: 'Tăng số lượng' }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng' }).click()
  await expect(page.locator('.toast-region')).toContainText('Chỉ còn 2 sản phẩm')
  await page.goto('/gio-hang')
  await expect(page.locator('.cart-line .quantity')).toHaveText('1')
})

test('Hai ID biến thể khác nhau không bị gộp dù nhãn giống nhau', async ({ page }) => {
  await catalog(
    page,
    racket.variants.map((variant) => ({ ...variant, label: 'G5' })),
  )
  for (const id of [42, 75]) {
    await page.goto('/san-pham/astrox-100?variant=' + id)
    await page.getByRole('button', { name: 'Thêm vào giỏ hàng' }).click()
  }
  await page.goto('/gio-hang')
  const links = page.locator('.cart-line-info h2 a')
  await expect(links).toHaveCount(2)
  await expect(links.first()).toHaveAttribute('href', '/san-pham/astrox-100?variant=42')
  await expect(links.last()).toHaveAttribute('href', '/san-pham/astrox-100?variant=75')
})
