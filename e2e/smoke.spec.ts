import { test, expect } from '@playwright/test';
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from './seed';

test('smoke: login -> create vendor & product -> create & finalise PO -> receive goods -> verify in Inventory', async ({ page }) => {
  const vendorName = 'E2E Robotics Pvt Ltd';
  const vendorGstin = '27AABCU9603R1ZM';
  const productName = 'E2E Servo Actuator';

  // 1. Log in to PO Builder
  await page.goto('http://localhost:4173/');
  await page.locator('input[type="email"]').fill(E2E_ADMIN_EMAIL);
  await page.locator('input[type="password"]').fill(E2E_ADMIN_PASSWORD);
  await page.getByRole('button', { name: /sign in/i }).click();

  const sidebar = page.getByRole('complementary', { name: 'Primary navigation' });
  await expect(sidebar).toBeVisible();

  // 2. Create a Vendor
  await sidebar.getByRole('button', { name: 'Vendors', exact: true }).click();
  await page.getByRole('button', { name: 'Add Vendor' }).first().click();
  const vendorDialog = page.getByRole('dialog');
  await vendorDialog.locator('#vendor-name').fill(vendorName);
  await vendorDialog.locator('#vendor-state').selectOption('Maharashtra');
  await vendorDialog.locator('#vendor-gstin').fill(vendorGstin);
  await vendorDialog.getByRole('button', { name: 'Add Vendor' }).click();
  await expect(page.locator('table').getByText(vendorName)).toBeVisible();

  // 3. Create a Product
  await sidebar.getByRole('button', { name: 'Products', exact: true }).click();
  await page.getByRole('button', { name: 'Add Product' }).first().click();
  const productDialog = page.getByRole('dialog');
  await productDialog.locator('#product-name').fill(productName);
  await productDialog.locator('#product-hsn').fill('85015210');
  await productDialog.locator('#product-unit').fill('Pcs');
  await productDialog.locator('#product-rate').fill('1250');
  await productDialog.locator('#product-gst').selectOption('18');
  await productDialog.getByRole('button', { name: 'Add Product' }).click();
  await expect(page.locator('table').getByText(productName)).toBeVisible();

  // 4. Create & Finalise a PO
  await sidebar.getByRole('button', { name: 'PO Builder', exact: true }).click();
  const vendorSelect = page.locator('#po-vendor-picker');
  const vendorOptionValue = await vendorSelect.locator('option', { hasText: vendorName }).getAttribute('value');
  expect(vendorOptionValue).toBeTruthy();
  await vendorSelect.selectOption(vendorOptionValue!);

  const productSelect = page.getByLabel('Pick catalog product for item 1');
  const productOptionValue = await productSelect.locator('option', { hasText: productName }).getAttribute('value');
  expect(productOptionValue).toBeTruthy();
  await productSelect.selectOption(productOptionValue!);

  await page.locator('#po-item-qty-0').fill('4');
  await page.getByRole('button', { name: 'Save & Finalise' }).click();
  await expect(page.getByText(/MIPL\/PO\//).first()).toBeVisible();

  // Navigate to PO History and verify server-assigned MIPL/PO/... number
  await sidebar.getByRole('button', { name: /PO History/i }).click();
  await expect(page.getByRole('heading', { name: 'Purchase Orders History' })).toBeVisible();
  const poRow = page
    .getByRole('main')
    .getByRole('row')
    .filter({ hasText: vendorName })
    .filter({ hasText: /MIPL\/PO\// })
    .first();
  await expect(poRow).toBeVisible();

  // 5. Receive Goods for that PO
  await poRow.getByRole('button', { name: 'Receive goods' }).click();
  const grnDialog = page.getByRole('dialog');
  await expect(grnDialog.getByLabel(`Receive quantity for ${productName}`)).toHaveValue('4');
  await grnDialog.getByRole('button', { name: 'Confirm Goods Receipt' }).click();
  await expect(poRow).toContainText('Received');

  // 6. Verify item appears in Inventory
  await page.goto('http://localhost:4174/inventory');
  const emailInput = page.locator('input[type="email"]');
  if (await emailInput.isVisible({ timeout: 2500 }).catch(() => false)) {
    await emailInput.fill(E2E_ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(E2E_ADMIN_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();
    await page.goto('http://localhost:4174/inventory');
  }

  const invRow = page.locator('tr', { hasText: productName }).first();
  await expect(invRow).toBeVisible();
  await expect(invRow).toContainText('4');
});
