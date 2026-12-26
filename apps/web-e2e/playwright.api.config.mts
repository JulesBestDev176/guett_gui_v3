import { defineConfig, devices } from '@playwright/test';
import { workspaceRoot } from '@nx/devkit';

/**
 * Parcours d'intégration : l'app (configuration `api`) et la boutique en ligne contre la vraie API NestJS + PostgreSQL.
 * Prérequis : PostgreSQL (infra/docker-compose.dev.yml) migré et semé, API démarrée sur :3000.
 */
export default defineConfig({
  testDir: './src-api',
  outputDir: '../../dist/.playwright/web-e2e-api',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: { baseURL: 'http://localhost:4201', trace: 'retain-on-failure' },
  webServer: [
    { command: 'npx nx run web:serve:api', env: { PORT: '4201' }, url: 'http://localhost:4201', reuseExistingServer: true, cwd: workspaceRoot, timeout: 180_000 },
    { command: 'npx nx serve market', env: { PORT: '4400' }, url: 'http://localhost:4400/marche', reuseExistingServer: true, cwd: workspaceRoot, timeout: 180_000 },
  ],
  projects: [{ name: 'mobile-chromium', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } }],
});
