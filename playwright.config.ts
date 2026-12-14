import { defineConfig, devices } from '@playwright/test'

const real = !!process.env.E2E_EMAIL

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { trace: 'retain-on-failure', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' },
  projects: [
    {
      name: 'smoke',
      testMatch: /smoke\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4173' },
    },
    ...(real
      ? [
          {
            name: 'e2e',
            testMatch: /flow\.spec\.ts/,
            use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4174' },
          },
        ]
      : []),
  ],
  webServer: [
    {
      // backend simulado: o app aponta para https://mock.supabase.co (interceptado pelo Playwright)
      command: 'npx vite --port 4173 --strictPort',
      port: 4173,
      reuseExistingServer: !process.env.CI,
      env: { VITE_SUPABASE_URL: 'https://mock.supabase.co', VITE_SUPABASE_ANON_KEY: 'mock-anon-key' },
    },
    ...(real
      ? [{ command: 'npx vite --port 4174 --strictPort', port: 4174, reuseExistingServer: !process.env.CI }]
      : []),
  ],
})
