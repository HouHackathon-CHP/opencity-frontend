// SPDX-FileCopyrightText: 2026 HouHackathon-CHP
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { categories, featured, serviceHref, services, type Service } from '../src/lib/catalog';

const routerSource = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
const routes = new Set([...routerSource.matchAll(/path="([^"]+)"/g)].map((match) => match[1]));

describe('service catalog', () => {
  it('has unique service ids in known categories', () => {
    const ids = services.map((service) => service.id);
    expect(new Set(ids).size).toBe(ids.length);
    const categoryIds = new Set(categories.map((category) => category.id));
    for (const service of services) expect(categoryIds.has(service.category), service.id).toBe(true);
  });

  it('points every available native service at a real router path', () => {
    for (const service of services.filter((item) => item.kind === 'native' && item.status === 'available')) {
      const path = (service.route ?? '').split('?')[0];
      expect(routes.has(path), `${service.id} -> ${service.route}`).toBe(true);
    }
  });

  it('features only services that exist', () => {
    const ids = new Set(services.map((service) => service.id));
    for (const id of featured) expect(ids.has(id), id).toBe(true);
  });

  it('uses HTTPS for every external link', () => {
    for (const service of services) {
      if (service.externalUrl) expect(service.externalUrl, service.id).toMatch(/^https:\/\//);
    }
  });
});

describe('serviceHref', () => {
  const base: Service = { id: 'x', category: 'c', name: 'n', description: 'd', icon: 'i', kind: 'native', status: 'available', route: '/x', externalUrl: 'https://example.org' };

  it('uses the route for native services', () => {
    expect(serviceHref(base)).toBe('/x');
  });

  it('uses the external URL for links and connectors', () => {
    expect(serviceHref({ ...base, kind: 'link' })).toBe('https://example.org');
    expect(serviceHref({ ...base, kind: 'connector' })).toBe('https://example.org');
  });

  it('has no link for services that are not available yet', () => {
    expect(serviceHref({ ...base, status: 'planned' })).toBeUndefined();
    expect(serviceHref({ ...base, status: 'needs-integration' })).toBeUndefined();
  });
});
