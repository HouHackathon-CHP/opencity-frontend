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
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  BusFront,
  ChevronDown,
  ChevronRight,
  Compass,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  Heart,
  Info,
  Landmark,
  Layers,
  Map as MapIcon,
  MapPin,
  Megaphone,
  Radio,
  Search,
  SquareParking,
  Stethoscope,
  X,
} from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import type { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { useAuth } from '../components/AuthProvider';
import { apiBase } from '../lib/auth';
import {
  listFacilities,
  listParking,
  listTourismDestinations,
  request,
  type AirQualitySummary,
  type Bulletin,
  type FacilitySummary,
  type ParkingSummary,
  type Report,
  type ReportsDashboard,
  type StationItem,
  type TourismDestination,
} from '../lib/api';
import { categories, serviceHref, services, type Service } from '../lib/catalog';

const POSITRON_3D_STYLE = 'https://tiles.openfreemap.org/styles/positron';
const favoriteKey = 'opencity-favorites-v1';

const FALLBACK_STATIONS: Array<{
  station_code: string;
  station_name: string;
  aqi: number | null;
  pm25: number | null;
  latitude: number;
  longitude: number;
  provider: string;
}> = [
  { station_code: 'hn-bk', station_name: 'ĐH Bách Khoa - Giải Phóng', aqi: null, pm25: null, latitude: 21.0056, longitude: 105.8433, provider: 'WAQI Hà Nội' },
  { station_code: 'hn-nc', station_name: 'Công viên Nhân Chính', aqi: null, pm25: null, latitude: 21.0031, longitude: 105.7955, provider: 'WAQI Hà Nội' },
  { station_code: 'hn-kdt', station_name: 'Khuất Duy Tiến - Thanh Xuân', aqi: null, pm25: null, latitude: 20.9963, longitude: 105.8021, provider: 'WAQI Hà Nội' },
  { station_code: 'hn-nvc', station_name: '556 Nguyễn Văn Cừ - Long Biên', aqi: null, pm25: null, latitude: 21.0491, longitude: 105.8831, provider: 'WAQI Hà Nội' },
  { station_code: 'hn-hk', station_name: 'Hoàn Kiếm - Trung tâm', aqi: null, pm25: null, latitude: 21.0285, longitude: 105.8542, provider: 'WAQI Hà Nội' },
  { station_code: 'hn-th', station_name: 'Tây Hồ - Quảng An', aqi: null, pm25: null, latitude: 21.0667, longitude: 105.8235, provider: 'WAQI Hà Nội' },
  { station_code: 'hn-op', station_name: 'OceanPark - Gia Lâm', aqi: null, pm25: null, latitude: 20.9942, longitude: 105.9438, provider: 'WAQI Hà Nội' },
];

function getAqiTone(aqi: number | null | undefined) {
  if (aqi === null || aqi === undefined || Number.isNaN(aqi)) {
    return { level: 'Chờ đồng bộ', color: '#64748b', bg: 'rgba(100,116,139,0.12)', text: '#64748b' };
  }
  if (aqi <= 50) return { level: 'Tốt', color: '#10b981', bg: 'rgba(16,185,129,0.14)', text: '#059669' };
  if (aqi <= 100) return { level: 'Trung bình', color: '#f59e0b', bg: 'rgba(245,158,11,0.14)', text: '#d97706' };
  if (aqi <= 150) return { level: 'Kém', color: '#f97316', bg: 'rgba(249,115,22,0.15)', text: '#ea580c' };
  if (aqi <= 200) return { level: 'Xấu', color: '#ef4444', bg: 'rgba(239,68,68,0.15)', text: '#dc2626' };
  return { level: 'Rất xấu', color: '#a855f7', bg: 'rgba(168,85,247,0.15)', text: '#9333ea' };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createCirclePolygon(lng: number, lat: number, radiusKm = 2.6, points = 36): number[][] {
  const coords: number[][] = [];
  const earthRadiusKm = 6371;
  const latRad = (lat * Math.PI) / 180;
  for (let i = 0; i <= points; i += 1) {
    const angle = (i / points) * 2 * Math.PI;
    const dLat = (radiusKm / earthRadiusKm) * Math.sin(angle) * (180 / Math.PI);
    const dLng = ((radiusKm / earthRadiusKm) * Math.cos(angle) * (180 / Math.PI)) / Math.cos(latRad);
    coords.push([lng + dLng, lat + dLat]);
  }
  return coords;
}

function shortStationName(name: string, maxLen = 24) {
  const cleaned = name
    .replace(/^Hà Nội:\s*/i, '')
    .replace(/^Hà Nội\s*\/\s*/i, '')
    .replace(/,\s*Vietnam$/i, '')
    .replace(/\s*\([^)]{6,}\)\s*$/g, '')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

function setup3DBuildings(map: MapLibreMap) {
  if (map.getLayer('opencity-3d-buildings')) return;
  const style = map.getStyle();
  if (!style?.layers) return;

  const buildingLayer = style.layers.find(
    (l) =>
      (l.id.includes('building') || (l as { 'source-layer'?: string })['source-layer'] === 'building') &&
      l.type === 'fill',
  );
  if (!buildingLayer || !('source' in buildingLayer)) return;

  const sourceId = buildingLayer.source as string;
  const sourceLayer = (buildingLayer as { 'source-layer'?: string })['source-layer'] || 'building';
  const labelLayerId = style.layers.find(
    (l) => l.type === 'symbol' && (l.layout as Record<string, unknown> | undefined)?.['text-field'],
  )?.id;

  try {
    map.addLayer(
      {
        id: 'opencity-3d-buildings',
        source: sourceId,
        'source-layer': sourceLayer,
        type: 'fill-extrusion',
        minzoom: 10.5,
        paint: {
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], ['get', 'height'], 18],
            0, '#e2e8f0',
            25, '#cbd5e1',
            70, '#94a3b8',
            150, '#64748b',
          ],
          'fill-extrusion-height': [
            'interpolate',
            ['linear'],
            ['zoom'],
            11, 0,
            13, ['coalesce', ['get', 'render_height'], ['get', 'height'], 18],
          ],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0],
          'fill-extrusion-opacity': 0.9,
        },
      },
      labelLayerId,
    );
  } catch {
    /* ignore if style not ready */
  }
}

function setupWardBoundaries(map: MapLibreMap, visible: boolean) {
  try {
    if (!map.getSource('gm-ward-boundaries')) {
      const boundariesUrl = `${apiBase.replace(/\/$/, '')}/api/opencity/wards/boundaries`;
      map.addSource('gm-ward-boundaries', {
        type: 'geojson',
        data: boundariesUrl,
      });
    }

    const beforeLayer = map.getLayer('opencity-3d-buildings') ? 'opencity-3d-buildings' : undefined;
    const visibility = visible ? 'visible' : 'none';

    if (!map.getLayer('gm-ward-fill')) {
      map.addLayer(
        {
          id: 'gm-ward-fill',
          type: 'fill',
          source: 'gm-ward-boundaries',
          layout: { visibility },
          paint: {
            'fill-color': [
              'match',
              ['get', 'type'],
              'Phường',
              '#3b82f6',
              'Xã',
              '#10b981',
              'Thị trấn',
              '#8b5cf6',
              '#64748b',
            ],
            'fill-opacity': 0.14,
          },
        },
        beforeLayer,
      );
    }

    if (!map.getLayer('gm-ward-line')) {
      map.addLayer(
        {
          id: 'gm-ward-line',
          type: 'line',
          source: 'gm-ward-boundaries',
          layout: { visibility },
          paint: {
            'line-color': '#2563eb',
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.7, 14, 1.5],
            'line-opacity': 0.45,
          },
        },
        beforeLayer,
      );
    }
  } catch {
    /* ignore if style not ready */
  }
}

