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

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bus, Car, Footprints } from 'lucide-react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  distanceToRouteM,
  fetchRoadRoute,
  locateUser,
  showRoute,
  watchUser,
  type GeoPoint,
  type RoadRoute,
  type RouteHandle,
  type TravelMode,
} from '../lib/directions';

/** Lệch khỏi đường quá ngưỡng này (m) trong vài lần định vị liên tiếp thì tìm lại đường. */
const OFF_ROUTE_M = 45;
const REROUTE_COOLDOWN_MS = 8000;

type Props = {
  mapRef: RefObject<MapLibreMap | null>;
  destination: GeoPoint & { name: string };
  userLocation?: GeoPoint | null;
  autoStart?: TravelMode | 'bus';
  /** Mặc định chuyển sang trang xe buýt và tìm tuyến đến điểm này. */
  onBus?: () => void;
};

const buttonStyle = (active: boolean): CSSProperties => ({
  flex: 1,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  padding: '8px 6px',
  fontSize: 12.5,
  fontWeight: 600,
  borderRadius: 8,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  border: `1px solid ${active ? '#0369a1' : '#bae6fd'}`,
  background: active ? '#0369a1' : '#f0f9ff',
  color: active ? '#ffffff' : '#0369a1',
});

const formatDistance = (meters: number) =>
  meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;

/** Chỉ đường ngay trên bản đồ của trang. Đặt `key` theo điểm đến để đổi điểm là xoá đường cũ. */
export function DirectionsPanel({ mapRef, destination, userLocation, autoStart, onBus }: Props) {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<TravelMode | null>(autoStart && autoStart !== 'bus' ? autoStart : null);
  const [note, setNote] = useState('');
  const [route, setRoute] = useState<RoadRoute | null>(null);
  const [error, setError] = useState('');
  const userLocationRef = useRef(userLocation);
  userLocationRef.current = userLocation;
  const { lat, lng, name } = destination;

  useEffect(() => {
    if (!mode) return;
    const controller = new AbortController();
    let handle: RouteHandle | undefined;
    let stopWatch: (() => void) | undefined;
    setRoute(null);
    setError('');
    setNote('');

    (async () => {
      try {
        const origin = userLocationRef.current ?? (await locateUser());
        let current = await fetchRoadRoute(origin, { lat, lng }, mode, controller.signal);
        const map = mapRef.current;
        if (controller.signal.aborted || !map) return;
        // Thẻ nổi chứa bảng này đang che một phần bản đồ
        let overlay: HTMLElement | null = rootRef.current;
        while (overlay && getComputedStyle(overlay).position !== 'absolute') overlay = overlay.parentElement;
        if (overlay && !map.getContainer().parentElement?.contains(overlay)) overlay = null;
        handle = showRoute(map, current, mode, origin, { lat, lng, name }, overlay);
        setRoute(current);

        // Bám theo người dùng: cập nhật vị trí/hướng và tự tìm đường mới khi đi chệch
        let offCount = 0;
        let lastReroute = Date.now();
        let rerouting = false;
        stopWatch = watchUser((fix) => {
          handle?.moveOrigin(fix, fix.heading);
          if (rerouting || fix.accuracy > 80 || current.approximate) return;
          offCount = distanceToRouteM(fix, current.coords) > OFF_ROUTE_M ? offCount + 1 : 0;
          if (offCount < 2 || Date.now() - lastReroute < REROUTE_COOLDOWN_MS) return;
          rerouting = true;
          setNote('Bạn đang đi chệch đường, đang tìm lại lộ trình...');
          fetchRoadRoute(fix, { lat, lng }, mode, controller.signal)
            .then((next) => {
              if (controller.signal.aborted) return;
              current = next;
              handle?.update(next);
              setRoute(next);
              setNote('Đã cập nhật lộ trình mới từ vị trí hiện tại của bạn.');
            })
            .catch(() => {})
            .finally(() => {
              rerouting = false;
              offCount = 0;
              lastReroute = Date.now();
            });
        });
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Không tìm được đường đi.');
      }
    })();

    return () => {
      controller.abort();
      stopWatch?.();
      handle?.clear();
    };
  }, [mode, lat, lng, name, mapRef]);

  const autoBusDone = useRef(false);
  const goByBus =
    onBus ??
    (() => {
      const params = new URLSearchParams({ tab: 'find', to_lat: String(lat), to_lng: String(lng), to_name: name });
      navigate(`/bus-search?${params.toString()}`);
    });

  useEffect(() => {
    if (autoStart !== 'bus' || autoBusDone.current) return;
    autoBusDone.current = true;
    goByBus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  return (
    <div ref={rootRef} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 11.5, fontWeight: 600, color: '#475569' }}>Chỉ đường từ vị trí của bạn</span>
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" style={buttonStyle(mode === null)} onClick={goByBus}>
          <Bus size={14} /> Xe buýt
        </button>
        <button type="button" style={buttonStyle(mode === 'foot')} onClick={() => setMode('foot')}>
          <Footprints size={14} /> Đi bộ
        </button>
        <button type="button" style={buttonStyle(mode === 'car')} onClick={() => setMode('car')}>
          <Car size={14} /> Xe cộ
        </button>
      </div>
      {mode && (
        <div style={{ fontSize: 12, color: error ? '#be123c' : '#0f172a' }}>
          {error ||
            (route ? (
              <>
                <strong>{formatDistance(route.distanceM)}</strong> • khoảng{' '}
                <strong>{Math.max(1, Math.round(route.durationS / 60))} phút</strong>
                {route.approximate && ' (ước tính theo đường thẳng)'}
              </>
            ) : (
              'Đang tìm đường...'
            ))}
          {!error && note && <div style={{ marginTop: 4, color: '#b45309', fontWeight: 600 }}>{note}</div>}
        </div>
      )}
    </div>
  );
}
