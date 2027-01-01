import type { AuthIdentity } from '../src/services/auth'
import { expect, test as base, type Page } from '@playwright/test'

export { expect }
export const test = base.extend<{ serviceFixtures: void }>({
  serviceFixtures: [
    async ({ page }, use) => {
      let identity: AuthIdentity | null = null
      let verified = false
      let stripe = true
      let registeredEmail = ''
      let banner: unknown = null
      let category: Record<string, unknown> | null = null
      await page.route(/^https?:\/\/(?!localhost[:/]|127\.0\.0\.1[:/])/, (route) => route.abort())
      await page.route('**/api/v1/**', async (route) => {
        const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
        const json = (value: unknown, status = 200) => route.fulfill({ json: value, status })
        if (path === '/auth/login') {
          const { email, password } = route.request().postDataJSON()
          if (
            ![
              'admin@example.test',
              'buyer@example.test',
              'other@example.test',
              verified ? registeredEmail : null,
            ].includes(email) ||
            password !== 'Test-pass123'
          )
            return json({}, 401)
          const admin = email === 'admin@example.test'
          identity = {
            id: email === 'buyer@example.test' ? 'customer-demo' : email,
            name: 'Test Buyer',
            email,
            role: admin ? 'admin' : 'customer',
            permission: admin ? 'ADMIN' : 'KHACH',
            label: admin ? 'Admin chính' : 'Khách hàng',
          }
          return json({ identity })
        }
        if (path === '/auth/session' || path === '/auth/staff') return json({ identity })
        if (path === '/auth/logout') {
          identity = null
          return json({ ok: true })
        }
        if (path === '/auth/register') {
          registeredEmail = route.request().postDataJSON().email
          return json({})
        }
        if (path === '/auth/verify-registration') {
          const { email, otp } = route.request().postDataJSON()
          verified = email === registeredEmail && otp === '123456'
          return json({}, verified ? 200 : 400)
        }
        if (path === '/admin/payment-methods/stripe')
          stripe = route.request().postDataJSON().enabled
        if (['/admin/payment-methods/stripe', '/payments/methods'].includes(path))
          return json({ cod: true, stripe, stripeAvailable: stripe })
        if (path === '/auth/team' && identity?.role === 'admin')
          return json({
            people: [identity],
            owner: identity.id,
            actor: identity.id,
            managers: [],
            logs: [],
            hasPassword: true,
          })
        if (path === '/auth/team/people')
          return json({ people: [identity], total: 1, page: 1, pages: 1 })
        if (path === '/admin/products/options') return json({ categories: [], brands: [] })
        if (path === '/admin/email') return json([{ id: '1', subject: 'Th? ki?m th?', to: 'buyer@example.test', date: '2026-12-30T12:00:00Z' }])
        if (path === '/admin/overview')
          return json({
            revenue: 4000000,
            orders: 4,
            customers: 3,
            average: 1000000,
            buckets: [
              { key: new URL(route.request().url()).searchParams.get('start'), value: 4000000 },
            ],
            tasks: { orders: 1, stock: 0, payments: 1, chats: 0 },
            recent: [],
            ranking: [],
          })
        if (path === '/home') return json({ banner, products: [], categories: [], brands: [] })
        if (path === '/admin/banner')
          return route.fulfill({ contentType: 'application/json', body: JSON.stringify(banner) })
        if (path === '/admin/banner/publish') {
          const data = route.request().postDataJSON()
          banner = {
            ...data,
            slides: data.slides.map((slide: object, i: number) => ({ ...slide, id: i + 1 })),
          }
          return json({})
        }
        if (path === '/admin/categories' || path === '/admin/categories/1') {
          switch (route.request().method()) {
            case 'GET':
              return json(category ? [category] : [])
            case 'DELETE':
              category = null
              return json({})
            default:
              category = { ...route.request().postDataJSON(), id: 1, slug: 'test' }
              return json(category)
          }
        }
        if (
          [
            '/products',
            '/admin/brands',
            '/admin/products',
            '/admin/promotions',
            '/admin/notifications',
            '/favorites',
            '/studio/orders',
            '/studio/queue',
            '/admin/payment-methods/drafts',
          ].includes(path)
        )
          return json([])
        return route.abort()
      })
      await use()
    },
    { auto: true },
  ],
})

export async function submitLogin(page: Page, email = 'buyer@example.test') {
  await page.getByLabel('Địa chỉ email').fill(email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Test-pass123')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.locator('.auth-fields')).toHaveCount(0)
}
