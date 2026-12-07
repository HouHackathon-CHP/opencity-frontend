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

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
  BusFront,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Compass,
  ExternalLink,
  Globe,
  GraduationCap,
  Hospital,
  Landmark,
  LayoutGrid,
  LogIn,
  LogOut,
  Map,
  MapPin,
  Menu,
  Moon,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  Search,
  Shield,
  ShieldCheck,
  SquareParking,
  Sun,
  UserCheck,
  UserPlus,
  Wind,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { displayName, rolesOf } from '../lib/auth';
import { canOpenFeature, managementOf, type Feature } from '../lib/permissions';
import { Logo } from './Logo';
import { request, type Notification } from '../lib/api';

type NavEntry = {
  to: string;
  label: string;
  icon: ReactNode;
  accent?: string;
  end?: boolean;
  badge?: number;
  visible: boolean;
};

type NavGroup = {
  id: string;
  title: string;
  items: NavEntry[];
};

const PAGE_META: Array<{ match: string; title: string; subtitle: string }> = [
  { match: '/apps', title: 'Ứng dụng nghiệp vụ', subtitle: 'Hồ sơ và quy trình được cấp quyền' },
  { match: '/admin', title: 'Hệ thống Quản trị', subtitle: 'Cấu hình RBAC, tenant & giám sát DX-OS' },
  { match: '/reports/dashboard', title: 'SLA Dashboard', subtitle: 'Theo dõi tiến độ & hạn xử lý phản ánh' },
  { match: '/reports/map', title: 'Bản đồ Phản ánh', subtitle: 'Phân bố điểm nóng sự cố hiện trường' },
  { match: '/reports', title: 'Phản ánh Hiện trường', subtitle: 'Tiếp nhận, điều phối & xử lý sự cố đô thị' },
  { match: '/bulletins', title: 'Tin & Cảnh báo', subtitle: 'Thông báo khẩn & bản tin điều hành khu vực' },
  { match: '/air-quality', title: 'Không khí & VN-AQI', subtitle: 'Quan trắc chất lượng không khí thời gian thực' },
  { match: '/ward-map', title: 'Bản đồ 126 Xã/Phường', subtitle: 'Ranh giới hành chính số 2D/3D Hà Nội' },
  { match: '/bus-search', title: 'Tra cứu Xe buýt OSM', subtitle: '184 tuyến, 5.052 điểm dừng & chỉ đường' },
  { match: '/parking', title: 'Tra cứu Điểm đỗ xe', subtitle: 'Bãi đỗ xe công cộng & sức chứa' },
  { match: '/tourism', title: 'Bản đồ Du lịch', subtitle: 'Điểm đến văn hóa, công viên & trải nghiệm' },
  { match: '/heritage', title: 'Bản đồ Di tích', subtitle: 'Di sản lịch sử & kiến trúc đô thị' },
  { match: '/healthcare', title: 'Cơ sở Y tế & Nhà thuốc', subtitle: 'Bệnh viện, phòng khám & nhà thuốc gần bạn' },
  { match: '/education', title: 'Trường học & Đại học', subtitle: 'Mạng lưới cơ sở giáo dục trên địa bàn' },
  { match: '/hotlines', title: 'Đường dây nóng 24/7', subtitle: 'Danh bạ khẩn cấp & hỗ trợ công dân' },
  { match: '/surveys', title: 'Khảo sát Ý kiến', subtitle: 'Lấy ý kiến cộng đồng về dịch vụ đô thị' },
  { match: '/appointments', title: 'Đăng ký Tiếp công dân', subtitle: 'Đặt lịch hẹn làm việc trực tuyến' },
  { match: '/communications', title: 'Thông tin Truyền thông', subtitle: 'Chuyên trang thông tin chính thống' },
  { match: '/community/groups', title: 'Nhóm Cộng đồng', subtitle: 'Kết nối tổ dân phố & câu lạc bộ xanh' },
  { match: '/social-feedback', title: 'Góp ý & Phản biện', subtitle: 'Đóng góp sáng kiến xây dựng đô thị' },
  { match: '/digital-wards', title: 'Xã/Phường Số', subtitle: 'Hồ sơ đơn vị hành chính & đầu mối số' },
  { match: '/administrative-feedback', title: 'Phản ánh TTHC', subtitle: 'Góp ý thủ tục hành chính công' },
  { match: '/business-feedback', title: 'Kiến nghị Doanh nghiệp', subtitle: 'Kênh tiếp nhận vướng mắc doanh nghiệp' },
  { match: '/notifications', title: 'Hộp thư Thông báo', subtitle: 'Cập nhật trạng thái hồ sơ & cảnh báo' },
];

