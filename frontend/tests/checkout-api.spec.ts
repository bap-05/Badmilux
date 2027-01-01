import { expect, test } from '@playwright/test'

for (const source of ['CART', 'BUY_NOW', 'STUDIO_CART', 'STUDIO_DIRECT']) {
  test(source + ' hiển thị và kiểm tra phương thức thanh toán', async ({ page }) => {
    const line = {
      lineId: 12,
      designSummary: source === 'STUDIO_CART' ? 'Dây thử 10 kg' : null,
      variantId: 42,
      slug: 'test',
      sku: 'T42',
      name: 'Vợt thử',
      label: '4U',
      image: null,
      quantity: 2,
      available: 5,
      unitPrice: 100000,
      lineTotal: 200000,
      canCheckout: true,
      issueCode: null,
    }
    const address = {
      name: 'Nguyễn An',
      phone: '0901234567',
      areaCode: '00004',
      detail: '12 Đường A',
    }
    const receipt = { id: 15, orderCode: 'BL-TEST', total: 220000, status: 'CHO_XAC_NHAN' }
    const identity = { id: '7', role: 'customer', name: address.name, email: 'test@example.test' }
    const submissions: Record<string, unknown>[] = []
    await page.addInitScript(() => sessionStorage.setItem('badmilux-cart-selection:7', '["12:42"]'))
    await page.route('**/api/v1/**', (route) => {
      const req = route.request()
      const path = new URL(req.url()).pathname.replace('/api/v1', '')
      const json = (data: unknown) => route.fulfill({ json: data })
      switch (path) {
        case '/payments/methods':
          return json({ stripe: true, stripeAvailable: true, cod: true })
        case '/auth/session':
          return json({ identity })
        case '/cart':
          return json({
            items: [line, { ...line, lineId: 13, variantId: 43 }],
            totalQuantity: 4,
            subtotal: 400000,
          })
        case '/addresses':
          return json([{ ...address, id: 1, isDefault: true, province: 'Hà Nội', ward: 'Ba Đình' }])
        case '/addresses/areas':
          return json({ 'Hà Nội': { 'Ba Đình': '00004' } })
        case '/checkout/preview':
          return json(
            submissions.length
              ? {
                  items: [{ ...line, unitPrice: 110000, lineTotal: 220000 }],
                  total: 220000,
                  quoteVersion: 'b'.repeat(64),
                }
              : { items: [line], total: 200000, quoteVersion: 'a'.repeat(64) },
          )
        case '/studio/checkout':
          expect(req.postDataJSON().paymentMethod).toBe('STRIPE')
          return json({ id: 'BL-TEST', orderId: 15 })
        case '/payments/stripe/orders/15/checkout':
          return json({ checkout_url: 'https://checkout.stripe.com/c/pay/test' })
        case '/orders':
          submissions.push(req.postDataJSON())
          if (submissions.length === 1)
            return route.fulfill({
              status: 409,
              json: { detail: { message: 'Báo giá đã thay đổi' } },
            })
          return json(receipt)
        case '/orders/15':
          return json(receipt)
        default:
          return route.abort()
      }
    })
    if (source === 'STUDIO_DIRECT') {
      await page.addInitScript(() => {
        const studioBuy = {
          owner: '7',
          name: 'Vợt thử',
          label: '4U',
          summary: 'Dây thử 10 kg',
          direct: { variantId: 42, price: 200000, design: { stringId: 1, tension: 10 } },
        }
        history.replaceState({ usr: { studioBuy }, key: 'studio', idx: 0 }, '')
      })
    }
    await page.goto(
      '/thanh-toan' +
        (source === 'BUY_NOW'
          ? '?variantId=42&quantity=2'
          : source === 'STUDIO_DIRECT'
            ? '?studio=1'
            : ''),
    )
    await page.route('https://checkout.stripe.com/**', route => route.fulfill({ body: 'Checkout' }))
    const check = page.locator('.checkout-consent input')
    const submit = page.getByRole('button', { name: 'Xác nhận đơn hàng' })
    await expect(page.locator('input[name=areaCode]')).toHaveValue('00004')
    await expect(page.getByRole('radio', { name: /Thanh toán khi nhận hàng/ })).toBeChecked()
    if (source.startsWith('STUDIO')) {
      await page.getByRole('radio', { name: /Stripe/ }).check()
      await expect(page.getByRole('radio', { name: /Stripe/ })).toBeChecked()
      await expect(page.locator('.order-summary .total')).toContainText('200.000')
      await expect(page.getByText('Vận chuyển', { exact: true })).toHaveCount(0)
      await check.check()
      await submit.click()
      await expect(page).toHaveURL('https://checkout.stripe.com/c/pay/test')
      return
    }
    if (source === 'BUY_NOW') await page.getByRole('radio', { name: /Stripe/ }).check()
    await check.check()
    await submit.click()
    await expect(page.locator('.order-summary .total')).toContainText('220.000')
    await expect(check).not.toBeChecked()
    await check.check()
    await submit.click()
    if (source === 'BUY_NOW') await expect(page).toHaveURL('https://checkout.stripe.com/c/pay/test')
    else await expect(page.getByText('BL-TEST')).toBeVisible()
    expect(submissions).toHaveLength(2)
    expect(submissions[1]).toEqual({
      source,
      address,
      items: [source === 'CART' ? { lineId: 12, quantity: 2 } : { variantId: 42, quantity: 2 }],
      note: '',
      confirmed: true,
      paymentMethod: source === 'BUY_NOW' ? 'STRIPE' : 'COD',
      quoteVersion: 'b'.repeat(64),
      confirmationKey: submissions[0].confirmationKey,
    })
  })
}
