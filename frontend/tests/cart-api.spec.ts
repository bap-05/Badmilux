import { expect, test, type Page, type Route } from '@playwright/test'

const line = {
  lineId: 15,
  variantId: 42,
  name: 'Vợt thử',
  label: '4U',
  sku: 'R42',
  slug: 'vot-thu',
  image: null,
  quantity: 1,
  unitPrice: 125000,
  lineTotal: 125000,
  available: 3,
  canCheckout: true,
  issueCode: null as string | null,
}
const snapshot = (items = [line]) => ({
  items,
  totalQuantity: items.reduce((n, i) => n + i.quantity, 0),
  subtotal: items.reduce((n, i) => n + (i.canCheckout ? i.lineTotal : 0), 0),
})

async function open(page: Page, handler: (r: Route) => Promise<void>, user = () => '7') {
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/session'))
      return route.fulfill({
        json: {
          identity: {
            id: user(),
            name: 'Khách thử',
            role: 'customer',
            email: 'test@example.test',
          },
        },
      })
    if (path.startsWith('/api/v1/cart')) return handler(route)
    return route.abort()
  })
  await page.goto('/gio-hang')
}

test('API: thêm từ chi tiết đúng SKU và không tự lặp POST khi mất phản hồi', async ({ page }) => {
  const attempts: unknown[] = []
  await open(page, (route) => {
    if (route.request().method() === 'POST') {
      attempts.push(route.request().postDataJSON())
      return route.abort()
    }
    return route.fulfill({
      json: snapshot(attempts.length ? [{ ...line, quantity: 2, lineTotal: 250000 }] : []),
    })
  })
  await page.route('**/api/v1/products**', (route) => {
    const item = {
      id: line.slug,
      name: line.name,
      category: 'Vợt cầu lông',
      brand: 'Yonex',
      specifications: { balance: 'Nặng đầu' },
      views: 1,
      variants: [
        { id: 42, label: '4U', sku: 'R42', price: 125000, originalPrice: 150000, stock: 3 },
        { id: 43, label: '3U', sku: 'R43', price: 150000, originalPrice: 150000, stock: 1 },
      ],
    }
    return route.fulfill({ json: route.request().url().endsWith('/products') ? [item] : item })
  })
  await page.goto('/san-pham/vot-thu')
  await page.getByRole('button', { name: '4U', exact: true }).click()
  await page.getByLabel('Tăng số lượng').click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Giỏ hàng (2)' })).toBeVisible()
  expect(attempts).toEqual([{ variantId: 42, quantity: 2 }])
})

test('API: ghép dây vào đúng vợt và kiểm tra mức căng', async ({ page }) => {
  const racket = { ...line, minimum: 9, maximum: 11, fee: 30000, category: 'Vợt cầu lông' }
  const string = {
    ...line,
    name: 'Dây thử',
    category: 'Dây cước',
    sku: 'D77',
    variantId: 77,
    lineId: 23,
  }
  const joined = {
    ...racket,
    lineId: 30,
    designSummary: 'Dây thử 10.5 kg',
    unitPrice: 280000,
    lineTotal: 280000,
  }
  let payload: unknown
  await open(page, (route) => {
    if (route.request().url().endsWith('/cart/items/15/service'))
      payload = route.request().postDataJSON()
    return route.fulfill({ json: snapshot(payload ? [joined] : [racket, string]) })
  })
  await page.getByText('Chọn dịch vụ cho vợt').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /Dây thử/ }).click()
  const kg = dialog.locator('[name=kg]')
  await kg.fill('12')
  await dialog.getByText('Xác nhận ghép 1 bộ').click()
  expect(payload).toBeUndefined()
  await kg.fill('10.5')
  await dialog.locator('[name=note]').fill('Ghi chú thử')
  await dialog.getByText('Xác nhận ghép 1 bộ').click()
  await expect(page.locator('.cart-line')).toHaveCount(1)
  await expect(page.locator('.cart-line')).toContainText('Dây thử 10.5 kg')
  await page.getByRole('checkbox', { name: /Chọn Vợt/ }).check()
  await expect(page.locator('.order-summary .total')).toContainText('280.000')
  await expect(page.getByText('Giao hàng dự kiến', { exact: true })).toHaveCount(0)
  expect(payload).toEqual({ stringLineId: 23, tension: 10.5, note: 'Ghi chú thử' })
})

test('API: không gửi lại yêu cầu ghi cho tài khoản mới khi phiên thay đổi', async ({ page }) => {
  let owner = '7',
    writes = 0
  await open(
    page,
    (route) => {
      if (route.request().method() === 'PATCH') {
        owner = '8'
        writes++
        return route.fulfill({ status: 401, json: { detail: 'Hết phiên' } })
      }
      return route.fulfill({ json: snapshot([{ ...line, name: 'Vợt ' + owner }]) })
    },
    () => owner,
  )
  await page.getByLabel('Tăng Vợt 7').click()
  await expect(page.locator('.cart-line')).toContainText('Vợt 8')
  expect(writes).toBe(1)
})

