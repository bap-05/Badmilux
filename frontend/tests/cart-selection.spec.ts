import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'
import type { CartLine } from '../src/types/shop'

const racket = {
  key: 'astrox-100#42',
  productId: 'astrox-100',
  variantId: 42,
  variant: '4U / G5',
  quantity: 1,
  stock: 6,
  extraPrice: 0,
}
const second = {
  ...racket,
  key: 'astrox-100#75',
  variantId: 75,
  variant: '3U / G5',
  extraPrice: 100000,
}
const grip = {
  key: 'super-grap#87',
  productId: 'super-grap',
  variantId: 87,
  variant: 'Màu trắng',
  quantity: 2,
  stock: 10,
  extraPrice: 0,
}

async function openCart(page: Page, cart: CartLine[] = [racket, second, grip]) {
  const identity = {
    id: 'cart-test',
    name: 'Khách thử',
    role: 'customer',
    email: 'cart@example.test',
  }
  await page.route('**/api/v1/**', (route) => {
    if (route.request().url().endsWith('/auth/session'))
      return route.fulfill({ json: { identity } })
    return route.fallback()
  })
  await page.addInitScript(
    ({ cart, identity }) => {
      const key = 'badmilux-demo-v1'
      if (localStorage.getItem(key)) return
      const addresses = [
        {
          id: 'test',
          name: identity.name,
          phone: '0900000000',
          isDefault: true,
          detail: '12 Đường thử, Phường An Cựu, Thành phố Huế',
        },
      ]
      const accounts = { [identity.id]: { cart, addresses, orders: [], profile: identity } }
      localStorage.setItem(key, JSON.stringify({ version: 2, state: { accounts } }))
    },
    { cart, identity },
  )
  await page.goto('/gio-hang')
  await expect(page.locator('.cart-line')).toHaveCount(cart.length)
}

test('Đồng bộ giỏ nhanh và trang giỏ, tổng tiền sau ưu đãi, số lượng và trạng thái chọn một phần', async ({
  page,
}) => {
  await openCart(page)
  const all = page.getByRole('checkbox', { name: 'Chọn tất cả' })
  const total = page.locator('.order-summary .total strong')
  await expect(total).toHaveText(/^0\s*₫$/)
  await expect(page.getByRole('button', { name: 'Thanh toán', exact: true })).toBeDisabled()
  await page.goto('/thanh-toan')
  await expect(page).toHaveURL(/\/gio-hang$/)
  await page.getByRole('checkbox', { name: /Chọn Super Grap/ }).check()
  await expect(all).toHaveJSProperty('indeterminate', true)
  await expect(total).toContainText('240.000')
  await page.getByRole('button', { name: /Tăng Super Grap/ }).click()
  await expect(total).toContainText('360.000')
  await page
    .locator('.cart-layout')
    .screenshot({ path: 'qa/cart-selected.png', animations: 'disabled' })
  await page.getByRole('button', { name: 'Giỏ hàng (5)' }).click()
  const drawer = page.getByRole('dialog')
  await expect(drawer.getByRole('checkbox', { name: /Chọn Super Grap/ })).toBeChecked()
  await expect(drawer.locator('.drawer-summary strong')).toContainText('360.000')
  await drawer.screenshot({ path: 'qa/cart-drawer-selected.png', animations: 'disabled' })
  const every = drawer.getByRole('checkbox', { name: 'Chọn tất cả' })
  await every.click()
  await expect(every).toBeChecked()
  await expect(drawer.locator('.drawer-summary strong')).toContainText('9.640.000')
  await every.uncheck()
  await expect(drawer.getByRole('button', { name: 'Tiến hành thanh toán' })).toBeDisabled()
  await drawer.getByRole('checkbox', { name: /3U/ }).check()
  await page.keyboard.press('Escape')
  await expect(total).toContainText('4.690.000')
  await page.reload()
  await expect(page.getByRole('checkbox', { name: /3U/ })).toBeChecked()
  await page.locator('.cart-line').nth(1).getByRole('button', { name: 'Xóa' }).click()
  await expect(total).toHaveText(/^0\s*₫$/)
  await expect(all).not.toBeChecked()
})