function stripVietnameseTones(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function Shell() {
  const { user, loading, authError, clearAuthError, login, register, logout } = useAuth();
  const operator = managementOf(user).length > 0;
  const admin = rolesOf(user).includes('admin');
  const canSee = (feature: Feature) => !loading && canOpenFeature(user, feature);
  const location = useLocation();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('oc_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('oc_theme_v2') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [navSearch, setNavSearch] = useState('');
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const workspaceMainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('oc_theme_v2', theme);
    } catch {
      /* ignore storage errors */
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('oc_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
    } catch {
      /* ignore storage errors */
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    setMobileDrawerOpen(false);
    setNotifOpen(false);
    workspaceMainRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (mobileDrawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileDrawerOpen]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!user?.access_token) {
      setUnread(0);
      setNotifications([]);
      return;
    }
    let active = true;
    const poll = () => {
      void request<Notification[]>('/api/opencity/notifications', user.access_token)
        .then((items) => {
          if (!active) return;
          setNotifications(items.slice(0, 25));
          setUnread(items.filter((item) => !item.read_at).length);
        })
        .catch(() => {
          /* The notifications page presents API errors if opened. */
        });
    };
    poll();
    const timer = window.setInterval(poll, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user?.access_token, location.pathname]);

  const pageMeta = useMemo(() => {
    if (location.pathname === '/') {
      return {
        title: admin ? 'Trung tâm Quản trị' : operator ? 'Bàn làm việc Vận hành' : 'Cổng Dịch vụ Đô thị',
        subtitle: 'Nền tảng dịch vụ công dân & dữ liệu mở DX-OS',
      };
    }
    return (
      PAGE_META.find((item) => location.pathname.startsWith(item.match)) ?? {
        title: 'OpenCity & DX-OS',
        subtitle: 'Hệ sinh thái Đô thị Thông minh Mở',
      }
    );
  }, [location.pathname, admin, operator]);

  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        id: 'overview',
        title: 'Tổng quan',
        items: [
          { to: '/apps', label: 'Ứng dụng nghiệp vụ', icon: <LayoutGrid size={18} />, visible: true },
          {
            to: '/',
            label: operator ? 'Bảng điều hành' : 'Trung tâm Đô thị',
            icon: <LayoutGrid size={18} />,
            end: true,
            visible: !admin,
          },
          {
            to: '/admin',
            label: 'Trung tâm Quản trị & RBAC',
            icon: <Shield size={18} />,
            visible: admin,
          },
        ],
      },
      {
        id: 'reports',
        title: 'Báo cáo & Phản ánh',
        items: [
          {
            to: '/reports',
            label: 'Phản ánh hiện trường',
            icon: <MapPin size={18} />,
            accent: '#2563eb',
            end: true,
            visible: canSee('reports'),
          },
          {
            to: '/reports/map',
            label: 'Bản đồ Phản ánh',
            icon: <Map size={18} />,
            accent: '#ef4444',
            visible: canSee('reports'),
          },
          {
            to: '/bulletins',
            label: 'Tin & Cảnh báo',
            icon: <Newspaper size={18} />,
            accent: '#f59e0b',
            visible: canSee('bulletins'),
          },
        ],
      },
      {
        id: 'environment-maps',
        title: 'Môi trường & Bản đồ',
        items: [
          {
            to: '/air-quality',
            label: 'Không khí & VN-AQI',
            icon: <Wind size={18} />,
            accent: '#10b981',
            visible: canSee('air_quality'),
          },
          {
            to: '/ward-map',
            label: 'Bản đồ 126 Xã/Phường',
            icon: <Globe size={18} />,
            accent: '#4f46e5',
            visible: true,
          },
        ],
      },
      {
        id: 'transport',
        title: 'Giao thông Đô thị',
        items: [
          {
            to: '/bus-search',
            label: 'Tra cứu Xe buýt OSM',
            icon: <BusFront size={18} />,
            accent: '#2563eb',
            visible: canSee('bus_search'),
          },
          {
            to: '/parking',
            label: 'Điểm đỗ xe',
            icon: <SquareParking size={18} />,
            accent: '#0284c7',
            visible: canSee('parking'),
          },
        ],
      },
    ],
    [admin, operator, user, unread, loading],
  );

  const extraItems: NavEntry[] = useMemo(
    () => [
      { to: '/tourism', label: 'Bản đồ Du lịch', icon: <Compass size={17} />, accent: '#059669', visible: canSee('tourism') },
      { to: '/heritage', label: 'Bản đồ Di tích', icon: <Landmark size={17} />, accent: '#e11d48', visible: canSee('tourism') },
      { to: '/healthcare', label: 'Cơ sở Y tế & Nhà thuốc', icon: <Hospital size={17} />, accent: '#dc2626', visible: canSee('facilities') },
      { to: '/education', label: 'Trường học & Đại học', icon: <GraduationCap size={17} />, accent: '#4f46e5', visible: canSee('facilities') },
      { to: '/hotlines', label: 'Đường dây nóng 24/7', icon: <PhoneCall size={17} />, accent: '#d97706', visible: canSee('hotlines') },
      { to: '/surveys', label: 'Khảo sát ý kiến', icon: <ClipboardList size={17} />, accent: '#6366f1', visible: canSee('surveys') },
      { to: '/appointments', label: 'Tiếp công dân', icon: <CalendarDays size={17} />, accent: '#9333ea', visible: canSee('appointments') },
      { to: '/communications', label: 'Thông tin truyền thông', icon: <Newspaper size={17} />, accent: '#475569', visible: canSee('communications') },
      { to: '/community/groups', label: 'Nhóm cộng đồng', icon: <Globe size={17} />, accent: '#0284c7', visible: canSee('community_groups') },
      { to: '/social-feedback', label: 'Góp ý, phản biện', icon: <Globe size={17} />, accent: '#0891b2', visible: canSee('social_feedback') },
      { to: '/digital-wards', label: 'Xã/phường số', icon: <MapPin size={17} />, accent: '#dc2626', visible: canSee('digital_ward') },
    ],
    [loading, user],
  );

  const filteredExtras = useMemo(() => {
    const query = stripVietnameseTones(navSearch.trim());
    return extraItems.filter(
      (item) => item.visible && (!query || stripVietnameseTones(item.label).includes(query)),
    );
  }, [extraItems, navSearch]);

  const showExtras = extrasOpen || navSearch.trim().length > 0;

  const filteredGroups = useMemo(() => {
    const query = stripVietnameseTones(navSearch.trim());
    return navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => item.visible && (!query || stripVietnameseTones(item.label).includes(query)),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [navGroups, navSearch]);

  const renderSidebarContent = (isMobile = false) => {
    const compact = !isMobile && sidebarCollapsed;
    return (
      <>
        <div className="sidebar-header">
          {!compact && (
            <Link
              to="/"
              className="sidebar-brand-link"
              aria-label="OpenCity — Trang chủ"
              onClick={() => isMobile && setMobileDrawerOpen(false)}
            >
              <Logo size={34} />
            </Link>
          )}
          {isMobile ? (
            <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Đóng thanh điều hướng"
            >
              <X size={20} />
            </button>
          ) : (
            <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={compact ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              title={compact ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            >
              {compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
          )}
        </div>

        {!compact && (
          <div className="sidebar-search-box">
            <Search size={15} className="sidebar-search-icon" />
            <input
              type="search"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Tìm nhanh tính năng..."
              aria-label="Tìm nhanh tính năng trong menu"
            />
          </div>
        )}

        <nav className="sidebar-nav" aria-label="Điều hướng chính">
          {filteredGroups.map((group) => (
            <div key={group.id} className="sidebar-group">
              {!compact && <div className="sidebar-section-title">{group.title}</div>}
              <ul className="sidebar-list">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      title={compact ? item.label : undefined}
                      onClick={() => isMobile && setMobileDrawerOpen(false)}
                      className={({ isActive }) =>
                        `sidebar-nav-item ${isActive ? 'active' : ''} ${compact ? 'compact' : ''}`
                      }
                    >
                      <span className="sidebar-nav-icon" style={item.accent ? { color: item.accent } : undefined}>
                        {item.icon}
                      </span>
                      {!compact && <span className="sidebar-nav-label">{item.label}</span>}
                      {!compact && item.badge && item.badge > 0 ? (
                        <span className="sidebar-badge">{item.badge > 99 ? '99+' : item.badge}</span>
                      ) : null}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {filteredExtras.length > 0 && !compact && (
            <div className="sidebar-group sidebar-extras-group">
              <button
                type="button"
                className="sidebar-extras-toggle"
                onClick={() => setExtrasOpen((prev) => !prev)}
                aria-expanded={showExtras}
              >
                <span>Tiện ích mở rộng ({filteredExtras.length})</span>
                <ChevronDown
                  size={14}
                  style={{
                    transform: showExtras ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.16s ease',
                  }}
                />
              </button>
              {showExtras && (
                <ul className="sidebar-list" style={{ marginTop: 4 }}>
                  {filteredExtras.map((item) => (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        onClick={() => isMobile && setMobileDrawerOpen(false)}
                        className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
                      >
                        <span className="sidebar-nav-icon" style={item.accent ? { color: item.accent } : undefined}>
                          {item.icon}
                        </span>
                        <span className="sidebar-nav-label">{item.label}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {filteredGroups.length === 0 && filteredExtras.length === 0 && !compact && (
            <div className="sidebar-empty">Không tìm thấy mục phù hợp.</div>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-status-card">
            <ShieldCheck size={16} className="sidebar-status-icon" />
            {!compact && (
              <div className="sidebar-status-text">
                <strong>DX-OS OpenCore</strong>
                <span>OIDC PKCE · Apache-2.0</span>
              </div>
            )}
          </div>
        </div>
      </>
    );
  };

  return (
    <div className={`app-shell app-shell--sidebar ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
      {/* Desktop Fixed Sidebar */}
      <aside className={`app-sidebar ${sidebarCollapsed ? 'collapsed' : ''}`} aria-label="Thanh điều hướng bên">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-over Sidebar */}
      {mobileDrawerOpen && (
        <div className="mobile-drawer-backdrop" onClick={() => setMobileDrawerOpen(false)}>
          <aside className="mobile-drawer-panel app-sidebar-mobile" onClick={(e) => e.stopPropagation()}>
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Right Workspace Column */}
      <div className="app-workspace">
        <header className="workspace-header">
          <div className="workspace-header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở menu điều hướng"
              title="Mở menu điều hướng"
            >
              <Menu size={22} />
            </button>

            <div className="workspace-title-block">
              <div className="workspace-title-row">
                <h1 className="workspace-page-title">{pageMeta.title}</h1>
                <span className="workspace-live-pill">
                  <span className="live-dot" aria-hidden="true" />
                  <span>Live</span>
                </span>
              </div>
            </div>
          </div>

          <div className="workspace-header-right">
            <button
              type="button"
              className="workspace-icon-btn"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              aria-label="Chuyển đổi giao diện Sáng/Tối"
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {user ? (
              <>
                <div className="workspace-notif-wrap" ref={notifRef}>
                  <button
                    type="button"
                    className="workspace-icon-btn notification-nav-link"
                    onClick={() => setNotifOpen((prev) => !prev)}
                    aria-label={`Thông báo${unread ? `, ${unread} chưa đọc` : ''}`}
                    aria-expanded={notifOpen}
                  >
                    <Bell size={18} />
                    {unread > 0 && <span className="notification-count">{unread > 99 ? '99+' : unread}</span>}
                  </button>

                  {notifOpen && (
                    <div className="workspace-notif-dropdown">
                      <div className="workspace-notif-head">
                        <span>Thông báo gần đây</span>
                        <span className="workspace-notif-pill">{unread} chưa đọc</span>
                      </div>
                      <div className="workspace-notif-list">
                        {notifications.length === 0 ? (
                          <div className="workspace-notif-empty">Không có thông báo mới.</div>
                        ) : (
                          notifications.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className={`workspace-notif-item ${!item.read_at ? 'unread' : ''}`}
                              onClick={() => {
                                if (!item.read_at && user?.access_token) {
                                  void request<{ id: string; read_at: string }>(
                                    `/api/opencity/notifications/${encodeURIComponent(item.id)}/read`,
                                    user.access_token,
                                    { method: 'POST' },
                                  ).then((res) => {
                                    setNotifications((curr) =>
                                      curr.map((n) => (n.id === item.id ? { ...n, read_at: res.read_at } : n)),
                                    );
                                    setUnread((c) => Math.max(0, c - 1));
                                  }).catch(() => {});
                                }
                                setNotifOpen(false);
                                if (item.report_id) {
                                  navigate(`/reports?report=${encodeURIComponent(item.report_id)}`);
                                }
                              }}
                            >
                              <div className="workspace-notif-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                                <span>{item.title}</span>
                                {item.report_id && (
                                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#2563eb', background: '#eff6ff', padding: '1px 6px', borderRadius: 5, flexShrink: 0 }}>
                                    #{item.report_id.slice(0, 8).toUpperCase()}
                                  </span>
                                )}
                              </div>
                              <div className="workspace-notif-body">
                                {item.body}
                                {item.created_at && (
                                  <span style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginTop: 2 }}>
                                    {new Date(item.created_at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}
                                  </span>
                                )}
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                      {unread > 0 && user?.access_token && (
                        <button
                          type="button"
                          className="workspace-notif-footer"
                          onClick={() => {
                            const unreadItems = notifications.filter((n) => !n.read_at);
                            void Promise.allSettled(
                              unreadItems.map((n) =>
                                request<{ id: string; read_at: string }>(
                                  `/api/opencity/notifications/${encodeURIComponent(n.id)}/read`,
                                  user.access_token,
                                  { method: 'POST' },
                                ),
                              ),
                            ).then(() => {
                              const nowIso = new Date().toISOString();
                              setNotifications((curr) => curr.map((n) => (n.read_at ? n : { ...n, read_at: nowIso })));
                              setUnread(0);
                            });
                          }}
                        >
                          <span>Đánh dấu đã đọc tất cả ({unread})</span>
                          <ChevronRight size={15} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="user-profile-widget">
                  <div className={`user-role-pill ${operator ? 'role-officer' : 'role-citizen'}`}>
                    {operator ? <Shield size={13} /> : <UserCheck size={13} />}
                    <span>{operator ? 'Cán bộ xử lý' : 'Công dân'}</span>
                  </div>
                  <div className="user-chip">
                    <div className="user-avatar" title={displayName(user)}>
                      {displayName(user).slice(0, 1).toUpperCase()}
                    </div>
                    <div className="user-meta">
                      <strong className="user-name">{displayName(user)}</strong>
                      <span className="user-subtext">{operator ? 'Nghiệp vụ được cấp quyền' : 'Tài khoản DX-OS'}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-button logout-button"
                    title="Đăng xuất khỏi hệ thống"
                    aria-label="Đăng xuất"
                    onClick={() => void logout()}
                  >
                    <LogOut size={16} />
                  </button>
                </div>
              </>
            ) : (
              <div className="workspace-auth-actions">
                <button type="button" className="register-btn" onClick={() => void register()} disabled={loading}>
                  <UserPlus size={16} />
                  <span>Đăng ký</span>
                </button>
                <button type="button" className="login-btn" onClick={() => void login()} disabled={loading}>
                  <LogIn size={16} />
                  <span>{loading ? 'Đang kết nối…' : 'Đăng nhập'}</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {authError && (
          <div className="auth-error-banner" role="alert">
            <span>{authError}</span>
            <button
              type="button"
              className="auth-error-close"
              onClick={clearAuthError}
              aria-label="Đóng thông báo lỗi"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <main ref={workspaceMainRef} className="workspace-main main-content">
          <div className="workspace-content-inner">
            <Outlet />
          </div>

          <footer className="workspace-footer">
            <div className="workspace-footer-inner">
              <span>© 2026 OpenCity & DX-OS · Mã nguồn mở Apache-2.0</span>
              <div className="workspace-footer-links">
                <a href="https://github.com/HouHackathon-CHP/dxos-core" target="_blank" rel="noreferrer">
                  DX-OS Core <ExternalLink size={12} />
                </a>
                <a href="https://houhackathon-chp.github.io/opencity-documents/" target="_blank" rel="noreferrer">
                  Tài liệu Kỹ thuật <ExternalLink size={12} />
                </a>
              </div>
            </div>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Quick Bar */}
      <nav className="mobile-nav" aria-label="Điều hướng di động">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'mobile-nav-item active' : 'mobile-nav-item')}>
          <LayoutGrid size={20} />
          <span>{admin ? 'Quản trị' : operator ? 'Vận hành' : 'Dịch vụ'}</span>
        </NavLink>
        {canSee('reports') && (
          <NavLink to="/reports" className={({ isActive }) => (isActive ? 'mobile-nav-item active' : 'mobile-nav-item')}>
            <MapPin size={20} />
            <span>Phản ánh</span>
          </NavLink>
        )}
        <button
          type="button"
          className={`mobile-nav-item ${mobileDrawerOpen ? 'active' : ''}`}
          onClick={() => setMobileDrawerOpen(true)}
          style={{ background: 'none', border: 'none', cursor: 'pointer' }}
        >
          <Menu size={20} />
          <span>Danh mục</span>
        </button>
        {canSee('air_quality') && (
          <NavLink to="/air-quality" className={({ isActive }) => (isActive ? 'mobile-nav-item active' : 'mobile-nav-item')}>
            <Wind size={20} />
            <span>Không khí</span>
          </NavLink>
        )}
        <NavLink to="/ward-map" className={({ isActive }) => (isActive ? 'mobile-nav-item active' : 'mobile-nav-item')}>
          <Map size={20} />
          <span>Bản đồ</span>
        </NavLink>
      </nav>
    </div>
  );
}
