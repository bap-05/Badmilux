import { defineConfig } from '@playwright/test'

const port = process.env.PLAYWRIGHT_PORT || '5192'
const baseURL = `http://127.0.0.1:${port}`
const apiSpecs = /(?:studio-api|cart-api|checkout-api|order-history|returns)\.spec\.ts$/

export default defineConfig({
  projects: [
    { name: 'storefront', testIgnore: [/cart-variants/, apiSpecs], use: { baseURL } },
    { name: 'studio-api', testMatch: apiSpecs, use: { baseURL: 'http://127.0.0.1:5194' } },
    { name: 'catalog-api', testMatch: /cart-variants/, use: { baseURL: 'http://127.0.0.1:5193' } },
  ],
  testDir: './tests',
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    browserName: 'chromium',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `npm run dev -- --port ${port} --strictPort`,
      url: baseURL,
      env: { VITE_API_BASE_URL: '', VITE_CART_MODE: 'demo' },
    },
    {
      command: 'npm run dev -- --port 5194 --strictPort',
      url: 'http://127.0.0.1:5194',
      env: { VITE_API_BASE_URL: 'http://127.0.0.1:8000/api/v1', VITE_CART_MODE: 'api' },
    },
    {
      command: 'npm run dev -- --port 5193 --strictPort',
      url: 'http://127.0.0.1:5193',
      env: { VITE_API_BASE_URL: 'http://127.0.0.1:8000/api/v1', VITE_CART_MODE: 'demo' },
    },
  ],
})