test('API: sửa, xóa, đồng bộ huy hiệu, giữ lựa chọn khi tải lại', async ({ page }) => {
  let data = snapshot()
  const writes: string[] = []
  await open(page, async (route) => {
    const req = route.request()
    if (req.method() !== 'GET') {
      writes.push(req.method() + ' ' + new URL(req.url()).pathname)
      if (req.method() === 'PATCH') {
        const { quantity } = req.postDataJSON()
        data = snapshot([{ ...line, quantity, lineTotal: quantity * line.unitPrice }])
      } else data = snapshot([])
    }
    await route.fulfill({ json: data })
  })
  const check = page.getByRole('checkbox', { name: /Chọn Vợt/ })
  await check.check()
  await expect(page.getByLabel('Giảm Vợt thử')).toBeDisabled()
  await page.getByLabel('Tăng Vợt thử').click()
  await expect(page.locator('.order-summary .total')).toContainText('250.000')
  await page.reload()
  await expect(check).toBeChecked()
  await page.getByRole('button', { name: 'Giỏ hàng (2)' }).click()
  await expect(page.getByRole('dialog').getByRole('checkbox', { name: /Chọn Vợt/ })).toBeChecked()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Xóa', exact: true }).click()
  await expect(page.getByText('Giỏ hàng của bạn đang trống')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Giỏ hàng (0)' })).toBeVisible()
  expect(writes).toEqual(['PATCH /api/v1/cart/items/15', 'DELETE /api/v1/cart/items/15'])
})

test('API: không hiển thị giỏ demo khi mất mạng hoặc phản hồi lỗi định dạng', async ({ page }) => {
  let state = 0
  await open(page, (route) =>
    state === 0
      ? route.abort()
      : route.fulfill({ json: state === 1 ? { items: [{}] } : snapshot() }),
  )
  const retry = page.getByRole('button', { name: 'Tải lại giỏ hàng' })
  await expect(retry).toBeVisible()
  state = 1
  await retry.click()
  await expect(retry).toBeVisible()
  await expect(page.locator('.cart-line')).toHaveCount(0)
  state = 2
  await retry.click()
  await expect(page.locator('.cart-line')).toHaveCount(1)
})

test('API: bảo toàn lựa chọn riêng khi đổi tài khoản và trùng mã dòng', async ({ page }) => {
  let owner = '7'
  await open(
    page,
    (route) => route.fulfill({ json: snapshot([{ ...line, name: 'Vợt ' + owner }]) }),
    () => owner,
  )
  await page.getByRole('checkbox', { name: /Chọn Vợt 7/ }).check()
  owner = '8'
  await page.reload()
  await expect(page.getByRole('checkbox', { name: /Chọn Vợt 8/ })).not.toBeChecked()
  await expect(page.locator('.cart-line')).not.toContainText('Vợt 7')
  owner = '7'
  await page.reload()
  await expect(page.getByRole('checkbox', { name: /Chọn Vợt 7/ })).toBeChecked()
})

for (const error of [404, 409, 500, 0]) {
  test('API: tải lại sau lỗi ghi ' + error + ' và không tự gửi lặp', async ({ page }) => {
    let writes = 0
    await open(page, (route) => {
      if (route.request().method() === 'PATCH') {
        writes++
        return error
          ? route.fulfill({ status: error, json: { detail: 'Giỏ đã thay đổi' } })
          : route.abort()
      }
      return route.fulfill({
        json: !writes
          ? snapshot()
          : error === 404
            ? snapshot([])
            : snapshot([{ ...line, quantity: 2, lineTotal: 250000 }]),
      })
    })
    await page.getByLabel('Tăng Vợt thử').click()
    if (error === 404) await expect(page.getByText('Giỏ hàng của bạn đang trống')).toBeVisible()
    else await expect(page.locator('.cart-line .quantity')).toHaveText('2')
    expect(writes).toBe(1)
  })
}

test('API: loại dòng lỗi khỏi chọn tất cả, giảm còn tồn và chặn vượt tồn trên mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  let reduced = false
  await open(page, (route) => {
    if (route.request().method() === 'PATCH')
      reduced = route.request().postDataJSON().quantity === 2
    const invalid = ['OUT_OF_STOCK', 'NOT_FOR_SALE', 'DESIGN_UNAVAILABLE'].map((issueCode, i) => ({
      ...line,
      lineId: i + 40,
      canCheckout: false,
      available: 0,
      issueCode,
    }))
    return route.fulfill({
      json: snapshot([
        line,
        ...invalid,
        {
          ...line,
          lineId: 60,
          quantity: reduced ? 2 : 4,
          lineTotal: reduced ? 250000 : 500000,
          available: 2,
          canCheckout: reduced,
          issueCode: reduced ? null : 'INSUFFICIENT_STOCK',
        },
      ]),
    })
  })
  const all = page.getByRole('checkbox', { name: 'Chọn tất cả' })
  await all.check()
  await expect(page.locator('.cart-line input:checked')).toHaveCount(1)
  await expect(page.locator('.order-summary .total')).toContainText('125.000')
  await page.getByText('Giảm còn 2').click()
  await expect(all).toHaveJSProperty('indeterminate', true)
  await all.check()
  await expect(page.locator('.order-summary .total')).toContainText('375.000')
  await expect(page.locator('.cart-line').last().getByLabel('Tăng Vợt thử')).toBeDisabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test('API: khóa tăng giảm và thanh toán khi đang ghi', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await open(page, async (route) => {
    if (route.request().method() === 'PATCH') await gate
    await route.fulfill({ json: snapshot() })
  })
  await page.getByRole('checkbox', { name: /Chọn Vợt/ }).check()
  const plus = page.getByLabel('Tăng Vợt thử')
  await plus.click()
  try {
    await expect(plus).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Xóa', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Thanh toán', exact: true })).toBeDisabled()
  } finally {
    release()
  }
  await expect(plus).toBeEnabled()
})
