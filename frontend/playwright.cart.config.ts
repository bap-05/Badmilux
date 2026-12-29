import { defineConfig } from '@playwright/test'

// This suite runs against the disposable compose.cart-local.yml project only.
export default defineConfig({
  testDir: './cart-integration',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    baseURL: 'http://127.0.0.1:5180',
    browserName: 'chromium',
    channel: 'chrome',
    headless: true,
    reducedMotion: 'reduce',
    trace: 'off',
    screenshot: 'off',
  },
})
