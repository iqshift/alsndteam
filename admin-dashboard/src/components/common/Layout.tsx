import { openGovernorateView } from '../../utils/governorateView';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, Outlet, useNavigate } from 'react-router-dom';
import io from 'socket.io-client';
import { useAuth } from '../../hooks/useAuth';
import { useSearch } from '../../hooks/useSearch';
import { useToast } from '../../hooks/useToast';
import { settingsAPI, ordersAPI, driversAPI, restaurantsAPI, supportAPI, governoratesAPI, BACKEND_BASE_URL } from '../../services/api';
import {
  PackageIcon,
  TruckIcon,
  MapPinIcon,
  MapIcon,
  StoreIcon,
  WalletIcon,
  DollarSignIcon,
  ChartIcon,
  ClipboardIcon,
  SettingsIcon,
  LogoutIcon,
  SearchIcon,
  SunIcon,
  MoonIcon,
  MessageIcon,
  UsersIcon,
  CalendarIcon,
  BellIcon,
  GlobeIcon,
  XCircleIcon,
} from './Icons';

const navSections = [
  { id: 'operations', label: 'العمليات والتوصيل', icon: PackageIcon },
  { id: 'partners', label: 'المطاعم والاشتراكات', icon: StoreIcon },
  { id: 'finance', label: 'المالية والتسويات', icon: WalletIcon },
  { id: 'engagement', label: 'التواصل والمحتوى', icon: BellIcon },
  { id: 'system', label: 'الإدارة والنظام', icon: SettingsIcon },
] as const;

type NavSectionId = (typeof navSections)[number]['id'];

const navItems = [
  // ─── Super Admin Master System Controls ───
  { path: '/', label: 'المركز الرئيسي والتقسيم الجغرافي', icon: GlobeIcon, resource: 'zones', category: 'superadmin', superAdminOnly: true, section: 'operations' as NavSectionId },
  { path: '/orders', label: 'الطلبات والتوصيل', icon: PackageIcon, resource: 'orders', category: 'operational', section: 'operations' as NavSectionId },
  { path: '/drivers', label: 'السائقون', icon: TruckIcon, resource: 'drivers', category: 'operational', section: 'operations' as NavSectionId },
  { path: '/tracking', label: 'تتبع الخريطة المباشر', icon: MapPinIcon, resource: 'drivers', category: 'operational', section: 'operations' as NavSectionId },

  // ─── Partners & Subscriptions ───
  { path: '/restaurants', label: 'المطاعم', icon: StoreIcon, resource: 'restaurants', category: 'operational', section: 'partners' as NavSectionId },
  { path: '/registration-requests', label: 'طلبات التسجيل الجديدة', icon: StoreIcon, resource: 'restaurants', category: 'operational', section: 'partners' as NavSectionId },
  { path: '/subscriptions', label: 'الاشتراكات', icon: CalendarIcon, resource: 'subscriptions', category: 'operational', section: 'partners' as NavSectionId },

  // ─── Finance & Settlements ───
  { path: '/platform-revenue', label: 'أرباح المنصة', icon: DollarSignIcon, resource: 'reports', category: 'both', section: 'finance' as NavSectionId },
  { path: '/settlements', label: 'تسوية أرباح المشرفين', icon: DollarSignIcon, resource: 'reports', category: 'superadmin', superAdminOnly: true, section: 'finance' as NavSectionId },
  { path: '/settlement-reports', label: 'تقارير وأرشيف التسويات', icon: ClipboardIcon, resource: 'reports', category: 'superadmin', superAdminOnly: true, section: 'finance' as NavSectionId },
  { path: '/wallet', label: 'المحفظة وكروت الشحن', icon: WalletIcon, resource: 'wallet', category: 'superadmin', superAdminOnly: true, section: 'finance' as NavSectionId },
  { path: '/employees', label: 'وكلاء الشحن', icon: UsersIcon, resource: 'rechargeAgents', category: 'operational', section: 'finance' as NavSectionId },

  // ─── Communication & Content ───
  { path: '/support', label: 'الدعم الفني والرسائل', icon: MessageIcon, resource: 'support', category: 'operational', section: 'engagement' as NavSectionId },
  { path: '/notifications', label: 'الإشعارات والتنبيهات', icon: BellIcon, resource: 'notifications', category: 'both', section: 'engagement' as NavSectionId },
  { path: '/banners', label: 'البانرات الإعلانية', icon: GlobeIcon, resource: 'settings', category: 'both', section: 'engagement' as NavSectionId },

  // ─── System & Reports ───
  { path: '/reports', label: 'التقارير والتحليلات', icon: ChartIcon, resource: 'reports', category: 'operational', section: 'system' as NavSectionId },
  { path: '/staff', label: 'الموظفون والمساعدون', icon: UsersIcon, resource: 'staff', category: 'superadmin', superAdminOnly: true, section: 'system' as NavSectionId },
  { path: '/audit', label: 'سجل التدقيق', icon: ClipboardIcon, resource: 'audit', category: 'superadmin', section: 'system' as NavSectionId },
  { path: '/settings', label: 'الإعدادات', icon: SettingsIcon, resource: 'settings', category: 'both', section: 'system' as NavSectionId },
];

