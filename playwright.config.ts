import { defineConfig, devices } from '@playwright/test';
import { resolveTestDatabaseUrl, E2E_JWT_SECRET } from './e2e/seed';

const testDbUrl = resolveTestDatabaseUrl();

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--no-proxy-server'],
        },
      },
    },
  ],
  webServer: [
    {
      command: 'node node_modules/tsx/dist/cli.mjs src/index.ts',
      cwd: './server',
      port: 5055,
      reuseExistingServer: false,
      timeout: 90_000,
      env: {
        ...process.env,
        PORT: '5055',
        NODE_ENV: 'development',
        DATABASE_URL: testDbUrl,
        JWT_SECRET: E2E_JWT_SECRET,
        CORS_ORIGINS: 'http://localhost:4173,http://localhost:4174',
        EMAIL_USER: '',
        EMAIL_PASS: '',
      },
    },
    {
      command: 'npm --prefix pob-client run dev -- --port 4173 --strictPort',
      port: 4173,
      reuseExistingServer: false,
      timeout: 90_000,
      env: {
        ...process.env,
        VITE_API_URL: 'http://localhost:5055/api',
      },
    },
    {
      command: 'npm --prefix ims-client run dev -- --port 4174 --strictPort',
      port: 4174,
      reuseExistingServer: false,
      timeout: 90_000,
      env: {
        ...process.env,
        VITE_API_URL: 'http://localhost:5055/api',
      },
    },
  ],
});
