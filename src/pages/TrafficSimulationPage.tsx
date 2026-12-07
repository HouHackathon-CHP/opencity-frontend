// SPDX-License-Identifier: Apache-2.0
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

import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, Pause, Play, RotateCcw, TrafficCone } from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import type { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useAuth } from '../components/AuthProvider';
import {
  getTrafficSimulationFrame,
  getTrafficSimulationSegments,
  getTrafficSimulationSummary,
  type TrafficSimulationFrame,
  type TrafficSimulationSegments,
  type TrafficSimulationSummary,
} from '../lib/api';

const EMPTY_SEGMENTS: TrafficSimulationSegments = { type: 'FeatureCollection', feature_count: 0, features: [] };
const EMPTY_FRAME: TrafficSimulationFrame = { time_sec: 0, requested_time_sec: 0, feature_count: 0, features: [] };
const TRAFFIC_STYLE = 'https://tiles.openfreemap.org/styles/positron';

function clockLabel(seconds: number) {
  const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
  const secs = (seconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

export function TrafficSimulationPage() {
  const { user } = useAuth();
  const token = user?.access_token ?? '';
  const mapElement = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const activeLaneIds = useRef(new Set<string>());
  const [mapReady, setMapReady] = useState(false);
  const [summary, setSummary] = useState<TrafficSimulationSummary | null>(null);
  const [segments, setSegments] = useState<TrafficSimulationSegments>(EMPTY_SEGMENTS);
  const [frame, setFrame] = useState<TrafficSimulationFrame>(EMPTY_FRAME);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const segmentsRef = useRef(segments);
  segmentsRef.current = segments;

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([getTrafficSimulationSummary(token), getTrafficSimulationSegments(token)])
      .then(([summaryData, segmentData]) => {
        if (!active) return;
        setSummary(summaryData);
        setSegments(segmentData);
        setFrameIndex(0);
        setError('');
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : 'Không tải được dữ liệu mô phỏng.');
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [token]);

  const timeSec = summary?.frame_times[frameIndex] ?? 0;
  useEffect(() => {
    if (!summary) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      getTrafficSimulationFrame(timeSec, token)
        .then((data) => { if (active) { setFrame(data); setError(''); } })
        .catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : 'Không tải được khung mô phỏng.');
        })
        .finally(() => active && setLoading(false));
    }, 160);
    return () => { active = false; window.clearTimeout(timer); };
  }, [summary, timeSec, token]);

  useEffect(() => {
    if (!playing || !summary?.frame_times.length) return;
    const timer = window.setInterval(() => {
      setFrameIndex((previous) => (previous + 1) % summary.frame_times.length);
    }, 1400);
    return () => window.clearInterval(timer);
  }, [playing, summary]);

  useEffect(() => {
    if (!mapElement.current || mapRef.current) return;
    maplibregl.setWorkerUrl(workerUrl);
    const map = new maplibregl.Map({
      container: mapElement.current,
      style: TRAFFIC_STYLE,
      center: [105.83, 21.02],
      zoom: 11.4,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    map.on('load', () => {
      map.addSource('traffic-simulation', {
        type: 'geojson',
        data: segmentsRef.current as any,
        promoteId: 'lane_id',
      });
      map.addLayer({
        id: 'traffic-simulation-segments',
        type: 'line',
        source: 'traffic-simulation',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['coalesce', ['feature-state', 'color'], '#10b981'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 13, 4, 16, 7],
          'line-opacity': ['case', ['boolean', ['feature-state', 'has_data'], false], 0.95, 0.88],
        },
      });
      map.on('click', 'traffic-simulation-segments', (event) => {
        const feature = event.features?.[0];
        if (!feature) return;
        const laneId = String(feature.properties?.lane_id ?? '');
        const state = laneId ? map.getFeatureState({ source: 'traffic-simulation', id: laneId }) : {};
        const speed = typeof state.speed_kmh === 'number' ? `${state.speed_kmh} km/h` : 'Chưa có mẫu ở khung này';
        const count = typeof state.sample_count === 'number' ? state.sample_count : 0;
        new maplibregl.Popup({ closeButton: false, offset: 8 })
          .setLngLat(event.lngLat)
          .setHTML('<strong>' + laneId + '</strong><br>Tốc độ mô phỏng: ' + speed + '<br>Số mẫu: ' + count)
          .addTo(map);
      });
      map.on('mouseenter', 'traffic-simulation-segments', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'traffic-simulation-segments', () => { map.getCanvas().style.cursor = ''; });
      mapRef.current = map;
      setMapReady(true);
    });
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    const source = mapRef.current?.getSource('traffic-simulation') as maplibregl.GeoJSONSource | undefined;
    source?.setData(segments as any);
  }, [mapReady, segments]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const currentLaneIds = new Set(frame.features.map((feature) => feature.lane_id));
    activeLaneIds.current.forEach((laneId) => {
      if (!currentLaneIds.has(laneId)) {
        map.setFeatureState({ source: 'traffic-simulation', id: laneId }, {
          color: '#10b981', has_data: false, speed_kmh: null, sample_count: 0,
        });
      }
    });
    frame.features.forEach((feature) => {
      map.setFeatureState({ source: 'traffic-simulation', id: feature.lane_id }, {
        color: feature.color,
        has_data: true,
        speed_kmh: feature.speed_kmh,
        sample_count: feature.sample_count,
        traffic_level: feature.traffic_level,
      });
    });
    activeLaneIds.current = currentLaneIds;
  }, [frame, mapReady]);

  useEffect(() => () => { activeLaneIds.current.clear(); }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || segments.features.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    segments.features.forEach((feature) => feature.geometry.coordinates.forEach((point) => bounds.extend(point)));
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 48, maxZoom: 13, duration: 700 });
  }, [mapReady, segments]);

  const totals = useMemo(() => frame.features.reduce((result, feature) => {
    result.samples += feature.sample_count;
    result.congested += feature.traffic_level === 'congested' ? 1 : 0;
    result.speed += feature.speed_kmh * feature.sample_count;
    return result;
  }, { samples: 0, congested: 0, speed: 0 }), [frame]);

  const averageSpeed = totals.samples ? (totals.speed / totals.samples).toFixed(1) : '—';

  return (
    <main className="traffic-sim-page">
      <header className="traffic-sim-heading">
        <div>
          <div className="traffic-sim-eyebrow"><TrafficCone size={16} /> GIAO THÔNG ĐÔ THỊ</div>
          <h1>Mô phỏng giao thông</h1>
          <p>Phát lại các quan sát từ mô hình SUMO của nhóm theo từng mốc mô phỏng.</p>
        </div>
        <span className="traffic-sim-badge"><Activity size={15} /> DỮ LIỆU MÔ PHỎNG</span>
      </header>

      {error && <div className="traffic-sim-error"><AlertTriangle size={18} /><span>{error}</span></div>}

      <section className="traffic-sim-layout">
        <div className="traffic-sim-map-card">
          <div ref={mapElement} className="traffic-sim-map" aria-label="Bản đồ các đoạn đường mô phỏng" />
          <div className="traffic-sim-map-caption">Mỗi nét là một làn SUMO; màu thể hiện tốc độ trung bình ở khung đang chọn.</div>
        </div>
        <aside className="traffic-sim-side">
          <div className="traffic-sim-source"><span className="traffic-sim-live-dot" />{summary?.source ?? 'Nguồn SUMO do đội dự án tạo'}</div>
          <div className="traffic-sim-stats">
            <article><span>Đoạn có dữ liệu</span><strong>{frame.feature_count.toLocaleString('vi-VN')}</strong></article>
            <article><span>Mẫu xe quan sát</span><strong>{totals.samples.toLocaleString('vi-VN')}</strong></article>
            <article><span>Tốc độ trung bình</span><strong>{averageSpeed}<small> km/h</small></strong></article>
            <article><span>Làn ùn tắc</span><strong className="traffic-sim-red">{totals.congested.toLocaleString('vi-VN')}</strong></article>
          </div>
          <div className="traffic-sim-legend">
            <h2>Chú giải</h2>
            <span><i className="traffic-dot free" /> Lưu thông</span>
            <span><i className="traffic-dot slow" /> Chậm</span>
            <span><i className="traffic-dot congested" /> Ùn tắc</span>
          </div>
          <div className="traffic-sim-controls">
            <div className="traffic-sim-control-top">
              <button className="traffic-sim-play" onClick={() => setPlaying((value) => !value)} disabled={!summary?.frame_times.length}>
                {playing ? <Pause size={17} /> : <Play size={17} />}{playing ? 'Tạm dừng' : 'Phát mô phỏng'}
              </button>
              <button className="traffic-sim-reset" title="Về đầu mô phỏng" onClick={() => { setPlaying(false); setFrameIndex(0); }}>
                <RotateCcw size={17} />
              </button>
              <strong>{clockLabel(timeSec)}</strong>
            </div>
            <input
              aria-label="Mốc thời gian mô phỏng"
              type="range"
              min={0}
              max={Math.max(0, (summary?.frame_times.length ?? 1) - 1)}
              value={frameIndex}
              onChange={(event) => setFrameIndex(Number(event.currentTarget.value))}
              disabled={!summary?.frame_times.length}
            />
            <div className="traffic-sim-time-range"><span>{clockLabel(summary?.start_time_sec ?? 0)}</span><span>{clockLabel(summary?.end_time_sec ?? 0)}</span></div>
            {summary && <small>{summary.frame_count} khung · bước {summary.interval_sec || '—'} giây · {summary.lane_count.toLocaleString('vi-VN')} đoạn đường</small>}
          </div>
        </aside>
      </section>

      <footer className="traffic-sim-footnote">
        {loading ? 'Đang tải khung mô phỏng…' : `Khung ${clockLabel(frame.time_sec)} · ${summary?.description ?? 'Dữ liệu mô phỏng, không phải trực tiếp.'}`}
      </footer>
    </main>
  );
}
