import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:5173'

export default defineConfig({
  testDir: './tests',
  use: { baseURL: url, browserName: 'chromium', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort',
    url,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: '1280x720', use: { viewport: { width: 1280, height: 720 } } },
    { name: '1440x810', use: { viewport: { width: 1440, height: 810 } } },
    { name: '1920x1080', use: { viewport: { width: 1920, height: 1080 } } },
  ],
})
