import { test, expect } from '@playwright/test'

test('admin orders use server data, preview, version checks and Excel', async ({ page }) => {
  const identity = {
    id: '1',
    name: 'Admin',
    email: 'admin@example.test',
    permission: 'ADMIN',
    role: 'admin',
    label: 'Admin chính',
  }
  const customer = { id: '7', name: 'Lan', email: 'lan@example.test', phone: '0901234567' }
  const line = {
    id: 1,
    variantId: 3,
    name: 'Astrox',
    sku: 'AX-3',
    quantity: 1,
    unitPrice: 100000,
    lineTotal: 100000,
    label: '4U',
  }
  const order = {
    id: 9,
    orderCode: 'BL-TEST',
    name: 'Lan',
    status: 'CHO_XAC_NHAN',
    total: 100000,
    createdAt: '2026-12-30T10:00:00Z',
    paymentMethod: 'COD',
    paymentStatus: 'DANG_CHO',
    items: [line],
    version: 8,
    allowedActions: ['DA_XAC_NHAN', 'DA_HUY'],
    history: [],
    subtotal: 100000,
    discount: 0,
    shipping: 0,
    address: 'Hà Nội',
  }
  let created: unknown, changed: unknown
  await page.route('**/api/v1/**', (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname.slice('/api/v1'.length)
    const send = (json: unknown) => route.fulfill({ json })
    switch (path) {
      case '/auth/staff':
      case '/auth/session':
        return send({ identity })
      case '/auth/team':
        return send({ people: [identity], owner: '1', actor: '1', managers: [], logs: [] })
      case '/auth/team/people':
        return send({ people: [customer], pages: 1, total: 1, page: 1 })
      case '/products':
        return send([
          {
            name: line.name,
            id: 'ax',
            brand: 'Yonex',
            variants: [{ ...line, price: 100000, id: 3, stock: 4 }],
          },
        ])
      case '/admin/orders/customers/7/addresses':
        return send([{ ...customer, id: 12, areaCode: '00001', detail: '12 A', isDefault: true }])
      case '/addresses/areas':
        return send({ 'Hà Nội': { 'Ba Đình': '00004' } })
      case '/admin/orders/preview':
        if (req.postDataJSON().giftReason)
          return send({
            quoteVersion: 'b'.repeat(64),
            items: [{ ...line, giftQuantity: 1, lineTotal: 0 }],
            total: 0,
          })
        return send({ quoteVersion: 'a'.repeat(64), items: [line], total: 100000 })
      case '/admin/orders/9/status':
        changed = req.postDataJSON()
        return send(order)
      case '/admin/orders/9':
        return send(order)
      case '/admin/orders':
        if (req.method() === 'POST') {
          created = req.postDataJSON()
          return send(order)
        }
        return send({ items: [order], total: 1, stats: { waiting: 1, shipping: 0, revenue: 0 } })
      default:
        return send([])
    }
  })
  await page.goto('/admin/don-hang')
  await expect(page.getByRole('link', { name: 'BL-TEST' })).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByText('Xuất Excel trang này').click()
  expect((await download).suggestedFilename()).toMatch(/xlsx$/)
  const search = page.waitForRequest(
    (r) => r.url().includes('/admin/orders?') && r.url().includes('q=Lan'),
  )
  await page.getByLabel('Tìm đơn hàng').fill('Lan')
  expect(new URL((await search).url()).searchParams.get('pageSize')).toBe('10')
  await page.getByText('Thêm đơn hàng').click()
  await page.setViewportSize({ width: 1920, height: 1080 })
  await expect(page.getByLabel('Tìm khách hàng')).toBeVisible()
  const workspace = await page.locator('.commerce.ao').boundingBox()
  const form = await page.locator('.ao-create .split').boundingBox()
  expect(form?.x).toBe(workspace?.x)
  expect(form?.width).toBe(workspace?.width)
  await page.getByLabel('Tìm khách hàng').click()
  await page.getByRole('button', { name: /lan@example.test/ }).click()
  await page.locator('.ao-products button').first().click()
  await expect(page.locator('[name=addressId]')).toHaveValue('12')
  await page.getByText('Xem lại đơn COD').click()
  await page.getByText('Xác nhận tạo đơn').click()
  await expect(page.getByText('Đơn hàng #BL-TEST')).toBeVisible()
  expect(created).toMatchObject({
    customerId: 7,
    addressId: 12,
    items: [{ variantId: 3, quantity: 1 }],
    confirmed: true,
    quoteVersion: 'a'.repeat(64),
  })
  await page.getByLabel('Xử lý BL-TEST').selectOption('DA_HUY')
  await page.getByLabel('Lý do').fill('Khách yêu cầu')
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect
    .poll(() => changed)
    .toMatchObject({ version: 8, status: 'DA_HUY', reason: 'Khách yêu cầu' })

  await page.goto('/admin/don-hang?create=1')
  await page.getByText('Khách vãng lai', { exact: true }).click()
  await page.getByLabel('Người nhận').fill('Hà')
  await page.locator('input[name=phone]').fill('0901234567')
  await page.getByRole('combobox', { name: 'Tỉnh/Thành phố' }).click()
  await page.getByRole('option', { name: 'Hà Nội' }).click()
  await page.getByRole('combobox', { name: 'Phường/Xã' }).click()
  await page.getByRole('option', { name: 'Ba Đình' }).click()
  await page.getByLabel('Địa chỉ chi tiết').fill('12 Đường A')
  await page.locator('.ao-products button').first().click()
  await page.getByLabel('Loại đơn').selectOption('gift')
  await page.getByText('Tặng toàn bộ sản phẩm').click()
  await page.getByLabel('Lý do tặng').fill('Giveaway')
  await page.getByText('Xem lại đơn quà tặng').click()
  const submit = page.getByText('Xác nhận tạo đơn')
  await expect(submit).toBeDisabled()
  await page.getByLabel(/Nhập CONFIRM/).fill('CONFIRM')
  await submit.click()
  await expect
    .poll(() => created)
    .toMatchObject({
      customerId: null,
      giftReason: 'Giveaway',
      giftConfirmation: 'CONFIRM',
      items: [{ giftQuantity: 1, variantId: 3 }],
      address: { areaCode: '00004' },
    })
})
