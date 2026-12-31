import { test, expect } from '@playwright/test'

// The storefront server uses the demo cart. Use the API-mode Vite server for order fixtures.
test.use({ baseURL: 'http://127.0.0.1:5194' })

const path = '/tai-khoan/don-hang'
const createdAt = '2026-12-30T04:00:00Z'
const order = {
  version: 2,
  allowedActions: [],
  id: 17,
  orderCode: 'BL-RS-TEST',
  status: 'DANG_GIAO',
  createdAt,
  total: 200000,
  paymentMethod: 'COD',
  paymentStatus: 'DANG_CHO',
  items: [
    {
      id: 3,
      name: 'Vợt thử',
      label: '4U',
      sku: 'V001',
      image: null,
      quantity: 2,
      unitPrice: 100000,
      lineTotal: 200000,
      discount: 0,
      designSummary: 'Dây đen · 10 kg',
      workStatus: 'HOAN_THANH',
    },
  ],
  name: 'Nguyễn An',
  address: '12 Đường A',
  email: 'test@example.test',
  phone: '0901234567',
  note: null,
  subtotal: 200000,
  shipping: 0,
  discount: 0,
  history: [
    { id: 1, status: 'CHO_XAC_NHAN', changedAt: createdAt },
    { id: 2, status: 'DANG_GIAO', changedAt: createdAt },
  ],
}
test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url())
    const json = (data: unknown) => route.fulfill({ json: data })
    const params = url.searchParams
    switch (url.pathname) {
      case '/api/v1/auth/session':
        return json({
          identity: { id: '7', role: 'customer', name: order.name, email: order.email },
        })
      case '/api/v1/cart':
        return json({ items: [], subtotal: 0, totalQuantity: 0 })
      case '/api/v1/orders': {
        const page = Number(params.get('page') || 1)
        const empty = params.get('status') === 'DA_HUY'
        const items = empty
          ? []
          : [page === 1 ? order : { ...order, id: 18, orderCode: 'BL-SECOND' }]
        return json({ items, total: empty ? 0 : params.get('q') ? 1 : 9, page, pageSize: 8 })
      }
      case '/api/v1/orders/17':
        return json(order)
      case '/api/v1/orders/999':
        return route.fulfill({ status: 404, json: { detail: 'Không tìm thấy' } })
      default:
        return route.abort()
    }
  })
})

