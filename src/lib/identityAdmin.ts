/* SPDX-FileCopyrightText: 2026 HouHackathon-CHP
 * SPDX-License-Identifier: Apache-2.0 */
import { request } from './api';

export type TenantPolicy = {
  tenant: string; label: string; roles: Record<string, string>;
  attributes: Record<string, { label: string; choices: Record<string, string> }>;
};
export type TenantUser = {
  id: string; username: string; first_name: string; last_name: string; email: string;
  enabled: boolean; email_verified: boolean; roles: string[];
  attributes: Record<string, string>; can_manage: boolean;
};
export type UserProfile = Pick<TenantUser, 'first_name' | 'last_name' | 'email' | 'attributes'>;
export type TenantUsers = { items: TenantUser[]; has_more: boolean; first: number; limit: number };
export type IdentityAudit = { items: {
  event_id: string; resource_id: string; actor: string; action: string; created_at: string;
  details: { role?: string; assigned?: boolean; enabled?: boolean; operation_id: string };
}[]; next_before: number | null };

const base = '/api/identity';
function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}
export const identityAdmin = {
  policy: (token: string) => request<TenantPolicy>(`${base}/policy`, token),
  users: (token: string, search = '', first = 0) => request<TenantUsers>(
    `${base}/users?${new URLSearchParams({ search, first: String(first), limit: '20' })}`, token),
  create: (token: string, body: UserProfile & { username: string; roles: string[] }) =>
    request<TenantUser>(`${base}/users`, token, json('POST', body)),
  update: (token: string, id: string, body: UserProfile) =>
    request<TenantUser>(`${base}/users/${encodeURIComponent(id)}`, token, json('PUT', body)),
  enabled: (token: string, id: string, enabled: boolean) =>
    request<TenantUser>(`${base}/users/${encodeURIComponent(id)}/enabled`, token, json('PUT', { enabled })),
  role: (token: string, id: string, role: string, assigned: boolean) =>
    request<TenantUser>(`${base}/users/${encodeURIComponent(id)}/roles`, token, json('PUT', { role, assigned })),
  reset: (token: string, id: string) => request<{ status: string }>(
    `${base}/users/${encodeURIComponent(id)}/password-reset`, token, { method: 'POST' }),
  audit: (token: string) => request<IdentityAudit>(`${base}/audit?limit=15`, token),
};
