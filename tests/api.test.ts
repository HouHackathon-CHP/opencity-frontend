// SPDX-FileCopyrightText: 2026 HouHackathon-CHP
// SPDX-License-Identifier: Apache-2.0

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, listTourismDestinations, reportStates, request } from '../src/lib/api';
import { fakeToken } from './helpers';

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('request', () => {
  it('sends the bearer token to the gateway and returns JSON', async () => {
    const fetchMock = mockFetch(200, { ok: true });
    const token = fakeToken({ sub: 'u1', tenant_id: 'demo', realm_access: { roles: ['citizen'] } });
    await expect(request('/api/opencity/hotlines', token)).resolves.toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://localhost:8000/api/opencity/hotlines');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${token}`);
  });

  it('sends no Authorization header for anonymous public reads', async () => {
    const fetchMock = mockFetch(200, []);
    await request('/api/opencity/bulletins', '');
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.headers).not.toHaveProperty('Authorization');
  });

  it('asks the user to sign in on 401', async () => {
    mockFetch(401, { detail: 'Bearer token required' });
    await expect(request('/api/opencity/reports', '')).rejects.toMatchObject({
      status: 401,
      message: 'Vui lòng đăng nhập tài khoản cán bộ để thực hiện thao tác này.',
    });
  });

  it('explains missing permissions on 403', async () => {
    mockFetch(403, { detail: 'reports_dispatcher role required' });
    await expect(request('/api/opencity/reports/1/triage-suggestion', 'x')).rejects.toMatchObject({
      status: 403,
      message: 'Tài khoản của bạn không có quyền thực hiện thao tác này.',
    });
  });

  it('turns FastAPI validation errors into readable field messages', async () => {
    mockFetch(422, { detail: [{ loc: ['body', 'title'], msg: 'Field required' }, { loc: ['body', 'lat'], msg: 'Input should be a number' }] });
    const error = await request('/api/opencity/reports', 'x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe('Trường "title": Field required, Trường "lat": Input should be a number');
  });
});

describe('listTourismDestinations', () => {
  it('omits empty and "all" filters from the query string', async () => {
    const fetchMock = mockFetch(200, []);
    await listTourismDestinations('', { keyword: 'Văn Miếu', category: 'all', district: 'Đống Đa', radius_km: 2, audio_guide_only: true });
    const url = new URL((fetchMock.mock.calls[0] as unknown as [string])[0]);
    expect(url.pathname).toBe('/api/opencity/tourism/destinations');
    expect(Object.fromEntries(url.searchParams)).toEqual({ keyword: 'Văn Miếu', district: 'Đống Đa', radius_km: '2', audio_guide_only: 'true' });
  });
});

describe('reportStates', () => {
  it('labels every workflow state shown to citizens', () => {
    expect(Object.keys(reportStates)).toEqual(['submitted', 'triaged', 'assigned', 'resolved']);
  });
});