test('Lọc, tìm, phân trang và trở lại danh sách đã lọc', async ({ page }) => {
  await page.goto(path)
  await expect(page.getByText('BL-RS-TEST')).toBeVisible()
  await page.getByRole('button', { name: 'Sau', exact: true }).click()
  await expect(page.getByText('BL-SECOND')).toBeVisible()
  await page.getByRole('button', { name: 'Đã hủy', exact: true }).click()
  await expect(page.getByText('Không tìm thấy đơn hàng phù hợp')).toBeVisible()
  await page.getByRole('button', { name: 'Đang giao', exact: true }).click()
  await page.getByLabel('Tìm đơn hàng').fill('BL-RS')
  await page.getByRole('button', { name: 'Tìm', exact: true }).click()
  await expect(page.getByText('1 đơn hàng', { exact: true })).toBeVisible()
  await page.getByText('Xem chi tiết đơn hàng').click()
  await expect(page.locator('.status-history li')).toHaveCount(2)
  await expect(page.getByText('Dây đen · 10 kg')).toBeVisible()
  await expect(page.getByText('12 Đường A')).toBeVisible()
  await page.getByText('← Đơn hàng của tôi').click()
  await expect(page.getByLabel('Tìm đơn hàng')).toHaveValue('BL-RS')
  await expect(page.getByRole('button', { name: 'Đang giao', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('Mở mã Studio cũ và xử lý 404 trên điện thoại', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(path + '/BL-RS-TEST')
  await expect(page.getByText('Lịch sử trạng thái')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.goto(path + '/999')
  await expect(page.getByText('Không tìm thấy đơn hàng.')).toBeVisible()
  await expect(page.getByText('Vợt thử')).toHaveCount(0)
})

test('Hủy đơn cần lý do, gửi phiên bản và tải lại trạng thái', async ({ page }) => {
  let payload: unknown
  await page.route('**/orders/17', (route) =>
    route.fulfill({
      json: {
        ...order,
        orderCode: 'BL-17',
        status: payload ? 'DA_HUY' : 'CHO_XAC_NHAN',
        allowedActions: payload ? [] : ['DA_HUY'],
      },
    }),
  )
  await page.route('**/orders/17/cancel', (route) => {
    payload = route.request().postDataJSON()
    return route.fulfill({ json: { status: 'DA_HUY' } })
  })
  await page.goto(path + '/17')
  await page.getByRole('button', { name: 'Hủy đơn hàng' }).click()
  const confirm = page.getByRole('button', { name: 'Xác nhận hủy đơn' })
  await page.getByLabel('Lý do hủy đơn').fill('   ')
  await expect(confirm).toBeDisabled()
  await page.getByLabel('Lý do hủy đơn').fill('  Sai địa chỉ ')
  await confirm.click()
  await expect(page.locator('.order-status')).toHaveText('Đã hủy')
  await expect(page.getByLabel('Lý do hủy đơn')).toHaveCount(0)
  await expect(confirm).toHaveCount(0)
  expect(payload).toEqual({ version: 2, reason: 'Sai địa chỉ' })
  await expect(page.getByRole('button', { name: 'Hủy đơn hàng' })).toHaveCount(0)
})

test('Báo chưa nhận từ danh sách và xem lại trong chi tiết khi chưa thu COD', async ({ page }) => {
  let sent: unknown
  const delivered = () => ({
    ...order,
    status: 'DA_GIAO',
    deliveryReported: !!sent,
    allowedActions: sent ? [] : ['REPORT_MISSING'],
  })
  await page.route('**/orders?*', (r) =>
    r.fulfill({ json: { items: [delivered()], total: 1, page: 1, pageSize: 8 } }),
  )
  await page.route('**/orders/17', (r) => r.fulfill({ json: delivered() }))
  await page.route('**/orders/17/report-missing', (r) => {
    sent = r.request().postDataJSON()
    return r.fulfill({ status: 204 })
  })
  await page.goto(path)
  await expect(page.getByRole('button', { name: 'Đã nhận hàng', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Chưa nhận hàng' }).click()
  const send = page.getByRole('button', { name: 'Gửi báo cáo' })
  await expect(send).toBeDisabled()
  await page.getByLabel('Mô tả tình trạng giao hàng').fill('  Tôi chưa nhận được hàng.  ')
  await send.click()
  await expect(page.getByText(/Đã báo cho cửa hàng/)).toBeVisible()
  expect(sent).toEqual({ version: 2, description: 'Tôi chưa nhận được hàng.' })
  await page.getByText('Xem chi tiết đơn hàng').click()
  await expect(page.getByText('Lịch sử trạng thái')).toBeVisible()
  await expect(page.getByText(/Đã báo cho cửa hàng/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Chưa nhận hàng' })).toHaveCount(0)
})

for (const stale of [false, true]) {
  test(stale ? 'Tải lại đơn khi phiên bản đã cũ' : 'Xác nhận đã nhận hàng', async ({ page }) => {
    let payload: unknown
    await page.route('**/orders/17', (route) =>
      route.fulfill({
        json: {
          ...order,
          status: payload ? (stale ? 'DANG_GIAO' : 'HOAN_THANH') : 'DA_GIAO',
          paymentStatus: 'THANH_CONG',
          allowedActions: payload ? (stale ? [] : ['REORDER']) : ['HOAN_THANH', 'REPORT_MISSING'],
        },
      }),
    )
    await page.route('**/orders/17/confirm-receipt', (route) => {
      payload = route.request().postDataJSON()
      return route.fulfill({ status: stale ? 409 : 200, json: {} })
    })
    await page.goto(path + '/17')
    await expect(page.getByRole('button', { name: 'Mua lại' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Chưa nhận hàng' }).click()
    await page.getByRole('button', { name: 'Quay lại' }).click()
    await page.getByRole('button', { name: 'Đã nhận hàng', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận đã nhận hàng' }).click()
    await expect(page.locator('.order-status')).toHaveText(stale ? 'Đang giao' : 'Hoàn thành')
    await expect(page.getByRole('button', { name: 'Mua lại' })).toHaveCount(stale ? 0 : 1)
    expect(payload).toEqual({ version: 2 })
    await expect(page.getByRole('button', { name: 'Đã nhận hàng', exact: true })).toHaveCount(0)
  })
}

test('Mua lại trên danh sách, giữ khóa khi mất phản hồi và báo từng dòng lỗi', async ({ page }) => {
  const keys: string[] = []
  await page.route('**/orders?*', (route) =>
    route.fulfill({
      json: {
        items: [{ ...order, status: 'HOAN_THANH', allowedActions: ['REORDER', 'REQUEST_RETURN'] }],
        total: 1,
        page: 1,
        pageSize: 8,
      },
    }),
  )
  await page.route('**/orders/17/reorder', (route) => {
    keys.push(route.request().postDataJSON().requestKey)
    if (keys.length === 1) return route.abort()
    return route.fulfill({
      json: {
        added: [3],
        issues: [
          { orderItemId: 4, name: 'Quấn cán', sku: 'Q9', message: 'Hết hàng', available: 0 },
        ],
        replayed: false,
        cart: {
          totalQuantity: 2,
          subtotal: 200000,
          items: [
            {
              ...order.items[0],
              slug: 'vot',
              lineId: 7,
              variantId: 42,
              available: 3,
              canCheckout: true,
              issueCode: null,
            },
          ],
        },
      },
    })
  })
  await page.goto(path)
  const buy = page.getByRole('button', { name: 'Mua lại' })
  await expect(buy.locator('svg')).toBeVisible()
  const detail = page.getByRole('link', { name: 'Xem chi tiết đơn hàng' })
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 })
    const link = (await detail.boundingBox())!
    await expect(page.getByRole('link', { name: 'Trả hàng', exact: true })).toBeVisible()
    const button = (await buy.boundingBox())!
    expect(button.x).toBeGreaterThan(link.x + link.width)
    expect(Math.abs(button.y + button.height / 2 - link.y - link.height / 2)).toBeLessThan(2)
    expect(button.x + button.width).toBeLessThanOrEqual(width)
  }
  await expect(page.getByRole('button', { name: 'Hủy đơn hàng' })).toHaveCount(0)
  await buy.click()
  await expect(page.getByText(/Chưa xác nhận được kết quả mua lại/)).toBeVisible()
  await buy.click()
  await expect(page.getByText(/Quấn cán .*Hết hàng/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Xem giỏ hàng' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Giỏ hàng (2)' })).toBeVisible()
  await expect(buy).toHaveCount(0)
  expect(keys).toHaveLength(2)
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBe(keys[0])
})

for (const width of [1440, 390]) {
  test('Mở danh sách địa bàn không cuộn hộp sửa địa chỉ ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.route('**/addresses', (route) =>
      route.fulfill({
        json: [
          {
            id: 1,
            name: 'Nguyễn An',
            phone: '0901234567',
            detail: '12 A',
            province: 'Hà Nội',
            ward: 'Ba Đình',
            areaCode: '00004',
            isDefault: true,
          },
        ],
      }),
    )
    await page.route('**/addresses/areas', (route) =>
      route.fulfill({
        json: {
          'Hà Nội': {
            'Ba Đình': '00004',
            ...Object.fromEntries(
              Array.from({ length: 15 }, (_, i) => ['Phường ' + i, String(10000 + i)]),
            ),
          },
        },
      }),
    )
    await page.goto('/tai-khoan/dia-chi')
    await page.getByRole('button', { name: 'Chỉnh sửa' }).click()
    const modal = page.getByRole('dialog')
    const ward = modal.getByRole('combobox', { name: 'Phường/Xã' })
    await expect(ward).toHaveValue('Ba Đình')
    await modal.evaluate(async (el) => {
      await Promise.all(el.getAnimations().map((a) => a.finished))
    })
    const top = await modal.evaluate((el) => el.scrollTop)
    await ward.click()
    const menu = modal.getByRole('listbox')
    await expect(menu).toBeVisible()
    expect(await modal.evaluate((el) => el.scrollTop)).toBe(top)
    const box = await modal.boundingBox()
    const list = await menu.boundingBox()
    expect(list!.height).toBeGreaterThan(80)
    expect(list!.y).toBeGreaterThanOrEqual(box!.y)
    expect(list!.y + list!.height).toBeLessThanOrEqual(box!.y + box!.height)
    await ward.fill('phuong 12')
    await ward.press('Enter')
    await expect(ward).toHaveValue('Phường 12')
  })
}