function fold(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function statusBadge(status: Service['status']) {
  switch (status) {
    case 'available':
      return { label: 'Sẵn sàng dùng', className: 'status-tag-available', dot: true };
    case 'planned':
      return { label: 'Đang phát triển', className: 'status-tag-planned', dot: false };
    case 'needs-integration':
    default:
      return { label: 'Chờ kết nối API', className: 'status-tag-integration', dot: false };
  }
}

function kindBadge(kind: Service['kind']) {
  switch (kind) {
    case 'native':
      return { label: 'OpenCity Trực tiếp', className: 'kind-tag-native' };
    case 'connector':
      return { label: 'Đầu nối DX-OS', className: 'kind-tag-connector' };
    case 'link':
    default:
      return { label: 'Cổng đối tác', className: 'kind-tag-link' };
  }
}

function ServiceCard({
  service,
  favorite,
  onFavorite,
  onDetails,
}: {
  service: Service;
  favorite: boolean;
  onFavorite: (id: string) => void;
  onDetails: (service: Service) => void;
}) {
  const href = serviceHref(service);
  const statusInfo = statusBadge(service.status);
  const kindInfo = kindBadge(service.kind);

  const cardInner = (
    <>
      <div className="service-card-header">
        <div className={`service-icon-box tone-${service.category}`}>
          <Icon name={service.icon} size={20} />
        </div>
        <div className="service-card-badges">
          <span className={`service-kind-badge ${kindInfo.className}`}>{kindInfo.label}</span>
          <span className={`service-status-pill ${statusInfo.className}`}>
            {statusInfo.dot && <span className="status-live-indicator" />}
            {statusInfo.label}
          </span>
        </div>
      </div>

      <div className="service-card-body">
        <h4 className="service-name">{service.name}</h4>
        <p className="service-desc">{service.description}</p>
      </div>

      <div className="service-card-footer">
        <span className="service-action-hint">
          {href ? (
            <>
              Mở chức năng
              {service.kind === 'native' ? <ArrowRight size={14} /> : <ExternalLink size={13} />}
            </>
          ) : (
            <>
              Xem chi tiết
              <ChevronRight size={14} />
            </>
          )}
        </span>
      </div>
    </>
  );

  return (
    <div className={`service-card ${service.status === 'available' ? 'is-available' : ''}`}>
      {href && service.kind === 'native' ? (
        <Link className="service-card-clickable" to={href}>
          {cardInner}
        </Link>
      ) : href ? (
        <a className="service-card-clickable" href={href} target="_blank" rel="noreferrer noopener">
          {cardInner}
        </a>
      ) : (
        <button className="service-card-clickable" type="button" onClick={() => onDetails(service)}>
          {cardInner}
        </button>
      )}

      <button
        className={`favorite-toggle-btn ${favorite ? 'active' : ''}`}
        type="button"
        title={favorite ? 'Bỏ lưu yêu thích' : 'Lưu vào mục yêu thích'}
        aria-label={favorite ? `Bỏ yêu thích ${service.name}` : `Yêu thích ${service.name}`}
        onClick={(e) => {
          e.stopPropagation();
          onFavorite(service.id);
        }}
      >
        <Heart size={15} fill={favorite ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
}

export function CatalogPage() {
  const { user } = useAuth();
  const token = user?.access_token;

  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [showInactiveStations, setShowInactiveStations] = useState(false);
  const [is3D, setIs3D] = useState(true);
  const [showAqiLayer, setShowAqiLayer] = useState(true);
  const [showWardsLayer, setShowWardsLayer] = useState(false);
  const [showTourismLayer, setShowTourismLayer] = useState(false);
  const [showParkingLayer, setShowParkingLayer] = useState(false);
  const [showHealthcareLayer, setShowHealthcareLayer] = useState(false);
  const [showEducationLayer, setShowEducationLayer] = useState(false);
  const [showHotspotsLayer, setShowHotspotsLayer] = useState(false);
  const [activeFocus, setActiveFocus] = useState<
    'all' | 'aqi' | 'tourism' | 'parking' | 'healthcare' | 'education' | 'hotspots'
  >('all');
  const [rightTab, setRightTab] = useState<'overview' | 'items'>('overview');
  const [summary, setSummary] = useState<AirQualitySummary | null>(null);
  const [stations, setStations] = useState<StationItem[]>([]);
  const [bulletins, setBulletins] = useState<Bulletin[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [tourismItems, setTourismItems] = useState<TourismDestination[]>([]);
  const [parkingItems, setParkingItems] = useState<ParkingSummary[]>([]);
  const [healthcareItems, setHealthcareItems] = useState<FacilitySummary[]>([]);
  const [educationItems, setEducationItems] = useState<FacilitySummary[]>([]);
  const [reportsSummary, setReportsSummary] = useState<ReportsDashboard | null>(null);
  const [selectedStationCode, setSelectedStationCode] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const popupRef = useRef<maplibregl.Popup | null>(null);

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'planned' | 'needs-integration'>('available');
  const [directoryExpanded, setDirectoryExpanded] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(favoriteKey) || '[]');
      return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });
  const [details, setDetails] = useState<Service | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const authToken = token ?? '';
    Promise.allSettled([
      request<AirQualitySummary>('/api/opencity/air-quality/summary', authToken),
      request<StationItem[]>('/api/opencity/air-quality/stations', authToken),
      request<Bulletin[]>('/api/opencity/bulletins', authToken),
      request<ReportsDashboard>('/api/opencity/reports/dashboard', authToken),
      request<Report[]>('/api/opencity/reports', authToken),
      listTourismDestinations(authToken),
      listParking(authToken),
      listFacilities(authToken, { facility_type: 'healthcare' }),
      listFacilities(authToken, { facility_type: 'education' }),
    ]).then(([sumRes, staRes, bulRes, repDashRes, repListRes, tourRes, parkRes, healthRes, eduRes]) => {
      if (!active) return;
      if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
      if (staRes.status === 'fulfilled' && Array.isArray(staRes.value)) setStations(staRes.value);
      if (bulRes.status === 'fulfilled' && Array.isArray(bulRes.value)) setBulletins(bulRes.value.slice(0, 4));
      if (repDashRes.status === 'fulfilled') setReportsSummary(repDashRes.value);
      if (repListRes.status === 'fulfilled' && Array.isArray(repListRes.value)) {
        setReports(repListRes.value.filter((r) => typeof r.latitude === 'number' && typeof r.longitude === 'number').slice(0, 40));
      }
      if (tourRes.status === 'fulfilled' && Array.isArray(tourRes.value)) setTourismItems(tourRes.value);
      if (parkRes.status === 'fulfilled' && Array.isArray(parkRes.value)) setParkingItems(parkRes.value);
      if (healthRes.status === 'fulfilled' && Array.isArray(healthRes.value)) setHealthcareItems(healthRes.value);
      if (eduRes.status === 'fulfilled' && Array.isArray(eduRes.value)) setEducationItems(eduRes.value);
    });
    return () => {
      active = false;
    };
  }, [token]);

  const allMappedStations = useMemo(() => {
    if (stations.length > 0) {
      return stations.map((s) => ({
        station_code: s.code,
        station_name: s.name,
        short_name: shortStationName(s.name, 22),
        aqi: s.latest_reading?.aqi ?? null,
        pm25: s.latest_reading?.pm25 ?? null,
        latitude: s.latitude,
        longitude: s.longitude,
        provider: s.address || s.area_type || 'Trạm quan trắc Hà Nội',
        isActive:
          s.latest_reading !== null &&
          s.latest_reading !== undefined &&
          s.status !== 'maintenance' &&
          s.status !== 'hidden',
      }));
    }
    return FALLBACK_STATIONS.map((s) => ({
      ...s,
      short_name: shortStationName(s.station_name, 22),
      isActive: s.aqi !== null,
    }));
  }, [stations]);

  const inactiveCount = useMemo(
    () => allMappedStations.filter((s) => !s.isActive).length,
    [allMappedStations],
  );

  const effectiveStations = useMemo(() => {
    if (showInactiveStations) return allMappedStations;
    const activeOnly = allMappedStations.filter((s) => s.isActive);
    return activeOnly.length > 0 ? activeOnly : allMappedStations;
  }, [allMappedStations, showInactiveStations]);

  const avgAqi = useMemo(() => {
    if (summary?.average_aqi !== undefined && summary?.average_aqi !== null) {
      return Math.round(summary.average_aqi);
    }
    const vals = effectiveStations.map((s) => s.aqi).filter((v): v is number => v !== null);
    if (vals.length === 0) return null;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [summary, effectiveStations]);

  const aqiTone = getAqiTone(avgAqi);

  // Initialize MapLibre 3D Map on Dashboard
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    try {
      maplibregl.setWorkerUrl(workerUrl);
      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: POSITRON_3D_STYLE,
        center: [105.834, 21.024],
        zoom: 12.6,
        pitch: 52,
        bearing: -15,
        attributionControl: false,
      });
      const openPopup = (lngLat: [number, number], html: string) => {
        popupRef.current?.remove();
        popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: '280px', offset: 12 })
          .setLngLat(lngLat)
          .setHTML(html)
          .addTo(map);
      };

      map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
      map.on('load', () => {
        setup3DBuildings(map);
        setupWardBoundaries(map, false);

        const beforeBuildings = map.getLayer('opencity-3d-buildings') ? 'opencity-3d-buildings' : undefined;

        if (!map.getSource('gm-aqi-zones')) {
          map.addSource('gm-aqi-zones', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });
        }
        if (!map.getLayer('gm-aqi-zones-fill')) {
          map.addLayer(
            {
              id: 'gm-aqi-zones-fill',
              type: 'fill',
              source: 'gm-aqi-zones',
              paint: {
                'fill-color': ['get', 'color'],
                'fill-opacity': ['case', ['boolean', ['get', 'isSelected'], false], 0.3, 0.16],
              },
            },
            beforeBuildings,
          );
        }
        if (!map.getLayer('gm-aqi-zones-line')) {
          map.addLayer(
            {
              id: 'gm-aqi-zones-line',
              type: 'line',
              source: 'gm-aqi-zones',
              paint: {
                'line-color': ['get', 'color'],
                'line-width': ['case', ['boolean', ['get', 'isSelected'], false], 2.6, 1.6],
                'line-dasharray': [3, 2],
                'line-opacity': 0.85,
              },
            },
            beforeBuildings,
          );
        }
        const hoverPopup = new maplibregl.Popup({
          closeButton: false,
          closeOnClick: false,
          maxWidth: '240px',
          offset: 10,
        });

        const showHover = (lngLat: [number, number] | maplibregl.LngLatLike, html: string) => {
          hoverPopup.setLngLat(lngLat).setHTML(html).addTo(map);
        };
        const hideHover = () => {
          hoverPopup.remove();
        };

        map.on('mouseenter', 'gm-aqi-zones-fill', () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mousemove', 'gm-aqi-zones-fill', (e) => {
          const p = e.features?.[0]?.properties;
          if (!p) return;
          showHover(
            e.lngLat,
            `<div style="font-family:inherit;font-size:12px;line-height:1.35;">
              <div style="font-weight:700;color:#0f172a;">${escapeHtml(shortStationName(String(p.name || ''), 28))}</div>
              <div style="color:${escapeHtml(String(p.textColor || '#475569'))};font-weight:600;">
                VN-AQI ${p.aqi !== '' && p.aqi !== undefined ? p.aqi : '—'} • ${escapeHtml(String(p.level || ''))}
              </div>
            </div>`,
          );
        });
        map.on('mouseleave', 'gm-aqi-zones-fill', () => {
          map.getCanvas().style.cursor = '';
          hideHover();
        });
        map.on('click', 'gm-aqi-zones-fill', (e) => {
          const feat = e.features?.[0];
          const p = feat?.properties;
          if (!p) return;
          if (typeof p.code === 'string') setSelectedStationCode(p.code);
          openPopup(
            [e.lngLat.lng, e.lngLat.lat],
            `<div style="font-family:inherit;font-size:12.5px;line-height:1.45;">
              <div style="font-size:11px;font-weight:700;color:${escapeHtml(String(p.textColor || '#0f172a'))};margin-bottom:2px;">Vùng quan trắc AQI • ${escapeHtml(String(p.level || ''))}</div>
              <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">${escapeHtml(String(p.name || ''))}</div>
              <div style="color:#475569;margin-bottom:6px;">VN-AQI: <strong>${p.aqi !== null && p.aqi !== undefined && p.aqi !== '' ? p.aqi : 'Chưa có'}</strong></div>
              <a href="/air-quality" style="color:#2563eb;font-weight:600;text-decoration:none;">Xem biểu đồ AQI →</a>
            </div>`,
          );
        });

        const utilityLayers: Array<{ sourceId: string; color: string; route: string; label: string; defaultOn: boolean }> = [
          { sourceId: 'gm-tourism', color: '#8b5cf6', route: '/tourism', label: 'Du lịch & Di tích', defaultOn: false },
          { sourceId: 'gm-parking', color: '#0891b2', route: '/parking', label: 'Điểm đỗ xe', defaultOn: false },
          { sourceId: 'gm-healthcare', color: '#e11d48', route: '/healthcare', label: 'Cơ sở Y tế', defaultOn: false },
          { sourceId: 'gm-education', color: '#2563eb', route: '/education', label: 'Cơ sở Giáo dục', defaultOn: false },
        ];

        utilityLayers.forEach((cfg) => {
          const vis = cfg.defaultOn ? 'visible' : 'none';
          const clusterLayerId = `${cfg.sourceId}-clusters`;
          const clusterCountId = `${cfg.sourceId}-cluster-count`;
          const pointLayerId = `${cfg.sourceId}-unclustered`;

          if (!map.getSource(cfg.sourceId)) {
            map.addSource(cfg.sourceId, {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
              cluster: true,
              clusterMaxZoom: 13,
              clusterRadius: 48,
            });
          }

          if (!map.getLayer(clusterLayerId)) {
            map.addLayer({
              id: clusterLayerId,
              type: 'circle',
              source: cfg.sourceId,
              filter: ['has', 'point_count'],
              layout: { visibility: vis },
              paint: {
                'circle-color': cfg.color,
                'circle-radius': ['step', ['get', 'point_count'], 14, 15, 18, 50, 22],
                'circle-stroke-width': 2.5,
                'circle-stroke-color': '#ffffff',
                'circle-opacity': 0.92,
              },
            });
          }

          if (!map.getLayer(clusterCountId)) {
            map.addLayer({
              id: clusterCountId,
              type: 'symbol',
              source: cfg.sourceId,
              filter: ['has', 'point_count'],
              layout: {
                visibility: vis,
                'text-field': ['get', 'point_count_abbreviated'],
                'text-size': 11,
                'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
              },
              paint: {
                'text-color': '#ffffff',
              },
            });
          }

          if (!map.getLayer(pointLayerId)) {
            map.addLayer({
              id: pointLayerId,
              type: 'circle',
              source: cfg.sourceId,
              filter: ['!', ['has', 'point_count']],
              layout: { visibility: vis },
              paint: {
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 4.5, 15, 7.5],
                'circle-color': cfg.color,
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 1.5,
                'circle-opacity': 0.92,
              },
            });
          }

          [clusterLayerId, pointLayerId].forEach((lid) => {
            map.on('mouseenter', lid, () => {
              map.getCanvas().style.cursor = 'pointer';
            });
            map.on('mouseleave', lid, () => {
              map.getCanvas().style.cursor = '';
              hideHover();
            });
          });

          map.on('mousemove', clusterLayerId, (e) => {
            const count = e.features?.[0]?.properties?.point_count;
            if (!count) return;
            showHover(
              e.lngLat,
              `<div style="font-family:inherit;font-size:12px;line-height:1.35;">
                <strong style="color:${cfg.color};">${escapeHtml(cfg.label)}</strong>: ${count} điểm (bấm để phóng to)
              </div>`,
            );
          });

          map.on('mousemove', pointLayerId, (e) => {
            const p = e.features?.[0]?.properties;
            if (!p) return;
            showHover(
              e.lngLat,
              `<div style="font-family:inherit;font-size:12px;line-height:1.35;">
                <div style="font-size:11px;font-weight:700;color:${cfg.color};">${escapeHtml(cfg.label)}</div>
                <div style="font-weight:700;color:#0f172a;">${escapeHtml(String(p.name || 'Địa điểm'))}</div>
              </div>`,
            );
          });

          map.on('click', clusterLayerId, (e) => {
            const feat = e.features?.[0];
            const clusterId = feat?.properties?.cluster_id;
            const src = map.getSource(cfg.sourceId) as maplibregl.GeoJSONSource | undefined;
            if (!src || clusterId === undefined || feat?.geometry.type !== 'Point') return;
            src.getClusterExpansionZoom(clusterId).then((zoom) => {
              map.easeTo({
                center: feat.geometry.type === 'Point' ? (feat.geometry.coordinates as [number, number]) : e.lngLat,
                zoom: Math.min(zoom + 0.5, 16),
                duration: 600,
              });
            }).catch(() => {});
          });

          map.on('click', pointLayerId, (e) => {
            const feat = e.features?.[0];
            if (!feat) return;
            const props = feat.properties || {};
            const coords =
              feat.geometry.type === 'Point'
                ? (feat.geometry.coordinates as [number, number])
                : ([e.lngLat.lng, e.lngLat.lat] as [number, number]);
            openPopup(
              coords,
              `<div style="font-family:inherit;font-size:12.5px;line-height:1.45;">
                <div style="font-size:11px;font-weight:700;color:${cfg.color};margin-bottom:2px;">${escapeHtml(cfg.label)}</div>
                <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">${escapeHtml(String(props.name || 'Địa điểm'))}</div>
                ${props.address ? `<div style="color:#475569;margin-bottom:6px;">${escapeHtml(String(props.address))}</div>` : ''}
                <a href="${cfg.route}" style="color:#2563eb;font-weight:600;text-decoration:none;">Xem chi tiết →</a>
              </div>`,
            );
          });
        });

        map.on('mouseenter', 'gm-ward-fill', () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mousemove', 'gm-ward-fill', (e) => {
          const upperLayers = [
            'gm-aqi-zones-fill',
            'gm-tourism-clusters',
            'gm-tourism-unclustered',
            'gm-parking-clusters',
            'gm-parking-unclustered',
            'gm-healthcare-clusters',
            'gm-healthcare-unclustered',
            'gm-education-clusters',
            'gm-education-unclustered',
          ].filter((id) => Boolean(map.getLayer(id)));
          const topHits = map.queryRenderedFeatures(e.point, { layers: upperLayers });
          if (topHits.length > 0) return;

          const p = e.features?.[0]?.properties;
          if (!p) return;
          const title = [p.type, p.name].filter(Boolean).join(' ') || 'Đơn vị hành chính';
          const meta = [
            p.area_km2 ? `${Number(p.area_km2).toFixed(1)} km²` : '',
            p.population ? `${Number(p.population).toLocaleString('vi-VN')} dân` : '',
          ]
            .filter(Boolean)
            .join(' • ');
          showHover(
            e.lngLat,
            `<div style="font-family:inherit;font-size:12px;line-height:1.35;">
              <div style="font-weight:700;color:#1e40af;">${escapeHtml(String(title))}</div>
              ${meta ? `<div style="color:#475569;">${escapeHtml(meta)}</div>` : ''}
            </div>`,
          );
        });
        map.on('mouseleave', 'gm-ward-fill', () => {
          map.getCanvas().style.cursor = '';
          hideHover();
        });
        map.on('click', 'gm-ward-fill', (e) => {
          const interactiveLayers = [
            'gm-aqi-zones-fill',
            'gm-tourism-clusters',
            'gm-tourism-unclustered',
            'gm-parking-clusters',
            'gm-parking-unclustered',
            'gm-healthcare-clusters',
            'gm-healthcare-unclustered',
            'gm-education-clusters',
            'gm-education-unclustered',
          ].filter((id) => Boolean(map.getLayer(id)));
          const topHits = map.queryRenderedFeatures(e.point, { layers: interactiveLayers });
          if (topHits.length > 0) return;

          const feat = e.features?.[0];
          if (!feat) return;
          const p = feat.properties || {};
          const title = [p.type, p.name].filter(Boolean).join(' ') || 'Đơn vị hành chính';
          const meta = [
            p.code ? `Mã: ${p.code}` : '',
            p.area_km2 ? `Diện tích: ${Number(p.area_km2).toFixed(2)} km²` : '',
            p.population ? `Dân số: ${Number(p.population).toLocaleString('vi-VN')}` : '',
          ]
            .filter(Boolean)
            .join(' • ');
          openPopup(
            [e.lngLat.lng, e.lngLat.lat],
            `<div style="font-family:inherit;font-size:12.5px;line-height:1.45;">
              <div style="font-size:11px;font-weight:700;color:#2563eb;margin-bottom:2px;">Ranh giới Hành chính</div>
              <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">${escapeHtml(String(title))}</div>
              ${meta ? `<div style="color:#475569;margin-bottom:6px;">${escapeHtml(meta)}</div>` : ''}
              <a href="/ward-map" style="color:#2563eb;font-weight:600;text-decoration:none;">Mở bản đồ 126 Xã/Phường →</a>
            </div>`,
          );
        });
      });
      map.on('styledata', () => {
        setup3DBuildings(map);
        setupWardBoundaries(map, false);
      });
      mapInstanceRef.current = map;
      return () => {
        popupRef.current?.remove();
        markersRef.current.forEach((m) => m.remove());
        markersRef.current = [];
        map.remove();
        mapInstanceRef.current = null;
      };
    } catch {
      /* gracefully ignore WebGL unavailability in headless tests */
    }
  }, []);

  // Sync GeoJSON utility points into MapLibre sources
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const updateSource = (
      sourceId: string,
      items: Array<{ id: string; name: string; address?: string; district?: string; latitude: number; longitude: number }>,
    ) => {
      const src = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
      if (!src) return;
      src.setData({
        type: 'FeatureCollection',
        features: items
          .filter((it) => typeof it.latitude === 'number' && typeof it.longitude === 'number')
          .map((it) => ({
            type: 'Feature' as const,
            geometry: { type: 'Point' as const, coordinates: [it.longitude, it.latitude] },
            properties: {
              id: it.id,
              name: it.name,
              address: [it.address, it.district].filter(Boolean).join(', '),
            },
          })),
      });
    };

    const syncAll = () => {
      updateSource('gm-tourism', tourismItems);
      updateSource('gm-parking', parkingItems);
      updateSource('gm-healthcare', healthcareItems);
      updateSource('gm-education', educationItems);
    };

    if (map.getSource('gm-tourism')) {
      syncAll();
    } else {
      map.once('load', syncAll);
    }
  }, [tourismItems, parkingItems, healthcareItems, educationItems]);

  // Sync AQI zones GeoJSON
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const syncZones = () => {
      const src = map.getSource('gm-aqi-zones') as maplibregl.GeoJSONSource | undefined;
      if (!src) return;
      src.setData({
        type: 'FeatureCollection',
        features: effectiveStations
          .filter((st) => typeof st.latitude === 'number' && typeof st.longitude === 'number')
          .map((st) => {
            const tone = getAqiTone(st.aqi);
            return {
              type: 'Feature' as const,
              geometry: {
                type: 'Polygon' as const,
                coordinates: [createCirclePolygon(st.longitude, st.latitude, 2.6)],
              },
              properties: {
                code: st.station_code,
                name: st.station_name,
                aqi: st.aqi !== null ? Math.round(st.aqi) : '',
                level: tone.level,
                color: tone.color,
                textColor: tone.text,
                isSelected: selectedStationCode === st.station_code,
              },
            };
          }),
      });
    };

    if (map.getSource('gm-aqi-zones')) {
      syncZones();
    } else {
      map.once('load', syncZones);
    }
  }, [effectiveStations, selectedStationCode]);

  // Toggle 126 ward boundaries, AQI zones, and clustered utility layers visibility
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const setVis = (layerId: string, on: boolean) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', on ? 'visible' : 'none');
      }
    };
    setVis('gm-aqi-zones-fill', showAqiLayer);
    setVis('gm-aqi-zones-line', showAqiLayer);
    setVis('gm-ward-fill', showWardsLayer);
    setVis('gm-ward-line', showWardsLayer);
    [
      { prefix: 'gm-tourism', on: showTourismLayer },
      { prefix: 'gm-parking', on: showParkingLayer },
      { prefix: 'gm-healthcare', on: showHealthcareLayer },
      { prefix: 'gm-education', on: showEducationLayer },
    ].forEach(({ prefix, on }) => {
      setVis(`${prefix}-clusters`, on);
      setVis(`${prefix}-cluster-count`, on);
      setVis(`${prefix}-unclustered`, on);
    });
  }, [showAqiLayer, showWardsLayer, showTourismLayer, showParkingLayer, showHealthcareLayer, showEducationLayer]);

  // Sync AQI & Hotspot markers on the Dashboard map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (showAqiLayer) {
      effectiveStations.forEach((st) => {
        if (typeof st.latitude !== 'number' || typeof st.longitude !== 'number') return;
        const tone = getAqiTone(st.aqi);
        const el = document.createElement('button');
        el.type = 'button';
        el.className = `gm-map-marker ${selectedStationCode === st.station_code ? 'is-selected' : ''}`;
        el.style.backgroundColor = tone.color;
        el.textContent = st.aqi !== null ? String(Math.round(st.aqi)) : '•';
        el.title = `${st.station_name}${st.aqi !== null ? ` — VN-AQI ${Math.round(st.aqi)}` : ''}`;
        el.onclick = (ev) => {
          ev.stopPropagation();
          setSelectedStationCode(st.station_code);
          map.flyTo({ center: [st.longitude, st.latitude], zoom: 13.8, pitch: 56, duration: 900 });
          popupRef.current?.remove();
          popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: '280px', offset: 14 })
            .setLngLat([st.longitude, st.latitude])
            .setHTML(
              `<div style="font-family:inherit;font-size:12.5px;line-height:1.45;">
                <div style="font-size:11px;font-weight:700;color:${tone.text};margin-bottom:2px;">Trạm quan trắc AQI • ${escapeHtml(tone.level)}</div>
                <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">${escapeHtml(st.station_name)}</div>
                <div style="color:#475569;margin-bottom:6px;">
                  VN-AQI: <strong>${st.aqi !== null ? Math.round(st.aqi) : 'Chưa có'}</strong>
                  ${st.pm25 !== null ? ` • PM2.5: <strong>${st.pm25}</strong>` : ''}
                </div>
                <a href="/air-quality" style="color:#2563eb;font-weight:600;text-decoration:none;">Xem biểu đồ AQI →</a>
              </div>`,
            )
            .addTo(map);
        };
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([st.longitude, st.latitude])
          .addTo(map);
        markersRef.current.push(marker);
      });
    }

    if (showHotspotsLayer) {
      reports.forEach((rep) => {
        if (typeof rep.latitude !== 'number' || typeof rep.longitude !== 'number') return;
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'gm-map-hotspot';
        el.textContent = '!';
        el.title = `Phản ánh: ${rep.title}`;
        el.onclick = (ev) => {
          ev.stopPropagation();
          map.flyTo({ center: [rep.longitude!, rep.latitude!], zoom: 14.2, pitch: 56, duration: 850 });
          popupRef.current?.remove();
          popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: '280px', offset: 14 })
            .setLngLat([rep.longitude!, rep.latitude!])
            .setHTML(
              `<div style="font-family:inherit;font-size:12.5px;line-height:1.45;">
                <div style="font-size:11px;font-weight:700;color:#ea580c;margin-bottom:2px;">Điểm nóng phản ánh</div>
                <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">${escapeHtml(rep.title)}</div>
                ${rep.address ? `<div style="color:#475569;margin-bottom:6px;">${escapeHtml(rep.address)}</div>` : ''}
                <a href="/reports/map" style="color:#2563eb;font-weight:600;text-decoration:none;">Mở bản đồ phản ánh →</a>
              </div>`,
            )
            .addTo(map);
        };
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([rep.longitude, rep.latitude])
          .addTo(map);
        markersRef.current.push(marker);
      });
    }
  }, [effectiveStations, reports, selectedStationCode, showAqiLayer, showHotspotsLayer]);

  const toggle3D = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const next = !is3D;
    setIs3D(next);
    if (next) {
      setup3DBuildings(map);
      map.easeTo({
        pitch: 58,
        bearing: -18,
        zoom: Math.max(map.getZoom(), 14.2),
        duration: 850,
      });
    } else {
      map.easeTo({ pitch: 0, bearing: 0, zoom: 11.8, duration: 750 });
    }
  };

  const selectDomainFocus = (
    focus: 'all' | 'aqi' | 'tourism' | 'parking' | 'healthcare' | 'education' | 'hotspots',
  ) => {
    setActiveFocus(focus);
    if (focus === 'all') {
      setShowAqiLayer(true);
      setShowWardsLayer(false);
      setShowTourismLayer(false);
      setShowParkingLayer(false);
      setShowHealthcareLayer(false);
      setShowEducationLayer(false);
      setShowHotspotsLayer(false);
      setRightTab('overview');
      return;
    }
    setShowAqiLayer(focus === 'aqi');
    setShowTourismLayer(focus === 'tourism');
    setShowParkingLayer(focus === 'parking');
    setShowHealthcareLayer(focus === 'healthcare');
    setShowEducationLayer(focus === 'education');
    setShowHotspotsLayer(focus === 'hotspots');
    setRightTab('items');
  };

  useEffect(() => {
    localStorage.setItem(favoriteKey, JSON.stringify(favorites));
  }, [favorites]);

  const toggleFavorite = (id: string) =>
    setFavorites((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );

  const normalizedQuery = fold(query.trim());

  const visible = useMemo(() => {
    return services.filter((service) => {
      if (selectedCategory === 'favorites' && !favorites.includes(service.id)) return false;
      if (selectedCategory !== 'all' && selectedCategory !== 'favorites' && service.category !== selectedCategory) {
        return false;
      }
      if (statusFilter !== 'all' && service.status !== statusFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      const catName = categories.find((c) => c.id === service.category)?.name || '';
      return fold(`${service.name} ${service.description} ${catName}`).includes(normalizedQuery);
    });
  }, [selectedCategory, statusFilter, normalizedQuery, favorites]);

  const groups = useMemo(() => {
    return categories
      .map((category) => ({
        category,
        items: visible.filter((service) => service.category === category.id),
      }))
      .filter((group) => group.items.length > 0);
  }, [visible]);

  const totalAvailable = useMemo(
    () => services.filter((s) => s.status === 'available').length,
    [],
  );

  const showCatalogList = directoryExpanded || normalizedQuery.length > 0 || selectedCategory !== 'all';

  return (
    <div className="catalog-page gm-dashboard">
      <div className="page-width">
        {/* Dashboard Header (GreenMap Style) */}
        <section className="gm-header-row">
          <div>
            <h2 className="gm-title">Dashboard Tổng quan</h2>
            <p className="gm-subtitle">
              Theo dõi môi trường, giao thông &amp; phản ánh đô thị
            </p>
          </div>

          <div className="gm-header-actions">
            <button
              type="button"
              onClick={toggle3D}
              className={`gm-filter-btn ${is3D ? 'active' : ''}`}
              title="Bật/tắt góc nhìn 3D tòa nhà"
            >
              <Building2 size={15} />
              <span>{is3D ? '3D Công trình: Bật' : 'Bản đồ 2D'}</span>
            </button>

            {inactiveCount > 0 && (
              <button
                type="button"
                onClick={() => setShowInactiveStations((prev) => !prev)}
                className={`gm-filter-btn ${showInactiveStations ? 'active' : ''}`}
                title="Hiển thị các trạm quan trắc chưa có dữ liệu AQI"
              >
                {showInactiveStations ? <EyeOff size={15} /> : <Eye size={15} />}
                <span>
                  {showInactiveStations
                    ? `Ẩn trạm tắt (${inactiveCount})`
                    : `Hiện trạm tắt (${inactiveCount})`}
                </span>
              </button>
            )}

            <div className="gm-clock">
              <strong>{currentTime.toLocaleTimeString('vi-VN')}</strong>
              <span>
                {currentTime.toLocaleDateString('vi-VN', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </span>
            </div>
          </div>
        </section>

        {/* 4 Balanced Multi-Domain KPI Cards (Click to filter right on Dashboard) */}
        <section className="gm-kpi-grid" aria-label="Chỉ số hệ thống">
          <button
            type="button"
            onClick={() => selectDomainFocus(activeFocus === 'aqi' ? 'all' : 'aqi')}
            className={`gm-kpi-card gm-stagger-1 ${activeFocus === 'aqi' ? 'is-active' : ''}`}
            style={{ textAlign: 'left', cursor: 'pointer', outline: activeFocus === 'aqi' ? '2px solid #10b981' : undefined }}
          >
            <div className="gm-kpi-watermark"><Activity size={62} /></div>
            <div className="gm-kpi-top">
              <div className="gm-kpi-icon tone-emerald"><Activity size={22} /></div>
              <span
                className="gm-kpi-status-pill"
                style={{ backgroundColor: aqiTone.bg, color: aqiTone.text }}
              >
                {aqiTone.level}
              </span>
            </div>
            <div className="gm-kpi-value">
              {avgAqi !== null ? avgAqi : '—'} <small>AQI</small>
            </div>
            <div className="gm-kpi-label">
              Không khí Hà Nội ({effectiveStations.length} trạm đo)
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectDomainFocus(activeFocus === 'parking' ? 'all' : 'parking')}
            className={`gm-kpi-card gm-stagger-2 ${activeFocus === 'parking' ? 'is-active' : ''}`}
            style={{ textAlign: 'left', cursor: 'pointer', outline: activeFocus === 'parking' ? '2px solid #0891b2' : undefined }}
          >
            <div className="gm-kpi-watermark"><BusFront size={62} /></div>
            <div className="gm-kpi-top">
              <div className="gm-kpi-icon tone-cyan"><BusFront size={22} /></div>
              <span className="gm-kpi-tag">5.052 trạm &amp; {parkingItems.length || 'Đỗ xe'}</span>
            </div>
            <div className="gm-kpi-value">184</div>
            <div className="gm-kpi-label">Tuyến xe buýt &amp; Đỗ xe</div>
          </button>

          <button
            type="button"
            onClick={() => selectDomainFocus(activeFocus === 'hotspots' ? 'all' : 'hotspots')}
            className={`gm-kpi-card gm-stagger-3 ${activeFocus === 'hotspots' ? 'is-active' : ''}`}
            style={{ textAlign: 'left', cursor: 'pointer', outline: activeFocus === 'hotspots' ? '2px solid #d97706' : undefined }}
          >
            <div className="gm-kpi-watermark"><MapPin size={62} /></div>
            <div className="gm-kpi-top">
              <div className="gm-kpi-icon tone-amber"><MapPin size={22} /></div>
              <span className="gm-kpi-tag">
                {reportsSummary
                  ? `${reportsSummary.counts.new + reportsSummary.counts.in_progress} đang xử lý`
                  : 'PhoBERT AI'}
              </span>
            </div>
            <div className="gm-kpi-value">
              {reportsSummary?.counts?.total ?? 126}
            </div>
            <div className="gm-kpi-label">
              {reportsSummary ? 'Phản ánh hiện trường' : 'Xã/Phường số hóa'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectDomainFocus(activeFocus === 'tourism' ? 'all' : 'tourism')}
            className={`gm-kpi-card gm-stagger-4 ${activeFocus === 'tourism' ? 'is-active' : ''}`}
            style={{ textAlign: 'left', cursor: 'pointer', outline: activeFocus === 'tourism' ? '2px solid #2563eb' : undefined }}
          >
            <div className="gm-kpi-watermark"><Landmark size={62} /></div>
            <div className="gm-kpi-top">
              <div className="gm-kpi-icon tone-blue"><Landmark size={22} /></div>
              <span className="gm-kpi-tag">126 Xã/Phường</span>
            </div>
            <div className="gm-kpi-value">{tourismItems.length || 387}</div>
            <div className="gm-kpi-label">Điểm Du lịch &amp; Di tích</div>
          </button>
        </section>

        {/* Main 2/3 Map + 1/3 Station List */}
        <section className="gm-main-split">
          <div className="gm-map-card">
            <div className="gm-map-overlay-top">
              <div className="gm-map-badge">
                <span className="live-dot" aria-hidden="true" />
                <span>Bản đồ Trực tuyến Hà Nội 3D</span>
              </div>
              <div className="gm-map-quick-tabs">
                <button
                  type="button"
                  onClick={() => setShowAqiLayer((v) => !v)}
                  className={`gm-map-tab ${showAqiLayer ? 'active' : ''}`}
                >
                  Không khí ({effectiveStations.length})
                </button>
                <button
                  type="button"
                  onClick={() => setShowWardsLayer((v) => !v)}
                  className={`gm-map-tab ${showWardsLayer ? 'active' : ''}`}
                >
                  126 Xã/Phường
                </button>
                <button
                  type="button"
                  onClick={() => setShowTourismLayer((v) => !v)}
                  className={`gm-map-tab ${showTourismLayer ? 'active' : ''}`}
                >
                  Du lịch ({tourismItems.length || 387})
                </button>
                <button
                  type="button"
                  onClick={() => setShowParkingLayer((v) => !v)}
                  className={`gm-map-tab ${showParkingLayer ? 'active' : ''}`}
                >
                  Đỗ xe{parkingItems.length > 0 ? ` (${parkingItems.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setShowHealthcareLayer((v) => !v)}
                  className={`gm-map-tab ${showHealthcareLayer ? 'active' : ''}`}
                >
                  Y tế{healthcareItems.length > 0 ? ` (${healthcareItems.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setShowEducationLayer((v) => !v)}
                  className={`gm-map-tab ${showEducationLayer ? 'active' : ''}`}
                >
                  Giáo dục{educationItems.length > 0 ? ` (${educationItems.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setShowHotspotsLayer((v) => !v)}
                  className={`gm-map-tab ${showHotspotsLayer ? 'active' : ''}`}
                >
                  Phản ánh{reports.length > 0 ? ` (${reports.length})` : ''}
                </button>
              </div>
            </div>
            <div ref={mapContainerRef} className="gm-map-canvas" />
          </div>

          <div className="gm-list-card">
            <div className="gm-list-head">
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => selectDomainFocus('all')}
                  className={`gm-map-tab ${rightTab === 'overview' ? 'active' : ''}`}
                >
                  Tổng hợp Đô thị
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeFocus === 'all') setActiveFocus('aqi');
                    setRightTab('items');
                  }}
                  className={`gm-map-tab ${rightTab === 'items' ? 'active' : ''}`}
                >
                  {activeFocus === 'tourism'
                    ? `Du lịch (${tourismItems.length})`
                    : activeFocus === 'parking'
                      ? `Đỗ xe (${parkingItems.length})`
                      : activeFocus === 'healthcare'
                        ? `Y tế (${healthcareItems.length})`
                        : activeFocus === 'education'
                          ? `Giáo dục (${educationItems.length})`
                          : activeFocus === 'hotspots'
                            ? `Điểm nóng (${reports.length})`
                            : `Trạm AQI (${effectiveStations.length})`}
                </button>
              </div>
              <Link
                to={
                  activeFocus === 'tourism'
                    ? '/tourism'
                    : activeFocus === 'parking'
                      ? '/parking'
                      : activeFocus === 'healthcare'
                        ? '/healthcare'
                        : activeFocus === 'education'
                          ? '/education'
                          : activeFocus === 'hotspots'
                            ? '/reports/map'
                            : rightTab === 'overview'
                              ? '/ward-map'
                              : '/air-quality'
                }
                className="gm-head-link"
              >
                Mở trang <ArrowRight size={13} />
              </Link>
            </div>
            <div className="gm-station-list">
              {rightTab === 'overview' ? (
                <>
                  <button
                    type="button"
                    onClick={() => selectDomainFocus('aqi')}
                    className="gm-station-item"
                    style={{ width: '100%', textAlign: 'left' }}
                  >
                    <div className="gm-station-info">
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Radio size={14} className="gm-icon-blue" /> Môi trường &amp; Không khí
                      </strong>
                      <span>{effectiveStations.length} trạm &amp; vùng AQI • Bấm xem trên bản đồ</span>
                    </div>
                    <div
                      className="gm-station-score"
                      style={{ backgroundColor: aqiTone.bg, color: aqiTone.text }}
                    >
                      {avgAqi !== null ? `${avgAqi}` : '—'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectDomainFocus('parking')}
                    className="gm-station-item"
                    style={{ width: '100%', textAlign: 'left' }}
                  >
                    <div className="gm-station-info">
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <BusFront size={14} className="gm-icon-cyan" /> Điểm đỗ xe &amp; Giao thông
                      </strong>
                      <span>{parkingItems.length} bãi đỗ • 184 tuyến buýt OSM</span>
                    </div>
                    <div
                      className="gm-station-score"
                      style={{ backgroundColor: 'rgba(6,182,212,0.14)', color: '#0891b2' }}
                    >
                      {parkingItems.length || 184}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectDomainFocus('tourism')}
                    className="gm-station-item"
                    style={{ width: '100%', textAlign: 'left' }}
                  >
                    <div className="gm-station-info">
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Compass size={14} className="gm-icon-indigo" /> Du lịch &amp; Di tích
                      </strong>
                      <span>{tourismItems.length || 387} điểm văn hóa, di tích trên bản đồ</span>
                    </div>
                    <div
                      className="gm-station-score"
                      style={{ backgroundColor: 'rgba(139,92,246,0.14)', color: '#7c3aed' }}
                    >
                      {tourismItems.length || 387}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectDomainFocus('healthcare')}
                    className="gm-station-item"
                    style={{ width: '100%', textAlign: 'left' }}
                  >
                    <div className="gm-station-info">
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Stethoscope size={14} className="gm-icon-blue" /> Y tế &amp; Bệnh viện
                      </strong>
                      <span>{healthcareItems.length} cơ sở y tế, phòng khám trực thuộc</span>
                    </div>
                    <div
                      className="gm-station-score"
                      style={{ backgroundColor: 'rgba(225,29,72,0.12)', color: '#e11d48' }}
                    >
                      {healthcareItems.length || '—'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectDomainFocus('education')}
                    className="gm-station-item"
                    style={{ width: '100%', textAlign: 'left' }}
                  >
                    <div className="gm-station-info">
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <GraduationCap size={14} className="gm-icon-blue" /> Giáo dục &amp; Trường học
                      </strong>
                      <span>{educationItems.length} trường học &amp; cơ sở đào tạo</span>
                    </div>
                    <div
                      className="gm-station-score"
                      style={{ backgroundColor: 'rgba(37,99,235,0.12)', color: '#2563eb' }}
                    >
                      {educationItems.length || '—'}
                    </div>
                  </button>
                </>
              ) : activeFocus === 'tourism' ? (
                tourismItems.slice(0, 30).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="gm-station-item"
                    onClick={() => {
                      mapInstanceRef.current?.flyTo({
                        center: [item.longitude, item.latitude],
                        zoom: 15,
                        pitch: 58,
                        duration: 850,
                      });
                    }}
                  >
                    <div className="gm-station-info">
                      <strong title={item.name}>{item.name}</strong>
                      <span>{item.district || item.address || item.category}</span>
                    </div>
                    <div className="gm-station-score" style={{ backgroundColor: 'rgba(139,92,246,0.14)', color: '#7c3aed' }}>
                      <Landmark size={14} />
                    </div>
                  </button>
                ))
              ) : activeFocus === 'parking' ? (
                parkingItems.slice(0, 30).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="gm-station-item"
                    onClick={() => {
                      mapInstanceRef.current?.flyTo({
                        center: [item.longitude, item.latitude],
                        zoom: 15,
                        pitch: 58,
                        duration: 850,
                      });
                    }}
                  >
                    <div className="gm-station-info">
                      <strong title={item.name}>{item.name}</strong>
                      <span>{item.address || item.district}</span>
                    </div>
                    <div className="gm-station-score" style={{ backgroundColor: 'rgba(6,182,212,0.14)', color: '#0891b2' }}>
                      P
                    </div>
                  </button>
                ))
              ) : activeFocus === 'healthcare' || activeFocus === 'education' ? (
                (activeFocus === 'healthcare' ? healthcareItems : educationItems).slice(0, 30).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="gm-station-item"
                    onClick={() => {
                      mapInstanceRef.current?.flyTo({
                        center: [item.longitude, item.latitude],
                        zoom: 15,
                        pitch: 58,
                        duration: 850,
                      });
                    }}
                  >
                    <div className="gm-station-info">
                      <strong title={item.name}>{item.name}</strong>
                      <span>{item.address || item.district}</span>
                    </div>
                    <div
                      className="gm-station-score"
                      style={{
                        backgroundColor: activeFocus === 'healthcare' ? 'rgba(225,29,72,0.12)' : 'rgba(37,99,235,0.12)',
                        color: activeFocus === 'healthcare' ? '#e11d48' : '#2563eb',
                      }}
                    >
                      {activeFocus === 'healthcare' ? '+' : '🎓'}
                    </div>
                  </button>
                ))
              ) : activeFocus === 'hotspots' ? (
                reports.length > 0 ? (
                  reports.slice(0, 30).map((rep) => (
                    <button
                      key={rep.id}
                      type="button"
                      className="gm-station-item"
                      onClick={() => {
                        if (typeof rep.longitude === 'number' && typeof rep.latitude === 'number') {
                          mapInstanceRef.current?.flyTo({
                            center: [rep.longitude, rep.latitude],
                            zoom: 15,
                            pitch: 58,
                            duration: 850,
                          });
                        }
                      }}
                    >
                      <div className="gm-station-info">
                        <strong title={rep.title}>{rep.title}</strong>
                        <span>{rep.address || rep.category || 'Phản ánh hiện trường'}</span>
                      </div>
                      <div className="gm-station-score" style={{ backgroundColor: 'rgba(234,88,12,0.14)', color: '#ea580c' }}>
                        !
                      </div>
                    </button>
                  ))
                ) : (
                  <div style={{ padding: '18px', fontSize: '13px', color: '#64748b', textAlign: 'center' }}>
                    Chưa có điểm nóng công khai hoặc cần đăng nhập để xem chi tiết.
                  </div>
                )
              ) : (
                effectiveStations.map((st) => {
                  const tone = getAqiTone(st.aqi);
                  const selected = selectedStationCode === st.station_code;
                  return (
                    <button
                      key={st.station_code}
                      type="button"
                      className={`gm-station-item ${selected ? 'selected' : ''}`}
                      onClick={() => {
                        setSelectedStationCode(st.station_code);
                        mapInstanceRef.current?.flyTo({
                          center: [st.longitude, st.latitude],
                          zoom: 14.2,
                          pitch: 56,
                          duration: 900,
                        });
                      }}
                    >
                      <div className="gm-station-info">
                        <strong title={st.station_name}>{st.short_name}</strong>
                        <span>{st.provider}</span>
                      </div>
                      <div
                        className="gm-station-score"
                        style={{ backgroundColor: tone.bg, color: tone.text }}
                      >
                        {st.aqi !== null ? Math.round(st.aqi) : '—'}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Bottom 2-Column Insights & Quick Operations */}
        <section className="gm-bottom-grid">
          <div className="gm-panel-card">
            <div className="gm-panel-head">
              <h3>
                <BarChart3 size={18} className="gm-icon-blue" />
                <span>Chỉ số AQI theo Trạm quan trắc</span>
              </h3>
              <Link to="/air-quality" className="gm-head-link">Phân tích sâu</Link>
            </div>
            <div className="gm-bars-list">
              {effectiveStations.slice(0, 6).map((st) => {
                const val = st.aqi ?? 0;
                const pct = st.aqi !== null ? Math.min(100, Math.max(10, Math.round((val / 200) * 100))) : 18;
                const tone = getAqiTone(st.aqi);
                return (
                  <div key={st.station_code} className="gm-bar-row">
                    <div className="gm-bar-meta">
                      <span title={st.station_name}>{st.short_name}</span>
                      <strong style={{ color: tone.text }}>
                        {st.aqi !== null ? `${Math.round(st.aqi)} AQI` : 'Chưa có'}
                      </strong>
                    </div>
                    <div className="gm-bar-track">
                      <div
                        className="gm-bar-fill"
                        style={{ width: `${pct}%`, backgroundColor: tone.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="gm-panel-card">
            <div className="gm-panel-head">
              <h3>
                <Megaphone size={18} className="gm-icon-amber" />
                <span>Điều hành Nhanh &amp; Bản tin Khu vực</span>
              </h3>
              <Link to="/bulletins" className="gm-head-link">Xem tất cả</Link>
            </div>

            <div className="gm-quick-links-grid">
              <Link to="/reports" className="gm-action-tile">
                <MapPin size={18} className="gm-icon-amber" />
                <div>
                  <strong>Gửi phản ánh hiện trường</strong>
                  <span>Ảnh hiện trường + GPS + Giọng nói</span>
                </div>
              </Link>
              <Link to="/bus-search" className="gm-action-tile">
                <BusFront size={18} className="gm-icon-blue" />
                <div>
                  <strong>Tìm tuyến xe buýt</strong>
                  <span>184 tuyến &amp; chỉ đường đi bộ</span>
                </div>
              </Link>
              <Link to="/parking" className="gm-action-tile">
                <SquareParking size={18} className="gm-icon-cyan" />
                <div>
                  <strong>Tra cứu điểm đỗ xe</strong>
                  <span>Bãi đỗ công cộng &amp; sức chứa</span>
                </div>
              </Link>
              <Link to="/ward-map" className="gm-action-tile">
                <MapIcon size={18} className="gm-icon-indigo" />
                <div>
                  <strong>Bản đồ 126 Xã/Phường</strong>
                  <span>Ranh giới hành chính 2D/3D</span>
                </div>
              </Link>
            </div>

            {bulletins.length > 0 && (
              <div className="gm-bulletins-mini">
                {bulletins.map((item) => (
                  <Link key={item.id} to="/bulletins" className="gm-bulletin-row">
                    <span className="gm-bulletin-dot" />
                    <span className="gm-bulletin-title">{item.title}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Collapsible Full Service Directory */}
        <section className="oc-directory-box" id="danh-muc">
          <div className="oc-directory-head">
            <div>
              <div className="section-eyebrow">
                <Layers size={14} />
                <span>DANH MỤC DỊCH VỤ ({totalAvailable}/{services.length} SẴN SÀNG)</span>
              </div>
              <h3 className="oc-directory-title">Tra cứu toàn bộ tiện ích đô thị</h3>
            </div>

            <div className="oc-directory-controls">
              <div className="oc-directory-search">
                <Search size={16} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm dịch vụ (ví dụ: xe buýt, bãi đỗ, aqi...)"
                  aria-label="Tìm kiếm dịch vụ đô thị"
                />
                {query && (
                  <button
                    type="button"
                    className="oc-search-clear"
                    onClick={() => setQuery('')}
                    aria-label="Xóa từ khóa"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <button
                type="button"
                className="oc-toggle-dir-btn"
                onClick={() => setDirectoryExpanded((prev) => !prev)}
                aria-expanded={showCatalogList}
              >
                <span>{showCatalogList ? 'Thu gọn danh mục' : `Mở rộng (${visible.length})`}</span>
                <ChevronDown
                  size={15}
                  style={{
                    transform: showCatalogList ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.16s ease',
                  }}
                />
              </button>
            </div>
          </div>

          {showCatalogList && (
            <div className="oc-directory-body">
              <div className="oc-filter-row">
                <div className="oc-filter-pills">
                  <button
                    type="button"
                    className={`oc-filter-pill ${statusFilter === 'available' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('available')}
                  >
                    Đang hoạt động ({totalAvailable})
                  </button>
                  <button
                    type="button"
                    className={`oc-filter-pill ${statusFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('all')}
                  >
                    Tất cả ({services.length})
                  </button>
                  <button
                    type="button"
                    className={`oc-filter-pill ${selectedCategory === 'favorites' ? 'active' : ''}`}
                    onClick={() =>
                      setSelectedCategory((prev) => (prev === 'favorites' ? 'all' : 'favorites'))
                    }
                  >
                    <Heart size={13} />
                    <span>Đã lưu ({favorites.length})</span>
                  </button>
                </div>
              </div>

              {groups.length === 0 ? (
                <div className="oc-empty-state">
                  Không tìm thấy dịch vụ phù hợp với bộ lọc hiện tại.
                </div>
              ) : (
                groups.map((group) => (
                  <div key={group.category.id} className="oc-catalog-group">
                    <div className="oc-catalog-group-title">
                      <Icon name={group.category.icon} size={16} />
                      <span>{group.category.name}</span>
                      <span className="oc-group-count">{group.items.length}</span>
                    </div>
                    <div className="services-grid">
                      {group.items.map((service) => (
                        <ServiceCard
                          key={service.id}
                          service={service}
                          favorite={favorites.includes(service.id)}
                          onFavorite={toggleFavorite}
                          onDetails={setDetails}
                        />
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      </div>

      {/* Service Detail Modal */}
      {details && (
        <div className="modal-overlay" onClick={() => setDetails(null)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-service-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close-btn"
              type="button"
              aria-label="Đóng cửa sổ"
              onClick={() => setDetails(null)}
            >
              <X size={20} />
            </button>

            <div className="modal-header">
              <div className={`modal-icon-badge tone-${details.category}`}>
                <Icon name={details.icon} size={32} />
              </div>
              <div className="modal-tags">
                <span className="modal-category-name">
                  {categories.find((c) => c.id === details.category)?.name}
                </span>
                <span className={`modal-status-badge ${statusBadge(details.status).className}`}>
                  {statusBadge(details.status).label}
                </span>
              </div>
              <h2 id="modal-service-title" className="modal-title">
                {details.name}
              </h2>
            </div>

            <div className="modal-body">
              <p className="modal-description">{details.description}</p>

              <div className="modal-info-panel">
                <div className="info-panel-item">
                  <span className="info-panel-label">Phân loại kiến trúc</span>
                  <strong className="info-panel-val">{kindBadge(details.kind).label}</strong>
                </div>
                <div className="info-panel-item">
                  <span className="info-panel-label">Mã định danh tiện ích</span>
                  <code className="info-panel-code">{details.id}</code>
                </div>
              </div>

              <div className="modal-status-notice">
                <Info size={18} className="notice-icon" />
                <div className="notice-text">
                  {details.status === 'planned' ? (
                    <span>
                      Tiện ích này đang trong lộ trình phát triển của cộng đồng OpenCity.
                    </span>
                  ) : details.status === 'available' ? (
                    <span>
                      Tiện ích này đã sẵn sàng để sử dụng qua tài khoản công dân hoặc cán bộ OpenCity.
                    </span>
                  ) : (
                    <span>
                      Tiện ích này yêu cầu đầu nối (connector) từ hệ thống chuyên ngành.
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="modal-footer">
              {serviceHref(details) ? (
                details.kind === 'native' ? (
                  <Link
                    to={serviceHref(details)!}
                    className="btn-primary"
                    onClick={() => setDetails(null)}
                  >
                    <span>Mở tiện ích ngay</span>
                    <ArrowRight size={16} />
                  </Link>
                ) : (
                  <a
                    href={serviceHref(details)!}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary"
                    onClick={() => setDetails(null)}
                  >
                    <span>Đến cổng dịch vụ</span>
                    <ExternalLink size={16} />
                  </a>
                )
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setDetails(null)}
                >
                  <span>Đã hiểu</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
