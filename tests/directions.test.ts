// SPDX-FileCopyrightText: 2026 HouHackathon-CHP
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { distanceToRouteM } from '../src/lib/directions';

// Đoạn đường thẳng theo kinh độ quanh Hồ Hoàn Kiếm, Hà Nội.
const route: [number, number][] = [
  [105.85, 21.03],
  [105.86, 21.03],
];

describe('distanceToRouteM', () => {
  it('is zero for a point on the route', () => {
    expect(distanceToRouteM({ lat: 21.03, lng: 105.855 }, route)).toBeCloseTo(0, 5);
  });

  it('measures the perpendicular distance to a segment', () => {
    // 0.001 độ vĩ ≈ 110.5 m.
    expect(distanceToRouteM({ lat: 21.031, lng: 105.855 }, route)).toBeCloseTo(110.54, 1);
  });

  it('measures to the nearest endpoint past the end of the route', () => {
    const d = distanceToRouteM({ lat: 21.03, lng: 105.861 }, route);
    const expected = 0.001 * 111320 * Math.cos((21.03 * Math.PI) / 180);
    expect(d).toBeCloseTo(expected, 3);
  });

  it('takes the closest of several segments', () => {
    const lShape: [number, number][] = [...route, [105.86, 21.04]];
    expect(distanceToRouteM({ lat: 21.035, lng: 105.8605 }, lShape)).toBeLessThan(60);
  });

  it('is infinite without at least one segment', () => {
    expect(distanceToRouteM({ lat: 21.03, lng: 105.85 }, [])).toBe(Infinity);
    expect(distanceToRouteM({ lat: 21.03, lng: 105.85 }, [[105.85, 21.03]])).toBe(Infinity);
  });
});
