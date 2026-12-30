import { expect, test, type Page } from '@playwright/test'
import { api, buyer, login } from './customer'

const book = '/tai-khoan/dia-chi'
const endpoint = api + '/addresses'

async function create(page: Page, name: string, primary = false) {
  await page.getByRole('button', { name: 'Thêm địa chỉ', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Tên người nhận').fill(name)
  await dialog.getByLabel('Số điện thoại').fill('0901234567')
  await dialog.getByRole('combobox', { name: 'Tỉnh/Thành phố' }).fill('ha noi')
  await dialog.getByRole('option', { name: 'Thành phố Hà Nội' }).click()
  await dialog.getByRole('combobox', { name: 'Phường/Xã' }).fill('ba dinh')
  await dialog.getByRole('option', { name: 'Phường Ba Đình' }).click()
  await dialog.getByLabel('Địa chỉ chi tiết').fill('12 Đường A')
  if (primary) await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Lưu địa chỉ' }).click()
  await expect(dialog).toBeHidden()
  const card = page.locator('.address-card').filter({ hasText: name })
  await expect(card).toContainText('12 Đường A, Phường Ba Đình, Thành phố Hà Nội')
  return card
}

test('Sổ địa chỉ lưu theo tài khoản, đổi mặc định và khóa xóa trên điện thoại', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith(endpoint) && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.method()))
      writes.push(r.method())
  })
  await login(page, buyer())
  await page.goto(book)
  const first = await create(page, 'Khách A')
  await expect(first.getByRole('button', { name: 'Đặt làm mặc định' })).toBeVisible()
  const second = await create(page, 'Khách B', true)
  await expect(second.getByRole('button', { name: 'Xóa' })).toBeDisabled()
  await page.reload()
  await expect(second.getByRole('button', { name: 'Xóa' })).toBeDisabled()
  await first.getByRole('button', { name: 'Chỉnh sửa' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('combobox', { name: 'Phường/Xã' })).toHaveValue('Phường Ba Đình')
  await dialog.getByRole('combobox', { name: 'Phường/Xã' }).fill('ngoc ha')
  await dialog.getByRole('option', { name: 'Phường Ngọc Hà', exact: true }).click()
  await dialog.getByLabel('Địa chỉ chi tiết').fill('345 Đường B')
  await dialog.getByRole('button', { name: 'Lưu địa chỉ' }).click()
  await expect(first).toContainText('345 Đường B, Phường Ngọc Hà')
  await first.getByRole('button', { name: 'Đặt làm mặc định' }).click()
  await expect(first.getByRole('button', { name: 'Xóa' })).toBeDisabled()
  await second.getByRole('button', { name: 'Xóa' }).click()
  await dialog.getByRole('button', { name: 'Xóa địa chỉ' }).click()
  await expect(page.locator('.address-card')).toHaveCount(1)
  const data = await (await page.request.get(endpoint)).json()
  expect(data).toEqual([
    expect.objectContaining({
      name: 'Khách A',
      detail: '345 Đường B',
      areaCode: '00008',
      isDefault: true,
    }),
  ])
  expect(writes).toEqual(['POST', 'POST', 'PATCH', 'PUT', 'DELETE'])
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('345 Đường B')
  await page.goto('/tai-khoan')
  await expect(page.locator('.profile-shortcuts a[href$="dia-chi"]')).toContainText('01')
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page).toHaveURL(/dang-nhap/)
  await login(page, buyer())
  await page.goto(book)
  await expect(page.getByText('Bạn chưa có địa chỉ giao hàng nào.')).toBeVisible()
})

test('Checkout điền địa chỉ mặc định, chọn địa chỉ khác hoặc nhập mới không ghi đè sổ', async ({
  page,
}) => {
  await login(page, buyer())
  await page.goto(book)
  await create(page, 'Địa chỉ A', true)
  await create(page, 'Địa chỉ B')
  await page.goto('/san-pham/astrox-100')
  await page.getByRole('button', { name: '4U / G5' }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ hàng' }).click()
  await page.getByRole('button', { name: 'Giỏ hàng (1)' }).click()
  await page.getByRole('dialog').getByRole('checkbox', { name: 'Chọn tất cả' }).check()
  await page.getByRole('link', { name: 'Tiến hành thanh toán' }).click()
  const name = page.locator('input[name="name"]')
  await expect(name).toHaveValue('Địa chỉ A')
  await expect(page.locator('input[name="areaCode"]')).toHaveValue('00004')
  await expect(page.locator('input[name="address"]')).toHaveValue(
    '12 Đường A, Phường Ba Đình, Thành phố Hà Nội',
  )
  await page.getByRole('button', { name: 'Địa chỉ B' }).click()
  await expect(name).toHaveValue('Địa chỉ B')
  await page.getByRole('button', { name: 'Địa chỉ mới' }).click()
  await name.fill('Chỉ dùng lần này')
  await page.reload()
  await expect(name).toHaveValue('Địa chỉ A')
  expect((await (await page.request.get(endpoint)).json()).length).toBe(2)

  // A default arriving after the customer starts typing must not replace their input.
  let resume!: () => void
  const delayed = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route(endpoint, async (route) => {
    await delayed
    await route.continue()
  })
  await page.reload()
  await expect(page.getByText('Đang tải sổ địa chỉ…')).toBeVisible()
  await name.fill('Đang nhập thông tin mới')
  resume()
  await expect(page.getByRole('button', { name: 'Địa chỉ mặc định' })).toBeVisible()
  await expect(name).toHaveValue('Đang nhập thông tin mới')
})

test('Mất kết nối sổ địa chỉ có thể tải lại và làm mới phiên', async ({ page }) => {
  await login(page, buyer())
  await page.route(endpoint, (route) => route.abort())
  await page.goto(book)
  const retry = page.getByRole('button', { name: 'Tải lại sổ địa chỉ' })
  await expect(retry).toBeVisible()
  await page.unroute(endpoint)
  await page.context().clearCookies({ name: 'access' })
  await retry.click()
  await expect(page.getByText('Bạn chưa có địa chỉ giao hàng nào.')).toBeVisible()
})
