// SPDX-FileCopyrightText: 2026 HouHackathon-CHP
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { displayName, rolesOf, unitOf } from '../src/lib/auth';
import { canDispatch, canManage, canOpenFeature, canManageUsers, managementOf } from '../src/lib/permissions';
import { fakeUser } from './helpers';

describe('auth claims', () => {
  it('reads realm roles and unit from the access token', () => {
    const user = fakeUser(['citizen', 'reports_operator'], { unit_id: 'transport' });
    expect(rolesOf(user)).toEqual(['citizen', 'reports_operator']);
    expect(unitOf(user)).toBe('transport');
  });

  it('returns no roles for anonymous or malformed tokens', () => {
    expect(rolesOf(null)).toEqual([]);
    expect(rolesOf({ access_token: 'not-a-jwt', profile: {} } as never)).toEqual([]);
    expect(unitOf(null)).toBeNull();
  });

  it('falls back to a generic display name', () => {
    expect(displayName(fakeUser([]))).toBe('Nguyễn Văn A');
    expect(displayName(null)).toBe('Người dùng');
  });
});

describe('management permissions', () => {
  it('keeps tenant user administration separate from business and platform roles', () => {
    expect(canManageUsers(fakeUser(['tenant_admin']))).toBe(true);
    expect(canManageUsers(fakeUser(['admin']))).toBe(false);
    expect(canManageUsers(fakeUser(['citizen']))).toBe(false);
    expect(managementOf(fakeUser(['tenant_admin']))).toEqual([]);
    expect(canOpenFeature(fakeUser(['tenant_admin']), 'reports')).toBe(false);
    expect(canOpenFeature(fakeUser(['tenant_admin']), 'air_quality')).toBe(true);
  });
  it('grants every feature to admin', () => {
    const admin = fakeUser(['admin']);
    expect(managementOf(admin)).toContain('reports');
    expect(managementOf(admin)).toContain('parking');
    expect(canDispatch(admin)).toBe(true);
  });

  it('limits report operators to a known unit', () => {
    expect(canManage(fakeUser(['reports_operator'], { unit_id: 'environment' }), 'reports')).toBe(true);
    expect(canManage(fakeUser(['reports_operator']), 'reports')).toBe(false);
    expect(canManage(fakeUser(['reports_operator'], { unit_id: 'unknown-unit' }), 'reports')).toBe(false);
  });

  it('lets dispatchers manage reports without a unit', () => {
    const dispatcher = fakeUser(['reports_dispatcher']);
    expect(canManage(dispatcher, 'reports')).toBe(true);
    expect(canDispatch(dispatcher)).toBe(true);
    expect(canManage(dispatcher, 'bulletins')).toBe(false);
  });

  it('does not treat the legacy core operator role as OpenCity staff', () => {
    expect(managementOf(fakeUser(['operator']))).toEqual([]);
  });

  it('maps each feature role to exactly its feature', () => {
    expect(managementOf(fakeUser(['air_quality_operator']))).toEqual(['air_quality']);
    expect(managementOf(fakeUser(['hotlines_operator', 'tourism_operator']))).toEqual(['hotlines', 'tourism']);
  });
});

describe('feature visibility', () => {
  it('keeps public features open to everyone', () => {
    for (const feature of ['bulletins', 'air_quality', 'hotlines', 'bus_search', 'tourism', 'facilities', 'parking'] as const) {
      expect(canOpenFeature(null, feature)).toBe(true);
    }
  });

  it('shows citizen features to citizens and hides other staff pages', () => {
    expect(canOpenFeature(fakeUser(['citizen']), 'reports')).toBe(true);
    const staff = fakeUser(['surveys_operator']);
    expect(canOpenFeature(staff, 'surveys')).toBe(true);
    expect(canOpenFeature(staff, 'appointments')).toBe(false);
  });
});
