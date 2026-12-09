// SPDX-FileCopyrightText: 2026 HouHackathon-CHP
// SPDX-License-Identifier: Apache-2.0
import { test, expect, type Page } from '@playwright/test';

async function fixture(page: Page, roles = ['tenant_admin']) {
  const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const token = `${enc({ alg: 'none' })}.${enc({ sub: 'manager', tenant_id: 'tenant-a', realm_access: { roles } })}.test`;
  await page.addInitScript(({ token }) => {
    sessionStorage.setItem('oidc.user:http://localhost:8081/realms/dxos:dxos-web', JSON.stringify({
      access_token: token, token_type: 'Bearer', scope: 'openid profile',
      profile: { sub: 'manager', preferred_username: 'manager', name: 'Quản trị tổ chức' },
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    }));
  }, { token });
  const users = [{ id: 'person-a', username: 'person-a', first_name: 'An', last_name: 'Nguyễn',
    email: 'an@example.invalid', enabled: true, email_verified: true, roles: ['worker'], attributes: {}, can_manage: true },
    { id: 'manager', username: 'manager', first_name: '', last_name: '', email: 'manager@example.invalid',
      enabled: true, email_verified: true, roles: [], attributes: {}, can_manage: false }];
  const writes: { path: string; body: Record<string, unknown> | null }[] = [];
  await page.route('**/api/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const reply = (json: unknown, status = 200) => route.fulfill({ status, headers, json });
    if (path === '/api/identity/policy') return reply({ tenant: 'tenant-a', label: 'Tổ chức A',
      roles: { worker: 'Nhân viên', reviewer: 'Người duyệt' },
      attributes: { unit_id: { label: 'Đơn vị', choices: { north: 'Phía Bắc' } } } });
    if (path === '/api/identity/audit') return reply({ items: [], next_before: null });
    if (path === '/api/identity/users' && req.method() === 'GET') return reply({ items: users, has_more: false, first: 0, limit: 20 });
    if (req.method() !== 'GET' && path.startsWith('/api/identity/users')) {
      const body = req.postData() ? req.postDataJSON() : null; writes.push({ path, body });
      if (path === '/api/identity/users') {
        const created = { ...users[0], ...body, id: 'new-person', can_manage: true };
        users.push(created); return reply(created, 201);
      }
      const user = users.find(u => path.startsWith(`/api/identity/users/${u.id}`))!;
      if (path.endsWith('/password-reset')) return reply({ status: 'email_requested' }, 202);
      if (path.endsWith('/enabled')) user.enabled = body.enabled;
      else if (path.endsWith('/roles')) user.roles = body.assigned ? [...user.roles, body.role] : user.roles.filter(r => r !== body.role);
      else Object.assign(user, body);
      return reply(user);
    }
    return reply({ detail: 'Fixture endpoint unavailable' }, 404);
  });
  return { writes };
}

test('tenant admin creates a user without selecting a tenant or entering a password', async ({ page }) => {
  const { writes } = await fixture(page);
  await page.goto('/admin/users');
  await expect(page.getByRole('main').getByRole('heading', { name: 'Thành viên tổ chức' })).toBeVisible();
  await expect(page.getByText('Tổ chức A · tenant-a')).toBeVisible();
  await page.getByRole('button', { name: 'Tạo người dùng', exact: true }).click();
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('binh');
  await page.getByLabel('Họ', { exact: true }).fill('Trần');
  await page.getByLabel('Tên', { exact: true }).fill('Bình');
  await page.getByLabel('Email', { exact: true }).fill('binh@example.invalid');
  await page.getByLabel('Đơn vị', { exact: true }).selectOption('north');
  await page.getByLabel('Nhân viên', { exact: true }).check();
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Đã tạo tài khoản');
  expect(writes[0].body).toMatchObject({ username: 'binh', email: 'binh@example.invalid', roles: ['worker'], attributes: { unit_id: 'north' } });
  expect(writes[0].body).not.toHaveProperty('tenant_id');
  expect(writes[0].body).not.toHaveProperty('password');
});

test('tenant admin changes business roles, locks a user and requests password email', async ({ page }) => {
  const { writes } = await fixture(page);
  await page.goto('/admin/users');
  await page.getByRole('button', { name: /person-a · Đang hoạt động/ }).click();
  await page.getByLabel('Người duyệt', { exact: true }).check();
  await expect(page.getByRole('status')).toContainText('Đã cập nhật vai trò');
  await page.getByRole('button', { name: 'Khóa tài khoản', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mở khóa tài khoản', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Gửi email đặt mật khẩu' }).click();
  await expect(page.getByRole('status')).toContainText('Đã yêu cầu gửi email');
  expect(writes.map(w => w.path)).toEqual(['/api/identity/users/person-a/roles', '/api/identity/users/person-a/enabled', '/api/identity/users/person-a/password-reset']);
  await page.screenshot({ path: 'test-results/tenant-users-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Gửi email đặt mật khẩu' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/tenant-users-mobile.png', fullPage: true });
});

test('platform-managed account remains read-only', async ({ page }) => {
  const { writes } = await fixture(page);
  await page.goto('/admin/users');
  await page.getByRole('button', { name: /manager · Đang hoạt động/ }).click();
  await expect(page.getByRole('button', { name: 'Lưu thông tin' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Khóa tài khoản' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Gửi email đặt mật khẩu' })).toBeDisabled();
  expect(writes).toEqual([]);
});

test('ordinary citizen cannot open the user-management page', async ({ page }) => {
  await fixture(page, ['citizen']);
  await page.goto('/admin/users');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Thành viên tổ chức' })).toHaveCount(0);
});
