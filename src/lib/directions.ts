/* Copyright 2026 HouHackathon-CHP

 Licensed under the Apache License, Version 2.0 (the "License");
 you may not use this file except in compliance with the License.
 You may obtain a copy of the License at

     http://www.apache.org/licenses/LICENSE-2.0

 Unless required by applicable law or agreed to in writing, software
 distributed under the License is distributed on an "AS IS" BASIS,
 WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 See the License for the specific language governing permissions and
 limitations under the License. */

import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';

export type GeoPoint = { lat: number; lng: number };
export type TravelMode = 'foot' | 'car';

export type RoadRoute = {
  coords: [number, number][];
  distanceM: number;
  durationS: number;
  /** true khi dịch vụ định tuyến lỗi và đường vẽ chỉ là đường chim bay */
  approximate: boolean;
};

export type PinKind = 'origin' | 'destination' | 'board' | 'alight' | 'transfer';

const PINS: Record<PinKind, { color: string; icon: string }> = {
  origin: {
    color: '#059669',
    icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  },
  destination: {
    color: '#e11d48',
    icon: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" fill="currentColor"/><path d="M4 22v-7"/>',
  },
  board: {
    color: '#0369a1',
    icon: '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>',
  },
  alight: {
    color: '#d97706',
    icon: '<circle cx="13" cy="4" r="2" fill="currentColor"/><path d="m7 22 3-7"/><path d="m16 22-2-6-3-3 1-5"/><path d="M6 12l2-3 4-1 3 4 3 1"/>',
  },
  transfer: {
    color: '#7c3aed',
    icon: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
  },
};

/** Marker hình tròn có icon, dùng chung cho mọi lộ trình trên bản đồ. */
export function createPinElement(kind: PinKind, title: string): HTMLDivElement {
  const el = document.createElement('div');
  el.title = title;
  el.style.cssText = `width:30px;height:30px;border-radius:50%;background:${PINS[kind].color};color:#fff;border:2.5px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:5;`;
  el.innerHTML = `<div class="pin-heading" style="display:none;position:absolute;left:50%;top:50%;width:0;height:0;margin:-30px 0 0 -9px;transform-origin:9px 30px;border-left:9px solid transparent;border-right:9px solid transparent;border-bottom:16px solid ${PINS[kind].color};pointer-events:none"></div><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${PINS[kind].icon}</svg>`;
  return el;
}

export function locateUser(): Promise<GeoPoint> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Trình duyệt không hỗ trợ định vị.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => reject(new Error('Không lấy được vị trí của bạn. Hãy cho phép định vị rồi thử lại.')),
      { timeout: 8000, enableHighAccuracy: true },
    );
  });
}

function straightDistanceM(a: GeoPoint, b: GeoPoint): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

/** Đường bám theo phố. Máy chủ routed-foot cho đúng lối đi bộ (router.project-osrm.org chỉ có ô tô). */
export async function fetchRoadRoute(
  from: GeoPoint,
  to: GeoPoint,
  mode: TravelMode,
  signal?: AbortSignal,
): Promise<RoadRoute> {
  const pair = `${from.lng},${from.lat};${to.lng},${to.lat}`;
  const query = '?overview=full&geometries=geojson';
  const urls =
    mode === 'foot'
      ? [`https://routing.openstreetmap.de/routed-foot/route/v1/foot/${pair}${query}`]
      : [
          `https://routing.openstreetmap.de/routed-car/route/v1/driving/${pair}${query}`,
          `https://router.project-osrm.org/route/v1/driving/${pair}${query}`,
        ];

  for (const url of urls) {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) continue;
      const route = (await response.json())?.routes?.[0];
      if (route?.geometry?.coordinates?.length > 1) {
        return {
          coords: route.geometry.coordinates,
          distanceM: route.distance,
          durationS: route.duration,
          approximate: false,
        };
      }
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  const distanceM = straightDistanceM(from, to);
  return {
    coords: [
      [from.lng, from.lat],
      [to.lng, to.lat],
    ],
    distanceM,
    durationS: distanceM / (mode === 'foot' ? 1.25 : 7),
    approximate: true,
  };
}

export type UserFix = GeoPoint & { heading: number | null; accuracy: number };

/**
 * Theo dõi vị trí liên tục. Hướng nhìn lấy từ GPS khi đang di chuyển, còn đứng yên thì lấy từ la bàn của thiết bị.
 * Trả về hàm dừng theo dõi.
 */
export function watchUser(onFix: (fix: UserFix) => void, onError?: (message: string) => void): () => void {
  if (!('geolocation' in navigator)) {
    onError?.('Trình duyệt không hỗ trợ định vị.');
    return () => {};
  }
  let compass: number | null = null;
  const onOrientation = (event: Event) => {
    const e = event as DeviceOrientationEvent & { webkitCompassHeading?: number };
    if (typeof e.webkitCompassHeading === 'number') compass = e.webkitCompassHeading;
    else if (e.absolute && typeof e.alpha === 'number') compass = (360 - e.alpha) % 360;
  };
  window.addEventListener('deviceorientationabsolute', onOrientation, true);
  window.addEventListener('deviceorientation', onOrientation, true);

  const id = navigator.geolocation.watchPosition(
    (pos) => {
      const gps = pos.coords.heading;
      onFix({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        heading: typeof gps === 'number' && !Number.isNaN(gps) ? gps : compass,
      });
    },
    () => onError?.('Không lấy được vị trí của bạn. Hãy cho phép định vị rồi thử lại.'),
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
  );
  return () => {
    navigator.geolocation.clearWatch(id);
    window.removeEventListener('deviceorientationabsolute', onOrientation, true);
    window.removeEventListener('deviceorientation', onOrientation, true);
  };
}

