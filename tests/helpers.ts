// SPDX-FileCopyrightText: 2026 HouHackathon-CHP
// SPDX-License-Identifier: Apache-2.0

import type { User } from 'oidc-client-ts';

/** Tạo JWT giả (không ký) mang các claim cần cho phân quyền phía client. */
export function fakeToken(claims: Record<string, unknown>): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'none' })}.${encode(claims)}.sig`;
}

export function fakeUser(roles: string[], extra: Record<string, unknown> = {}): User {
  return {
    access_token: fakeToken({ sub: 'user-1', tenant_id: 'demo', realm_access: { roles }, ...extra }),
    profile: { name: 'Nguyễn Văn A' },
  } as unknown as User;
}
