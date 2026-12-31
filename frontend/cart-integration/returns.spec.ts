import { execFileSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import { api } from './customer'

async function session(page: Page, credentials: { email: string; password: string }) {
  await page.route('**/*', (route) => {
    const origin = new URL(route.request().url()).origin
    return ['http://127.0.0.1:5180', 'http://127.0.0.1:8011'].includes(origin)
      ? route.continue()
      : route.abort()
  })
  const response = await page.request.post(api + '/auth/login', {
    headers: { Origin: 'http://127.0.0.1:5180' },
    data: credentials,
  })
  expect(response.status()).toBe(200)
}

test('Khách và Admin cùng theo dõi một hồ sơ trên MySQL riêng', async ({ page, browser }) => {
  const fixture = JSON.parse(
    execFileSync(
      'docker',
      ['exec', 'badmilux-cart-local-api-1', 'python', '-m', 'scripts.returns_local_fixture'],
      { encoding: 'utf8' },
    ),
  )
  await session(page, fixture.buyer)
  await page.goto('/tai-khoan/don-hang')
  await page.getByRole('link', { name: 'Trả hàng', exact: true }).click()
  await page.getByLabel('Chọn tất cả').check()
  await page.getByLabel('Số lượng trả').fill('2')
  await page.getByLabel('Lý do').selectOption('HANG_LOI')
  await page.getByLabel('Tôi xác nhận').check()
  const image = await page.locator('.rt h1').screenshot()
  await page
    .locator('.rt input[type=file]')
    .setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: image })
  await page.getByRole('button', { name: 'Gửi yêu cầu trả hàng' }).click()
  await expect(page.locator('.rt-tag')).toHaveText('Chờ duyệt')
  await expect(page.locator('.rt-images img')).toHaveJSProperty('complete', true)
  const admin = await browser.newPage({ baseURL: 'http://127.0.0.1:5180' })
  try {
    await session(admin, fixture.admin)
    admin.on('dialog', (d) => d.accept())
    await admin.goto('/admin/tra-hang')
    await admin.getByPlaceholder('Mã đơn hoặc số yêu cầu').fill(fixture.code)
    await admin.locator('.rt').getByRole('button', { name: 'Tìm', exact: true }).click()
    await admin.locator('.rt-card').filter({ hasText: fixture.code }).click()
    await expect
      .poll(() =>
        admin.locator('.rt-images img').evaluate((el) => (el as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0)
    await admin.getByRole('radio', { name: '1. Đồng ý' }).check()
    await admin.getByLabel('Số lượng duyệt').fill('1')
    await admin.getByLabel('Phản hồi cho khách').fill('Chỉ một sản phẩm bị lỗi')
    await admin.getByRole('button', { name: 'Lưu quyết định' }).click()
    await admin.getByLabel('Thực nhận').fill('1')
    await admin.getByLabel('Chấp nhận').fill('1')
    await admin.getByLabel('Nhập kho bán lại').fill('0')
    await admin.getByRole('button', { name: 'Chốt kiểm nhận' }).click()
    await expect(admin.locator('.rt-tag')).toHaveText('Đã kiểm nhận')
    await page.reload()
    await expect(page.locator('.rt-tag')).toHaveText('Đã kiểm nhận')
    await expect(page.locator('.rt')).toContainText('90.000')
    await expect(page.locator('.rt')).toContainText('Hoàn thành')
    await expect(page.locator('.rt')).not.toContainText('Đã hoàn tiền')
  } finally {
    await admin.close()
  }
})
