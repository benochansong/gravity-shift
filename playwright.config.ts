import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5174'
export default defineConfig({
  testDir: './tests',
  timeout: 120000,
  workers: 1,
  use: {
    baseURL,
    channel: process.env.CHROME_CHANNEL || 'chrome',
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5174 --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: true,
  },
})
