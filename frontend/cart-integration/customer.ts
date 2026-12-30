import { execFileSync } from 'node:child_process'
import { expect, type Page } from '@playwright/test'

export const api = 'http://127.0.0.1:8011/api/v1'

export function buyer() {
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

export async function login(page: Page, customer: ReturnType<typeof buyer>) {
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
