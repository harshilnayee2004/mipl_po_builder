import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from './seed';

interface PageViolations {
  page: string;
  violations: Array<{
    id: string;
    impact: string | null | undefined;
    help: string;
    nodes: Array<{ target: unknown; failureSummary?: string }>;
  }>;
}

async function collectViolations(
  page: import('@playwright/test').Page,
  label: string,
  all: PageViolations[]
) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  if (results.violations.length > 0) {
    const summary = results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 10).map((n) => ({
        target: n.target,
        failureSummary: n.failureSummary,
      })),
    }));
    all.push({ page: label, violations: summary });
    console.log(`[A11Y:${label}] Violations:\n${JSON.stringify(summary, null, 2)}`);
  }
}

test('a11y: Login, PO List, Create PO, and Inventory List have zero WCAG 2.1 AA violations', async ({ page }) => {
  const allViolations: PageViolations[] = [];

  // 1. Login page (:4173)
  await page.goto('http://localhost:4173/');
  await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
  await collectViolations(page, 'LoginPage', allViolations);

  // Sign in
  await page.locator('input[type="email"]').fill(E2E_ADMIN_EMAIL);
  await page.locator('input[type="password"]').fill(E2E_ADMIN_PASSWORD);
  await page.getByRole('button', { name: /sign in/i }).click();

  const sidebar = page.getByRole('complementary', { name: 'Primary navigation' });
  await expect(sidebar).toBeVisible();

  // 2. PO List page
  await sidebar.getByRole('button', { name: /PO History/i }).click();
  await expect(page.getByRole('heading', { name: 'Purchase Orders History' })).toBeVisible();
  await collectViolations(page, 'POListPage', allViolations);

  // 3. Create PO page
  await sidebar.getByRole('button', { name: 'PO Builder', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save Draft' })).toBeVisible();
  await collectViolations(page, 'CreatePOPage', allViolations);

  // 4. Inventory list page (:4174)
  await page.goto('http://localhost:4174/inventory');
  const emailInput = page.locator('input[type="email"]');
  if (await emailInput.isVisible({ timeout: 2500 }).catch(() => false)) {
    await emailInput.fill(E2E_ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(E2E_ADMIN_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();
    await page.goto('http://localhost:4174/inventory');
  }
  await expect(page.getByRole('button', { name: /Low Stock/i })).toBeVisible();
  await collectViolations(page, 'InventoryListPage', allViolations);

  expect(allViolations, 'Accessibility violations found across scanned pages').toEqual([]);
});
