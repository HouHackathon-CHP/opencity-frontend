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

import { useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { setPinHeading, watchUser, type GeoPoint } from './directions';

/** Đi xa hơn ngưỡng này (m) mới cập nhật state của trang, để không tải lại dữ liệu theo từng nhịp GPS. */
const STATE_UPDATE_M = 150;

function metersBetween(a: GeoPoint, b: GeoPoint): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

function createUserElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'user-current-location-marker';
  el.title = 'Vị trí của bạn';
  el.innerHTML = '<div class="user-pulse-ring"></div><div class="user-center-dot"></div><div class="user-heading-cone"></div>';
  return el;
}

/**
 * Hiện "vị trí của bạn" (kèm hướng nhìn) ngay khi mở trang bản đồ, bám theo khi di chuyển,
 * và zoom vào người dùng ở lần định vị đầu tiên.
 */
export function useLiveUser(
  mapRef: RefObject<MapLibreMap | null>,
  userLocation: GeoPoint | null,
  setUserLocation: Dispatch<SetStateAction<GeoPoint | null>>,
) {
  const markerRef = useRef<Marker | null>(null);
  const headingRef = useRef<number | null>(null);
  const lastStateRef = useRef<GeoPoint | null>(null);
  const zoomedRef = useRef(false);
  const latestRef = useRef<GeoPoint | null>(userLocation);
  latestRef.current = userLocation;

  const place = (point: GeoPoint) => {
    const map = mapRef.current;
    if (!map) return false;
    if (!markerRef.current) {
      markerRef.current = new maplibregl.Marker({ element: createUserElement(), rotationAlignment: 'map', pitchAlignment: 'viewport' })
        .setLngLat([point.lng, point.lat])
        .addTo(map);
      map.on('rotate', () => {
        if (headingRef.current === null && markerRef.current) {
          setPinHeading(markerRef.current.getElement(), null, map.getBearing());
        }
      });
    } else {
      markerRef.current.setLngLat([point.lng, point.lat]);
    }
    setPinHeading(markerRef.current.getElement(), headingRef.current, map.getBearing());
    if (!zoomedRef.current) {
      zoomedRef.current = true;
      map.flyTo({ center: [point.lng, point.lat], zoom: 15, duration: 1000 });
    }
    return true;
  };

  // Theo dõi GPS liên tục
  useEffect(() => {
    const stop = watchUser((fix) => {
      headingRef.current = fix.heading;
      const here = { lat: fix.lat, lng: fix.lng };
      place(here);
      const last = lastStateRef.current;
      if (!last || metersBetween(last, here) >= STATE_UPDATE_M) {
        lastStateRef.current = here;
        setUserLocation(here);
      }
    });
    return () => {
      stop();
      markerRef.current?.remove();
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bản đồ sẵn sàng muộn hơn GPS, hoặc người dùng bấm "Vị trí của tôi"
  useEffect(() => {
    if (userLocation) place(userLocation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLocation]);

  // Thử lại đến khi bản đồ tồn tại
  useEffect(() => {
    if (markerRef.current) return;
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      if ((latestRef.current && place(latestRef.current)) || ticks > 60) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
