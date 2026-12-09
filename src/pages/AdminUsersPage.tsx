/* SPDX-FileCopyrightText: 2026 HouHackathon-CHP
 * SPDX-License-Identifier: Apache-2.0 */
import { useAuth } from '../components/AuthProvider';
import { TenantUsersPanel } from '../components/tenant-admin/TenantUsersPanel';

export function AdminUsersPage() {
  const { user } = useAuth();
  const token = user?.access_token || '';
  return <div className="page-width"><TenantUsersPanel key={token} token={token} /></div>;
}