test('Chọn tất cả bỏ qua dòng thiếu phiên bản, hết hàng và vượt tồn trên điện thoại', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openCart(page, [
    { ...racket, stock: 0 },
    { ...second, quantity: 4, stock: 2 },
    { ...racket, key: 'legacy', variant: 'Tiêu chuẩn', variantId: undefined },
    grip,
  ])
  const all = page.getByRole('checkbox', { name: 'Chọn tất cả' })
  await all.check()
  await expect(page.locator('.cart-line input:disabled')).toHaveCount(3)
  await expect(page.locator('.cart-line input:checked')).toHaveCount(1)
  await expect(page.locator('.cart-warning')).toHaveText(['Hết hàng', /Chỉ còn 2/])
  await expect(page.locator('.order-summary .total')).toContainText('240.000')
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 375)
  await page.screenshot({
    path: 'qa/cart-selected-mobile.png',
    fullPage: true,
    animations: 'disabled',
  })
  await page.getByRole('button', { name: 'Giỏ hàng (8)' }).click()
  const drawer = page.getByRole('dialog')
  await expect(drawer.locator('input:disabled')).toHaveCount(3)
  await expect(drawer.getByRole('checkbox', { name: 'Chọn tất cả' })).toBeChecked()
  expect(await drawer.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy()
  await drawer.screenshot({ path: 'qa/cart-drawer-mobile.png', animations: 'disabled' })
  await drawer.getByRole('link', { name: 'Tiến hành thanh toán' }).click()
  await expect(page.locator('.checkout-item')).toHaveCount(1)
  await expect(page.locator('.checkout-item')).toContainText('Super Grap')
  await expect(page.locator('.order-summary .total')).toContainText('240.000')
  await expect(page.getByText('Vận chuyển', { exact: true })).toHaveCount(0)
})

test('Giỏ chỉ có dòng ngừng bán không cho chọn hoặc thanh toán', async ({ page }) => {
  await openCart(page, [{ ...racket, productId: 'retired', key: 'retired#42' }])
  await expect(page.locator('.cart-warning')).toHaveText('Sản phẩm không còn được bán')
  await expect(page.getByRole('checkbox', { name: 'Chọn tất cả' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Thanh toán', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Xóa', exact: true }).click()
  await expect(page.getByText('Giỏ hàng của bạn đang trống')).toBeVisible()
})

for (const method of ['COD', 'Stripe']) {
  test(method + ' chỉ đặt sản phẩm đã chọn và giữ nguyên các dòng còn lại', async ({ page }) => {
    await openCart(page)
    await page.getByRole('checkbox', { name: /3U/ }).check()
    await page.getByRole('checkbox', { name: /Chọn Super Grap/ }).check()
    await page.getByRole('link', { name: 'Thanh toán', exact: true }).click()
    await expect(page.locator('.checkout-item')).toHaveCount(2)
    await page.reload()
    await expect(page.locator('.order-summary .total')).toContainText('4.930.000')
    await expect(page.locator('.order-summary')).not.toContainText('4U / G5')
    await page.getByRole('checkbox').check()
    const confirm = page.getByRole('button', { name: 'Xác nhận đơn hàng' })
    if (method === 'Stripe') {
      await page.getByRole('radio', { name: /Stripe/ }).check()
      const payment = page.getByLabel('Trạng thái thanh toán')
      for (const result of ['failed', 'cancel']) {
        await payment.selectOption(result)
        await confirm.click()
        await expect(page.getByRole('alert')).toBeVisible()
        await expect(page.getByRole('button', { name: 'Giỏ hàng (4)' })).toBeVisible()
        await expect(page.locator('.checkout-item')).toHaveCount(2)
      }
      await payment.selectOption('success')
    }
    await confirm.click()
    await expect(page).toHaveURL(/dat-hang-thanh-cong/)
    await page.getByRole('link', { name: 'Xem đơn hàng' }).click()
    await expect(page.locator('.order-product')).toHaveCount(2)
    await expect(page.locator('.order-product').first()).toContainText('3U / G5')
    await expect(page.locator('.order-product').last()).toContainText('Số lượng: 2')
    await page.goto('/gio-hang')
    await expect(page.locator('.cart-line')).toHaveCount(1)
    await expect(page.locator('.cart-line')).toContainText('4U / G5')
    await expect(page.locator('.cart-line .quantity')).toHaveText('1')
    await expect(page.getByRole('checkbox', { name: /4U/ })).not.toBeChecked()
    await expect(page.getByRole('button', { name: 'Giỏ hàng (1)' })).toBeVisible()
  })
}

test('Dòng chưa chọn không sử dụng hạn mức ưu đãi của sản phẩm', async ({ page }) => {
  await openCart(page, [racket, second])
  await page.evaluate(() => {
    localStorage.setItem(
      'badmilux-admin-khuyen-mai',
      JSON.stringify([
        {
          id: 'test',
          start: '2020-01-01',
          end: '2099-01-01',
          value: 10,
          limits: JSON.stringify({ [JSON.stringify(['astrox-100', ''])]: 1 }),
        },
      ]),
    )
  })
  await page.reload()
  await page.getByRole('checkbox', { name: /3U/ }).check()
  await expect(page.locator('.order-summary .total')).toContainText('4.221.000')
  await page.getByRole('link', { name: 'Thanh toán', exact: true }).click()
  await expect(page.locator('.order-summary .total')).toContainText('4.221.000')
})