/** Khoảng cách (m) từ một điểm tới đường đi, dùng để biết người dùng có đang đi chệch lộ trình không. */
export function distanceToRouteM(point: GeoPoint, coords: [number, number][]): number {
  const kx = 111320 * Math.cos((point.lat * Math.PI) / 180);
  const ky = 110540;
  let best = Infinity;
  for (let i = 0; i < coords.length - 1; i++) {
    const ax = (coords[i][0] - point.lng) * kx;
    const ay = (coords[i][1] - point.lat) * ky;
    const bx = (coords[i + 1][0] - point.lng) * kx;
    const by = (coords[i + 1][1] - point.lat) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    const u = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len));
    best = Math.min(best, Math.hypot(ax + u * dx, ay + u * dy));
  }
  return best;
}

/**
 * Quay mũi tên hướng nhìn trên marker "vị trí của bạn".
 * Chưa có hướng thật (máy tính không có la bàn) thì marker của bản đồ chính hiển thị mũi tên mờ chỉ theo hướng camera.
 */
export function setPinHeading(el: HTMLElement, heading: number | null, cameraBearing = 0) {
  const cone = el.querySelector<HTMLElement>('.pin-heading, .user-heading-cone');
  if (!cone) return;
  const isUser = cone.classList.contains('user-heading-cone');
  if (heading === null && !isUser) {
    cone.style.display = 'none';
    return;
  }
  cone.style.display = 'block';
  cone.classList.toggle('unknown', heading === null);
  cone.style.transform = `rotate(${heading ?? cameraBearing}deg)`;
}

const SOURCE = 'directions-source';
const CASING = 'directions-casing';
const LINE = 'directions-line';

/** Chừa chỗ cho thẻ nổi đang che một phần bản đồ. */
function fitPadding(map: MapLibreMap, overlay: Element | null) {
  const padding = { top: 60, bottom: 60, left: 60, right: 60 };
  if (!overlay) return padding;
  const box = map.getContainer().getBoundingClientRect();
  const card = overlay.getBoundingClientRect();
  if (card.width > box.width * 0.6) {
    const covered = Math.min(card.height + 30, box.height * 0.6);
    if (card.top + card.height / 2 > box.top + box.height / 2) padding.bottom = covered;
    else padding.top = covered;
  } else {
    const covered = Math.min(card.width + 40, box.width * 0.55);
    if (card.left + card.width / 2 > box.left + box.width / 2) padding.right = covered;
    else padding.left = covered;
  }
  return padding;
}

export type RouteHandle = {
  /** Vẽ lại đường đi mới (khi đi chệch) mà không dời camera. */
  update: (route: RoadRoute) => void;
  moveOrigin: (point: GeoPoint, heading: number | null) => void;
  clear: () => void;
};

/** Vẽ lộ trình (đi bộ: nét đứt) cùng hai marker đầu/cuối. */
export function showRoute(
  map: MapLibreMap,
  route: RoadRoute,
  mode: TravelMode,
  from: GeoPoint,
  to: GeoPoint & { name: string },
  overlay: Element | null,
  heading: number | null = null,
): RouteHandle {
  const toData = (r: RoadRoute): GeoJSON.Feature<GeoJSON.LineString> => ({
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: r.coords },
  });

  const source = map.getSource(SOURCE) as GeoJSONSource | undefined;
  if (source) {
    source.setData(toData(route));
  } else {
    map.addSource(SOURCE, { type: 'geojson', data: toData(route) });
    map.addLayer({
      id: CASING,
      type: 'line',
      source: SOURCE,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 9 },
    });
    map.addLayer({
      id: LINE,
      type: 'line',
      source: SOURCE,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#0284c7', 'line-width': 5 },
    });
  }
  map.setPaintProperty(LINE, 'line-color', mode === 'foot' ? '#334155' : '#0284c7');
  map.setPaintProperty(LINE, 'line-dasharray', mode === 'foot' ? [1.2, 1.2] : [1, 0]);

  const originEl = createPinElement('origin', 'Vị trí của bạn');
  setPinHeading(originEl, heading);
  const originMarker = new maplibregl.Marker({ element: originEl }).setLngLat([from.lng, from.lat]).addTo(map);
  const destMarker = new maplibregl.Marker({ element: createPinElement('destination', to.name) })
    .setLngLat([to.lng, to.lat])
    .addTo(map);

  const bounds = new maplibregl.LngLatBounds();
  bounds.extend([from.lng, from.lat]);
  bounds.extend([to.lng, to.lat]);
  route.coords.forEach((point) => bounds.extend(point));
  map.fitBounds(bounds, { padding: fitPadding(map, overlay), maxZoom: 16.5, pitch: 0, bearing: 0, duration: 900 });

  return {
    update: (next) => {
      (map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(toData(next));
    },
    moveOrigin: (point, h) => {
      originMarker.setLngLat([point.lng, point.lat]);
      setPinHeading(originEl, h);
    },
    clear: () => {
      originMarker.remove();
      destMarker.remove();
      try {
        (map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [] });
      } catch {
        // bản đồ đã bị huỷ khi rời trang
      }
    },
  };
}
