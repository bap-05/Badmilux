import { test, expect } from '@playwright/test'

for (const role of ['customer', 'admin', 'manager']) {
  test('Trả hàng · ' + role, async ({ page }) => {
    const product = { orderItemId: 11, name: 'Vợt thử', sku: 'V01', quantity: 2, design: null }
    const base = { orderCode: 'BL-123', orderId: 1, id: 42, createdAt: '2026-12-31T03:00:00Z' }
    const identity = {
      id: '81',
      role: role === 'customer' ? 'customer' : 'admin',
      permission: role === 'admin' ? 'ADMIN' : role === 'manager' ? 'QUAN_LY' : 'KHACH',
      email: 'test@example.test',
      name: 'Thử nghiệm',
    }
    let status = 'CHO_DUYET',
      version = 1
    page.on('dialog', (dialog) => dialog.accept())
    await page.routeWebSocket('**/api/v1/chat/ws', () => {})
    await page.route('**/api/v1/**', (route) => {
      const req = route.request()
      const path = new URL(req.url()).pathname.replace('/api/v1', '')
      const json = (data: unknown) => route.fulfill({ json: data })
      if (path === '/auth/session' || path === '/auth/staff') return json({ identity })
      if (path === '/cart') return json({ items: [], totalQuantity: 0, subtotal: 0 })
      if (path === '/admin/returns') return json({ items: [{ ...base, status }], total: 1 })
      if (path === '/orders/1/return-eligibility')
        return json({
          ...base,
          version: 3,
          blocked: null,
          items: [
            { ...product, quantity: 3, returnableQuantity: 2 },
            {
              ...product,
              orderItemId: 15,
              name: 'Quà tặng',
              giftQuantity: 2,
              returnableQuantity: 0,
            },
          ],
          requests: [],
        })
      if (path === '/orders/1/returns') {
        const body = req.postDataJSON()
        expect(body.items).toEqual([{ orderItemId: 11, quantity: 2, reason: 'HANG_LOI', note: '' }])
        expect(body.images).toHaveLength(1)
        expect(body.received).toBe(true)
        return json({ id: 42 })
      }
      if (path === '/returns/42/withdraw') {
        status = 'DA_RUT'
        version++
        return json({ id: 42 })
      }
      if (path === '/admin/returns/42/decision') {
        expect(req.postDataJSON().items).toEqual([
          { orderItemId: 11, approved: 1, reason: 'Chỉ một sản phẩm lỗi' },
          { orderItemId: 12, approved: 0, reason: 'Chưa có minh chứng' },
          { orderItemId: 13, approved: 1, reason: '' },
        ])
        status = 'DUYET_MOT_PHAN'
        version++
        return json({ id: 42 })
      }
      if (path === '/admin/returns/42/inspection') {
        expect(req.postDataJSON().items[0].accepted).toBe(1)
        status = 'DA_KIEM_NHAN'
        version++
        return json({ id: 42 })
      }
      if (path.endsWith('/returns/42')) {
        const done = status === 'DA_KIEM_NHAN'
        return json({
          ...base,
          status,
          version,
          orderStatus: 'HOAN_THANH',
          images: [],
          history: [
            { status: 'CHO_DUYET', actorId: 3, at: base.createdAt },
            { status, actorId: 104, at: base.createdAt },
          ],
          items: [
            {
              ...product,
              requested: 2,
              approved: version > 1 ? 1 : null,
              accepted: done ? 1 : null,
              received: done ? 1 : null,
              amount: done ? 90000 : null,
              reason: 'HANG_LOI',
            },
            ...(role === 'admin' && version === 1
              ? [12, 13].map((orderItemId) => ({
                  ...product,
                  orderItemId,
                  quantity: 1,
                  requested: 1,
                  approved: null,
                  accepted: null,
                  reason: 'HANG_LOI',
                }))
              : []),
          ],
          amount: done ? 90000 : null,
          refundStatus: null,
        })
      }
      return json([])
    })
    if (role === 'customer') {
      await page.setViewportSize({ width: 390, height: 840 })
      await page.goto('/tai-khoan/don-hang/1/tra-hang')
      await page.getByLabel('Chọn tất cả').check()
      await expect(page.getByLabel('Quà tặng').first()).toBeDisabled()
      await expect(page.getByLabel('Số lượng trả')).toHaveCount(1)
      await expect(page.getByLabel('Số lượng trả')).toHaveAttribute('max', '2')
      await expect(page.getByText('Dòng quà tặng miễn phí có giá trị hoàn 0 ₫.')).toBeVisible()
      await page.getByLabel('Số lượng trả').fill('2')
      await page.getByLabel('Lý do').selectOption('HANG_LOI')
      await page.getByLabel('Tôi xác nhận').check()
      await page.getByRole('button', { name: 'Gửi yêu cầu trả hàng' }).click()
      await expect(page.locator('.rt [role=alert]')).toBeVisible()
      await page.locator('.rt input[type=file]').setInputFiles({
        name: 'photo.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aA8sAAAAASUVORK5CYII=',
          'base64',
        ),
      })
      await page.getByRole('button', { name: 'Gửi yêu cầu trả hàng' }).click()
      await page.getByRole('button', { name: 'Rút yêu cầu' }).click()
      await expect(page.locator('.rt-tag')).toHaveText('Đã rút')
      await expect(page.locator('.rt-history th')).toHaveText(['Trạng thái', 'Thời gian'])
      return
    }
    await page.goto('/admin/tra-hang')
    if (role === 'manager') {
      await expect(page.getByText('Bạn không có quyền xử lý trả hàng.')).toBeVisible()
      await expect(page.locator('nav a[href="/admin/tra-hang"]')).toHaveCount(0)
      return
    }
    await page.getByText('#42 · BL-123').click()
    const agree = page.getByRole('radio', { name: '1. Đồng ý' })
    const reject = page.getByRole('radio', { name: '2. Từ chối' })
    await expect(page.getByLabel('Số lượng duyệt')).toHaveCount(0)
    await agree.first().check()
    await expect(page.getByLabel('Số lượng duyệt')).toHaveValue('2')
    await reject.first().check()
    await expect(page.getByLabel('Số lượng duyệt')).toHaveCount(0)
    await agree.first().check()
    await page.getByLabel('Số lượng duyệt').fill('1')
    await reject.nth(1).check()
    await agree.nth(2).check()
    await expect(page.getByLabel('Số lượng duyệt')).toHaveCount(1)
    const feedback = page.getByLabel('Phản hồi cho khách')
    await expect(feedback.first()).toHaveJSProperty('required', true)
    await expect(feedback.nth(1)).toHaveJSProperty('required', true)
    await feedback.first().fill('Chỉ một sản phẩm lỗi')
    await feedback.nth(1).fill('Chưa có minh chứng')
    await page.getByRole('button', { name: 'Lưu quyết định' }).click()
    await expect(page.locator('.rt-tag')).toContainText('Duyệt một phần')
    const table = page.getByRole('table', { name: 'Lịch sử xử lý' })
    await expect(table.locator('th')).toHaveText(['Trạng thái', 'Người xử lý', 'Thời gian'])
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 })
      const columns = await table
        .locator('tr')
        .evaluateAll((rows) =>
          rows.map((row) => Array.from(row.children, (cell) => cell.getBoundingClientRect().left)),
        )
      expect(columns[1]).toEqual(columns[0])
      expect(columns[2]).toEqual(columns[0])
      expect(await table.evaluate((el) => el.getBoundingClientRect().right)).toBeLessThanOrEqual(
        width,
      )
    }
    await page.getByLabel('Thực nhận').fill('0')
    await expect(page.getByLabel('Chấp nhận')).toHaveAttribute('max', '0')
    await expect(page.getByLabel('Phản hồi cho khách')).toHaveJSProperty('required', true)
    await page.getByLabel('Thực nhận').fill('1')
    await page.getByLabel('Chấp nhận').fill('0')
    await expect(page.getByLabel('Nhập kho bán lại')).toHaveAttribute('max', '0')
    await page.getByLabel('Chấp nhận').fill('1')
    await expect(page.getByLabel('Phản hồi cho khách')).toHaveJSProperty('required', false)
    await page.getByLabel('Nhập kho bán lại').fill('0')
    await page.getByRole('button', { name: 'Chốt kiểm nhận' }).click()
    await expect(page.locator('.rt-tag')).toHaveText('Đã kiểm nhận')
    await expect(page.locator('.rt')).toContainText('90.000')
    await expect(page.locator('.rt')).not.toContainText('Đã hoàn tiền')
  })
}
