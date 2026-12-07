// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 HouHackathon-CHP
import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';

async function login(page: Page, username: string) {
  await page.goto('/apps');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).last().click();
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(process.env.E2E_PASSWORD || 'replace-with-a-long-random-password');
  await page.locator('#kc-login').click();
  await expect(page.locator('.pkg-page').getByRole('heading', { name: 'Ứng dụng nghiệp vụ', exact: true })).toBeVisible();
}

test('citizen creates a schema-driven leave request and cannot approve it', async ({ page }) => {
  await login(page, 'pnp-citizen');
  await page.locator('.pkg-select').filter({ hasText: 'Leave request BPMN' }).click();
  await page.getByLabel('Reason *', { exact: true }).fill('E2E leave request from generic form');
  await page.getByLabel('Number of days *', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Gửi hồ sơ', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã tạo hồ sơ.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chi tiết hồ sơ' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Phê duyệt', exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/packages-citizen.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('approver completes a BPMN task using the generic workspace', async ({ page }) => {
  await login(page, 'pnp-approver');
  await page.locator('.pkg-select').filter({ hasText: 'Leave request BPMN' }).click();
  // Find an active leave case; completed cases are still visible with history.
  const items = page.locator('.pkg-case');
  for (let i = 0; i < await items.count(); i++) {
    await items.nth(i).click();
    await expect(page.locator('.pkg-detail')).toHaveAttribute('data-case-id', (await items.nth(i).getAttribute('data-case-id'))!);
    const button = page.getByRole('button', { name: /Phê duyệt/ });
    if (await button.count()) {
      const response = page.waitForResponse(r => r.url().includes('/actions/approve') && r.request().method() === 'POST');
      await button.click();
      expect((await response).ok()).toBe(true);
      break;
    }
  }
  await expect(page.locator('.pkg-detail').getByText('Đã duyệt', { exact: true })).toBeVisible({ timeout: 30_000 });
});

test('admin validates and reinstalls a package from its source files', async ({ page }) => {
  await login(page, 'pnp-admin');
  await page.getByText('Cài đặt ứng dụng', { exact: true }).click();
  const directory = path.resolve('../dxos-core/packages/leave-request-bpmn');
  await page.getByLabel('Tệp gói ứng dụng').setInputFiles(['manifest.json', 'forms.json', 'workflows.json', 'leave.bpmn'].map(f => path.join(directory, f)));
  await page.getByRole('button', { name: 'Kiểm tra gói', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Gói hợp lệ.' })).toBeVisible();
  await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã cài đặt ứng dụng.' })).toBeVisible();
});