// ─── Status maps ───
const orderStatusLabel: Record<string, string> = {
  searching_driver: 'بحث عن سائق',
  assigned: 'تم التعيين',
  arrived_at_restaurant: 'وصل للمطعم',
  heading_to_customer: 'في الطريق',
  delivered: 'تم التوصيل',
  cancelled: 'ملغي',
  no_drivers_available: 'لا يوجد سائقون',
};

const driverStatusLabel: Record<string, string> = {
  online: 'متاح',
  offline: 'غير متاح',
  busy: 'مشغول',
};

type SearchResult = {
  id: string;
  type: 'order' | 'driver' | 'restaurant';
  title: string;
  subtitle: string;
  path: string;
};

export default function Layout() {
  const navigate = useNavigate();
  const { user, logout, activeGovernorateId, setSelectedGovernorateId } = useAuth();
  const toast = useToast();
  const isGlobalDashboard = user?.isSuperAdmin === true && activeGovernorateId === 'all';
  const { searchQuery, setSearchQuery } = useSearch();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');
  const [unreadSupportCount, setUnreadSupportCount] = useState<number>(0);
  const [governoratesList, setGovernoratesList] = useState<any[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('sidebar_open_sections');
      if (saved) return JSON.parse(saved);
    } catch {}
    return { operations: true, partners: true, finance: false, engagement: false, system: false };
  });

  const isNavItemActive = useCallback(
    (item: (typeof navItems)[number]) =>
      item.path === '/'
        ? location.pathname === '/' && isGlobalDashboard
        : (item.path === '/orders' && location.pathname === '/' && !isGlobalDashboard) ||
          location.pathname.startsWith(item.path),
    [location.pathname, isGlobalDashboard]
  );

  // فتح القسم الذي يحتوي الصفحة الحالية تلقائياً
  useEffect(() => {
    const activeItem = navItems.find((item) => isNavItemActive(item));
    if (activeItem) {
      setOpenSections((prev) => {
        if (prev[activeItem.section]) return prev;
        const next = { ...prev, [activeItem.section]: true };
        try {
          localStorage.setItem('sidebar_open_sections', JSON.stringify(next));
        } catch {}
        return next;
      });
    }
  }, [location.pathname, isNavItemActive]);

  const toggleSection = (sectionId: string) => {
    if (collapsed) {
      setCollapsed(false);
      setOpenSections((prev) => {
        const next = { ...prev, [sectionId]: true };
        try {
          localStorage.setItem('sidebar_open_sections', JSON.stringify(next));
        } catch {}
        return next;
      });
      return;
    }
    setOpenSections((prev) => {
      const next = { ...prev, [sectionId]: !prev[sectionId] };
      try {
        localStorage.setItem('sidebar_open_sections', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // ─── Super Admin Governorate Selector Data Fetch ───
  useEffect(() => {
    const isSuperAdmin = user?.isSuperAdmin || (user?.role === 'admin' && user?.governorateId === null);
    if (user && user.role === 'admin' && isSuperAdmin) {
      governoratesAPI.getAll().then((res) => {
        if (Array.isArray(res.data)) {
          setGovernoratesList(res.data);
        }
      }).catch(() => {});
    }
  }, [user]);

  // ─── Unread Support Messages Sync ───
  const fetchUnreadCount = useCallback(async () => {
    try {
      const { data } = await supportAPI.getChats();
      if (Array.isArray(data)) {
        const total = data.reduce((sum: number, chat: any) => sum + (chat.unreadCount || 0), 0);
        setUnreadSupportCount(total);
      }
    } catch (e) {
      // silent catch
    }
  }, []);

  useEffect(() => {
    fetchUnreadCount();
    const socket = io(BACKEND_BASE_URL);

    socket.on('new_support_message', () => {
      fetchUnreadCount();
    });
    socket.on('support_chat_read', () => {
      fetchUnreadCount();
    });
    socket.on('support_chat_cleared', () => {
      fetchUnreadCount();
    });

    return () => {
      socket.disconnect();
    };
  }, [fetchUnreadCount]);

  useEffect(() => {
    fetchUnreadCount();
  }, [location.pathname, fetchUnreadCount]);

  // ─── Global search state ───
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [allOrders, setAllOrders] = useState<any[]>([]);
  const [allDrivers, setAllDrivers] = useState<any[]>([]);
  const [allRestaurants, setAllRestaurants] = useState<any[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const fetchTheme = async () => {
      try {
        const { data } = await settingsAPI.get();
        if (data && data.adminThemeColor) {
          document.documentElement.style.setProperty('--primary', data.adminThemeColor);
        }
      } catch (err) {
        // use default styles
      }
    };
    fetchTheme();
  }, []);

  // ─── Load all data for local search (once) ───
  const loadSearchData = useCallback(async () => {
    if (dataLoaded) return;
    try {
      const [ordersRes, driversRes, restaurantsRes] = await Promise.all([
        ordersAPI.getAll().catch(() => ({ data: [] })),
        driversAPI.getAll().catch(() => ({ data: [] })),
        restaurantsAPI.getAll().catch(() => ({ data: [] })),
      ]);
      setAllOrders(ordersRes.data || []);
      setAllDrivers(driversRes.data || []);
      setAllRestaurants(restaurantsRes.data || []);
      setDataLoaded(true);
    } catch (e) {
      // silent
    }
  }, [dataLoaded]);

  // ─── Run instant search on query change ───
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);

    debounceTimer.current = setTimeout(async () => {
      await loadSearchData();

      const lq = q.toLowerCase();
      const results: SearchResult[] = [];

      // Search orders
      allOrders.forEach((o: any) => {
        const cleanedNotes = String(o.nearestLandmark || '')
          .trim()
          .replace(/^المركبة\s*:\s*(دراجة|سيارة)\s*(\|\s*)?/, '')
          .trim();
        const notes = cleanedNotes && cleanedNotes !== 'لا يوجد' ? cleanedNotes : '';
        if (
          (o.restaurant?.name || '').toLowerCase().includes(lq) ||
          notes.toLowerCase().includes(lq) ||
          (String(o.orderNumber) || '').includes(lq)
        ) {
          results.push({
            id: o.id,
            type: 'order',
            title: `طلب #${o.orderNumber || o.id.slice(0, 8)} — ${o.restaurant?.name || ''}`,
            subtitle: `${notes ? `${notes} · ` : ''}${orderStatusLabel[o.status] || o.status}`,
            path: '/orders',
          });
        }
      });

      // Search drivers
      allDrivers.forEach((d: any) => {
        if (
          (d.name || '').toLowerCase().includes(lq) ||
          (d.phone || '').includes(lq)
        ) {
          results.push({
            id: d.id,
            type: 'driver',
            title: `سائق — ${d.name}`,
            subtitle: `${d.phone} · ${driverStatusLabel[d.availabilityStatus] || d.availabilityStatus}`,
            path: `/drivers`,
          });
        }
      });

      // Search restaurants
      allRestaurants.forEach((r: any) => {
        if (
          (r.name || '').toLowerCase().includes(lq) ||
          (r.phone || '').includes(lq)
        ) {
          results.push({
            id: r.id,
            type: 'restaurant',
            title: `مطعم — ${r.name}`,
            subtitle: `${r.phone} · ${r.status === 'active' ? 'نشط' : 'موقوف'}`,
            path: `/restaurants/${r.id}`,
          });
        }
      });

      setSearchResults(results.slice(0, 8));
      setSearching(false);
    }, 220);
  }, [searchQuery, allOrders, allDrivers, allRestaurants, loadSearchData]);

  // ─── Close dropdown on outside click ───
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleResultClick = (result: SearchResult) => {
    setSearchQuery('');
    setSearchFocused(false);
    setSearchResults([]);
    navigate(result.path);
  };

  const showDropdown = searchFocused && searchQuery.trim().length > 0;

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
  };

  const getPageTitle = (pathname: string) => {
    if (pathname === '/' && !isGlobalDashboard) {
      return 'الطلبات والتوصيل';
    }
    const item = navItems.find((i) =>
      i.path === '/' ? pathname === '/' : pathname.startsWith(i.path)
    );
    return item ? item.label : 'لوحة التحكم';
  };

  const getFormattedDate = () => {
    return new Date().toLocaleDateString('ar-EG', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const typeIcon = (type: string) => {
    if (type === 'order') return <PackageIcon size={16} />;
    if (type === 'driver') return <TruckIcon size={16} />;
    return <StoreIcon size={16} />;
  };

  return (
    <div className={`app-layout ${theme === 'dark' ? 'dark-theme' : ''}`}>
      {/* ─── Mobile Sidebar Overlay ─── */}
      <div
        className={`sidebar-overlay ${mobileOpen ? 'visible' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-header">
          {!collapsed && (
            <div className="sidebar-brand">
              <div className="sidebar-brand-mark">ز</div>
              <div>
                <h2>زون دليفري</h2>
                <span>لوحة الإدارة المركزية</span>
              </div>
            </div>
          )}
          <button
            className="collapse-btn"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
          >
            {collapsed ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            )}
          </button>
        </div>

        <nav className="sidebar-nav">
          {!collapsed && user?.isSuperAdmin && activeGovernorateId !== 'all' && (
            <div style={{ padding: '0 4px 10px 4px' }}>
              <button
                onClick={() => {
                  setSelectedGovernorateId('all');
                  navigate('/');
                }}
                style={{
                  width: '100%',
                  background: 'var(--primary-gradient)',
                  color: '#ffffff',
                  border: 'none',
                  padding: '9px 12px',
                  borderRadius: 12,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  boxShadow: '0 4px 12px rgba(92, 115, 255, 0.28)',
                }}
              >
                <GlobeIcon size={15} />
                العودة للتحكم الشامل
              </button>
            </div>
          )}

          {(() => {
            const visibleItems = navItems.filter((item) => {
              const isSuperAdmin = Boolean(user?.isSuperAdmin);
              const isGlobalMode = isSuperAdmin && activeGovernorateId === 'all';
              const isGovAdmin = user?.governorateId != null && !isSuperAdmin;

              if (isGlobalMode) {
                return item.category === 'superadmin' || item.category === 'both';
              }
              if (isGovAdmin) {
                if ((item as any).superAdminOnly) return false;
                return item.category === 'operational' || item.category === 'both';
              }
              return item.category === 'operational' || item.category === 'both';
            });

            return navSections.map((section) => {
              const items = visibleItems.filter((i) => i.section === section.id);
              if (items.length === 0) return null;

              const SectionIcon = section.icon;
              const hasActiveChild = items.some((i) => isNavItemActive(i));
              const isOpen = collapsed ? false : Boolean(openSections[section.id]);
              const showSectionBadge = section.id === 'engagement' && unreadSupportCount > 0;

              return (
                <div
                  key={section.id}
                  className={`nav-section ${isOpen ? 'open' : ''} ${hasActiveChild ? 'has-active' : ''}`}
                >
                  <button
                    type="button"
                    className="nav-section-header"
                    onClick={() => toggleSection(section.id)}
                    title={collapsed ? section.label : undefined}
                    aria-expanded={isOpen}
                  >
                    <span className="nav-section-title-wrap">
                      <span className="nav-section-icon">
                        <SectionIcon size={17} />
                      </span>
                      {!collapsed && <span className="nav-section-label">{section.label}</span>}
                    </span>

                    {!collapsed && (
                      <span className="nav-section-meta">
                        {showSectionBadge && (
                          <span className="nav-badge">{unreadSupportCount}</span>
                        )}
                        <svg
                          className={`nav-chevron ${isOpen ? 'rotated' : ''}`}
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </span>
                    )}
                  </button>

                  {isOpen && !collapsed && (
                    <div className="nav-section-items">
                      {items.map((item) => {
                        const isActive = isNavItemActive(item);
                        const Icon = item.icon;
                        const isLocked =
                          user?.role === 'staff' &&
                          item.resource &&
                          user?.permissions?.[item.resource]?.read !== true;

                        if (isLocked) {
                          return (
                            <div
                              key={item.path}
                              className="nav-item nav-sub-item locked"
                              onClick={() =>
                                toast.warning('عذراً، أنت غير مخول بالدخول إلى هذا القسم')
                              }
                            >
                              <span className="nav-icon" style={{ color: '#94a3b8' }}>
                                <Icon size={17} />
                              </span>
                              <span className="nav-label">{item.label}</span>
                              <span style={{ color: '#ef4444', marginRight: 'auto', display: 'flex' }}>
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                </svg>
                              </span>
                            </div>
                          );
                        }

                        return (
                          <Link
                            key={item.path}
                            to={item.path}
                            className={`nav-item nav-sub-item ${isActive ? 'active' : ''}`}
                            onClick={() => setMobileOpen(false)}
                          >
                            <span className="nav-icon">
                              <Icon size={17} />
                            </span>
                            <span className="nav-label">{item.label}</span>
                            {item.path === '/support' && unreadSupportCount > 0 && (
                              <span className="nav-badge" style={{ marginRight: 'auto' }}>
                                {unreadSupportCount}
                              </span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            });
          })()}
        </nav>

        <Link to="/profile" className="sidebar-user" style={{ textDecoration: 'none', cursor: 'pointer' }}>
          <div className="avatar">{user?.name?.charAt(0) || 'A'}</div>
          {!collapsed && (
            <div className="user-info">
              <div className="user-name">{user?.name}</div>
              <div className="user-phone">{user?.phone}</div>
            </div>
          )}
        </Link>

        <button onClick={logout} className="logout-btn">
          <span className="nav-icon"><LogoutIcon size={20} /></span>
          {!collapsed && <span>خروج</span>}
        </button>
      </aside>

      <main className="main-content">
        <header className="app-header" style={{ position: 'relative' }}>
          <div className="header-left-section" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* ─── زر القائمة للموبايل ─── */}
            <button
              className="mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="فتح القائمة"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <div>
              <h1 className="header-title">{getPageTitle(location.pathname)}</h1>
              <span className="header-date">{getFormattedDate()}</span>
            </div>
          </div>

          {/* ─── Super Admin Governorate Switcher (Centered Flex Item) ─── */}
          {user?.role === 'admin' && (user?.isSuperAdmin || user.governorateId === null) && (
            <div
              className="governorate-switcher-pill"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: activeGovernorateId === 'all' ? 'var(--bg-card)' : 'var(--primary-bg)',
                padding: '6px 14px',
                borderRadius: 24,
                border: activeGovernorateId === 'all' ? '1.5px solid var(--border)' : '1.5px solid var(--primary)',
                boxShadow: activeGovernorateId === 'all' ? '0 2px 10px rgba(0,0,0,0.04)' : '0 4px 14px rgba(92, 115, 255, 0.18)',
                transition: 'all 0.25s ease',
                margin: '0 auto',
                zIndex: 10,
              }}
            >
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: 'var(--primary-bg)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {activeGovernorateId === 'all' ? <GlobeIcon size={15} /> : <MapPinIcon size={15} />}
              </div>

              <select
                value={activeGovernorateId}
                onChange={(e) => {
                  if (e.target.value === 'all') setSelectedGovernorateId('all');
                  else openGovernorateView(e.target.value);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                  outline: 'none',
                  fontFamily: 'Cairo, sans-serif',
                  maxWidth: 240,
                }}
              >
                <option value="all" style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
                  عرض كل المحافظات (النطاق الشامل)
                </option>
                {governoratesList.map((g) => (
                  <option key={g.id} value={g.id} style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
                    منظار محافظة: {g.name} ({g.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="header-right-section">
            {/* ─── Global Instant Search ─── */}
            <div className="header-search" ref={searchRef} style={{ position: 'relative' }}>
              <span className="search-icon"><SearchIcon size={16} /></span>
              <input
                type="text"
                placeholder="بحث في الطلبات، السائقين، المطاعم..."
                className="search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  setSearchFocused(true);
                  loadSearchData();
                }}
                autoComplete="off"
              />
              {/* Clear button */}
              {searchQuery && (
                <button
                  onClick={() => { setSearchQuery(''); setSearchResults([]); }}
                  style={{
                    position: 'absolute',
                    left: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#94a3b8',
                    fontSize: 16,
                    lineHeight: 1,
                    padding: '0 4px',
                  }}
                >×</button>
              )}

              {/* ─── Dropdown Results ─── */}
              {showDropdown && (
                <div style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  right: 0,
                  left: 0,
                  background: '#fff',
                  borderRadius: 16,
                  boxShadow: '0 12px 40px rgba(0,0,0,0.13)',
                  border: '1px solid #f1f5f9',
                  zIndex: 9999,
                  overflow: 'hidden',
                  minWidth: 360,
                  maxHeight: 400,
                  overflowY: 'auto',
                  direction: 'rtl',
                }}>
                  {searching && (
                    <div style={{
                      padding: '18px 20px',
                      color: '#94a3b8',
                      fontSize: 13,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}>
                      <span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>⟳</span>
                      جاري البحث...
                    </div>
                  )}

                  {!searching && searchResults.length === 0 && (
                    <div style={{
                      padding: '24px 20px',
                      textAlign: 'center',
                      color: '#94a3b8',
                      fontSize: 13,
                    }}>
                      <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'center' }}>
                        <SearchIcon size={28} />
                      </div>
                      لا توجد نتائج لـ "<strong>{searchQuery}</strong>"
                    </div>
                  )}

                  {!searching && searchResults.length > 0 && (
                    <>
                      <div style={{
                        padding: '10px 16px 6px',
                        fontSize: 11,
                        color: '#94a3b8',
                        fontWeight: 700,
                        letterSpacing: 1,
                        borderBottom: '1px solid #f8fafc',
                      }}>
                        {searchResults.length} نتيجة
                      </div>
                      {searchResults.map((result, idx) => (
                        <div
                          key={result.id + idx}
                          onClick={() => handleResultClick(result)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                            padding: '12px 16px',
                            cursor: 'pointer',
                            borderBottom: idx < searchResults.length - 1 ? '1px solid #f8fafc' : 'none',
                            transition: 'background 0.15s',
                          }}
                          onMouseEnter={e => (e.currentTarget.style.background = '#f8fafc')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                        >
                          <div style={{
                            width: 38,
                            height: 38,
                            borderRadius: 10,
                            background: result.type === 'order' ? 'rgba(177,18,77,0.08)'
                              : result.type === 'driver' ? 'rgba(16,185,129,0.08)'
                              : 'rgba(59,130,246,0.08)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 18,
                            flexShrink: 0,
                          }}>
                            {typeIcon(result.type)}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: '#1e293b',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}>
                              {result.title}
                            </div>
                            <div style={{
                              fontSize: 11.5,
                              color: '#94a3b8',
                              marginTop: 2,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}>
                              {result.subtitle}
                            </div>
                          </div>
                          <div style={{
                            fontSize: 10,
                            color: '#cbd5e1',
                            flexShrink: 0,
                          }}>→</div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="theme-toggle" onClick={toggleTheme} title="تغيير المظهر">
              {theme === 'light' ? (
                <span className="sun-icon"><MoonIcon size={20} /></span>
              ) : (
                <span className="sun-icon"><SunIcon size={20} /></span>
              )}
            </div>

            <div
              className="chat-notification"
              onClick={() => navigate('/support')}
              title="الدعم الفني والمحادثات"
              style={{ cursor: 'pointer', position: 'relative' }}
            >
              <span><MessageIcon size={20} /></span>
              {unreadSupportCount > 0 ? (
                <span
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: 10,
                    fontWeight: 800,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 4px',
                    boxShadow: '0 2px 6px rgba(239, 68, 68, 0.4)',
                    lineHeight: 1,
                  }}
                >
                  {unreadSupportCount > 99 ? '99+' : unreadSupportCount}
                </span>
              ) : (
                <span className="notification-dot"></span>
              )}
            </div>

            <Link to="/profile" className="header-profile" style={{ textDecoration: 'none', cursor: 'pointer' }}>
              <div className="profile-info">
                <span className="profile-name">{user?.name || 'المدير'}</span>
                <span className="profile-role">
                  {user?.governorateId ? 'مدير المحافظة' : user?.role === 'staff' ? 'موظف' : 'مدير النظام'}
                </span>
              </div>
              <div className="profile-avatar">
                {user?.name?.charAt(0) || 'A'}
              </div>
            </Link>
          </div>
        </header>

        <div className="page-body">
          {user?.isSuperAdmin && activeGovernorateId !== 'all' && (
            <div
              style={{
                background: 'var(--primary-bg)',
                border: '1px solid var(--border)',
                padding: '12px 20px',
                marginBottom: 20,
                borderRadius: 12,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                boxShadow: '0 2px 8px rgba(92, 115, 255, 0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <GlobeIcon size={20} style={{ color: 'var(--primary)' }} />
                <div>
                  <strong style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>
                    أنت الآن تصفح المنظار الخاص بمحافظة: {governoratesList.find((g) => g.id === activeGovernorateId)?.name || 'المحددة'}
                  </strong>
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--primary)' }}>
                    جميع البيانات والإحصائيات والجداول تحاكي حالياً نطاق هذه المحافظة.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedGovernorateId('all')}
                style={{
                  background: '#ffffff',
                  color: 'var(--primary)',
                  border: '1.5px solid var(--primary)',
                  padding: '6px 14px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                }}
              >
                <GlobeIcon size={15} />
                العودة للنطاق الشامل (كل المحافظات)
              </button>
            </div>
          )}
          <Outlet />
        </div>
      </main>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
