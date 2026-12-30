import { expect, test, submitLogin } from './fixtures'

test('Studio prices the selected racket, string, grip and service fees', async ({ page }) => {
  const products = [
    { id: 'arcsaber-7', name: 'Arcsaber 7', category: 'Vợt cầu lông', price: 1400000 },
    { id: 'string', name: 'Dây Lime', category: 'Dây cước', price: 100000 },
    { id: 'grip', name: 'Cán Cam đất', category: 'Quấn cán', price: 40000 },
  ].map((item, i) => ({
    ...item,
    brand: 'Yonex',
    specifications: { muc_cang_min_kg: 9, muc_cang_max_kg: 12 },
    variants: [{ id: i + 1, label: item.name, sku: item.id, stock: 3, price: item.price }],
  }))
  await page.route('**/api/v1/products', (route) => route.fulfill({ json: products }))
  await page.route('**/api/v1/studio/defaults', (route) =>
    route.fulfill({ json: { fee: 20000, gripFee: 10000 } }),
  )
  await page.goto('/ca-nhan-hoa')
  await expect(page.locator('.builder-preview-caption')).toContainText('Arcsaber 7')
  await expect(page.locator('.builder-pricing .total')).toContainText('1.520.000')
  await page.getByRole('button', { name: /Chọn quấn cán/ }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Cán Cam đất/ })
    .click()
  await page.getByRole('slider').fill('11.5')
  await expect(page.locator('.builder-preview-caption')).toContainText('11.5 kg')
  await expect(page.locator('.builder-pricing .total')).toContainText('1.570.000')
  await expect(page.getByRole('button', { name: 'Thêm thiết kế vào giỏ' })).toBeEnabled()
})

test('admin tabs preserve the shell and support a single banner model', async ({ page }) => {
  await page.goto('/dang-nhap')
  await submitLogin(page, 'admin@example.test')
  const sidebar = await page.locator('.admin-sidebar').elementHandle()
  await page.locator('a[href="/admin/email"]').first().click()
  await expect(page.locator('.letter')).toBeVisible()
  expect(await sidebar?.evaluate((el) => el.isConnected)).toBe(true)
  const top = await page
    .locator('.mail-list, .letter')
    .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top))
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
  await publish.click()
  await expect(page.getByRole('status')).toContainText('Đã xuất bản')
  await page.reload()
  await expect(
    page.locator('.model-grid').getByRole('button', { name: 'Xóa mẫu ảnh' }),
  ).toHaveCount(1)
  await page.goto('/')
  await expect(page.locator('.carousel-athlete')).toHaveCount(1)
  await expect(page.locator('.carousel-controls')).toHaveCount(0)
})
