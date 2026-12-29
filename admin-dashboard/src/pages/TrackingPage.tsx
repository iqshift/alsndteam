import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import io from 'socket.io-client';
import { BACKEND_BASE_URL } from '../services/api';

// Map tile layer configurations
const MAP_THEMES = [
  {
    id: 'osm',
    label: 'الافتراضي (OSM)',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap',
    icon: 'خريطة',
  },
  {
    id: 'dark',
    label: 'وضع مظلم (Carto Dark)',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; CartoDB',
    icon: 'داكن',
  },
  {
    id: 'light',
    label: 'فاتح ناعم (Carto Light)',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; CartoDB',
    icon: 'فاتح',
  },
  {
    id: 'voyager',
    label: 'سلس (Voyager)',
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attribution: '&copy; CartoDB',
    icon: 'تنقل',
  },
  {
    id: 'satellite',
    label: 'أقمار صناعية (Esri)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri',
    icon: 'أقمار',
  },
  {
    id: 'topo',
    label: 'طوبوغرافي (OpenTopo)',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenTopoMap',
    icon: 'تضاريس',
  },
];

// Fix Leaflet default marker icon
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: require('leaflet/dist/images/marker-icon.png'),
  iconRetinaUrl: require('leaflet/dist/images/marker-icon-2x.png'),
  shadowUrl: require('leaflet/dist/images/marker-shadow.png'),
});

const socket = io(BACKEND_BASE_URL);

interface DriverLocation {
  id: string;
  name: string;
  phone: string;
  photo?: string;
  lat: number;
  lng: number;
  status?: string;
  availabilityStatus: string;
  locationUpdatedAt: string;
}

function getDriverEffectiveStatus(driver?: DriverLocation | null): 'available' | 'on_delivery' | 'offline' | 'suspended' {
  if (!driver) return 'offline';
  if (driver.status && driver.status !== 'active') {
    return 'suspended';
  }
  if (driver.availabilityStatus === 'available') {
    return 'available';
  }
  if (driver.availabilityStatus === 'on_delivery' || driver.availabilityStatus === 'busy') {
    return 'on_delivery';
  }
  return 'offline';
}

const statusColors: Record<string, string> = {
  available: '#10b981',
  on_delivery: '#f59e0b',
  offline: '#ef4444',
  suspended: '#334155',
};

const statusLabels: Record<string, string> = {
  available: 'متاح للعمل',
  on_delivery: 'في مهمة',
  offline: 'سويتش مطفأ',
  suspended: 'حساب موقوف',
};

function createDriverIcon(color: string, name: string, photo?: string): L.DivIcon {
  const avatarContent = photo ? `
    <img src="${BACKEND_BASE_URL}${photo}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />
  ` : `
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="5.5" cy="17.5" r="3.5"></circle>
      <circle cx="18.5" cy="17.5" r="3.5"></circle>
      <path d="M5.5 17.5 L9 10 L14 10 L18.5 17.5"></path>
      <path d="M9 10 L12 5 L15 5"></path>
      <path d="M15 5 L18 5 L18.5 8"></path>
      <line x1="9" y1="10" x2="14" y2="10"></line>
    </svg>
  `;

  return L.divIcon({
    className: '',
    html: `
      <div style="position:relative;text-align:center">
        <div style="width:42px;height:42px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:white;position:relative;z-index:1;overflow:hidden;">
          ${avatarContent}
        </div>
        <div style="position:absolute;top:-2px;right:-2px;width:13px;height:13px;border-radius:50%;background:${color};border:2px solid white;z-index:2;"></div>
        <div style="position:absolute;bottom:-18px;left:50%;transform:translateX(-50%);white-space:nowrap;background:white;padding:1px 7px;border-radius:4px;font-size:10px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,0.2);color:#1f2937;border:1px solid #e2e8f0;">
          ${name}
        </div>
      </div>
    `,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });
}

export default function TrackingPage({ fullscreen = false }: { fullscreen?: boolean }) {
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const [drivers, setDrivers] = useState<DriverLocation[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<DriverLocation | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [fullscreenSearch, setFullscreenSearch] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState<Set<string>>(
    new Set(['available', 'on_delivery', 'offline', 'suspended'])
  );
  // Map settings state
  const [settingsPanelOpen, setSettingsPanelOpen] = useState(false);
  const [activeTheme, setActiveTheme] = useState('osm');
  const [mapOpacity, setMapOpacity] = useState(1);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState(15);
  const [showLabels, setShowLabels] = useState(true);
  const [markerSize, setMarkerSize] = useState(42);
  const autoRefreshRef = useRef<NodeJS.Timeout | null>(null);

  const toggleStatusFilter = (statusKey: string) => {
    setSelectedStatuses(prev => {
      const next = new Set(prev);
      if (next.has(statusKey)) {
        next.delete(statusKey);
      } else {
        next.add(statusKey);
      }
      return next;
    });
  };

  const selectAllStatuses = () => {
    setSelectedStatuses(new Set(['available', 'on_delivery', 'offline', 'suspended']));
  };

  const deselectAllStatuses = () => {
    setSelectedStatuses(new Set());
  };

  useEffect(() => {
    if (!mapRef.current) return;
    markersRef.current.forEach((marker, driverId) => {
      const driver = drivers.find(d => d.id === driverId);
      if (!driver) {
        mapRef.current?.removeLayer(marker);
        return;
      }
      const effStatus = getDriverEffectiveStatus(driver);
      const matchesStatus = selectedStatuses.has(effStatus);
      const q = fullscreenSearch.trim().toLowerCase();
      const matchesSearch = !q ||
        (driver.name || '').toLowerCase().includes(q) ||
        (driver.phone || '').includes(q);

      if (matchesStatus && matchesSearch) {
        if (!mapRef.current?.hasLayer(marker)) {
          marker.addTo(mapRef.current!);
        }
      } else {
        if (mapRef.current?.hasLayer(marker)) {
          mapRef.current?.removeLayer(marker);
        }
      }
    });
  }, [drivers, selectedStatuses, fullscreenSearch]);

  const openWhatsApp = (phone: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!phone) return;
    let clean = phone.replace(/\D/g, '');
    if (clean.startsWith('0')) clean = clean.substring(1);
    if (!clean.startsWith('964')) clean = `964${clean}`;
    window.open(`https://wa.me/${clean}`, '_blank');
  };

  useEffect(() => {
    // init map after DOM mounts
    const timer = setTimeout(initMap, 100);

    loadDrivers();

    socket.on('driver_location_changed', (data: { driverId: string; lat: number; lng: number }) => {
      setDrivers(prev => {
        const next = prev.map(d =>
          d.id === data.driverId
            ? { ...d, lat: data.lat, lng: data.lng, locationUpdatedAt: new Date().toISOString() }
            : d
        );
        const driver = next.find(d => d.id === data.driverId);
        if (driver) {
          updateMarkerOnMap(data.driverId, data.lat, data.lng, driver);
        }
        return next;
      });
    });

    socket.on('driver_availability_changed', (data: { driverId: string; status: string }) => {
      setDrivers(prev => {
        const next = prev.map(d =>
          d.id === data.driverId
            ? { ...d, availabilityStatus: data.status }
            : d
        );
        const driver = next.find(d => d.id === data.driverId);
        if (driver && driver.lat && driver.lng) {
          updateMarkerOnMap(data.driverId, driver.lat, driver.lng, driver);
        }
        return next;
      });
    });

    const interval = setInterval(loadDrivers, 15000);

    return () => {
      clearTimeout(timer);
      socket.off('driver_location_changed');
      socket.off('driver_availability_changed');
      clearInterval(interval);
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current) {
      const timer = setTimeout(() => {
        mapRef.current?.invalidateSize();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [sidebarOpen]);

  const switchMapTheme = (themeId: string) => {
    const theme = MAP_THEMES.find(t => t.id === themeId);
    if (!theme || !mapRef.current) return;
    if (tileLayerRef.current) {
      mapRef.current.removeLayer(tileLayerRef.current);
    }
    const newLayer = L.tileLayer(theme.url, {
      attribution: theme.attribution,
      maxZoom: 19,
      opacity: mapOpacity,
    });
    newLayer.addTo(mapRef.current);
    tileLayerRef.current = newLayer;
    setActiveTheme(themeId);
  };

  const initMap = () => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
    }).setView([33.3152, 44.3661], 12);

    L.control.zoom({ position: 'topleft' }).addTo(map);

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    });
    tileLayer.addTo(map);
    tileLayerRef.current = tileLayer;

    mapRef.current = map;
    // force resize after card renders
    setTimeout(() => map.invalidateSize(), 200);
  };

  const loadDrivers = async () => {
    try {
      const res = await fetch(`${BACKEND_BASE_URL}/api/drivers/admin`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('admin_token')}` },
      });
      const allDrivers = await res.json();
      const withLocation = allDrivers.filter((d: any) => d.lat && d.lng);
      setDrivers(withLocation);
      withLocation.forEach((d: any) => updateMarkerOnMap(d.id, parseFloat(d.lat), parseFloat(d.lng), d));
    } catch { }
  };

  const updateMarkerOnMap = (driverId: string, lat: number, lng: number, driverData?: any) => {
    if (!mapRef.current) return;
    const existing = markersRef.current.get(driverId);
    const driver = driverData || drivers.find(d => d.id === driverId);
    const effStatus = getDriverEffectiveStatus(driver);
    const color = statusColors[effStatus] || '#ef4444';
    const name = driver?.name || driverId.slice(0, 6);

    const cleanPhone = (driver?.phone || '').replace(/\D/g, '');
    let waPhone = cleanPhone.startsWith('0') ? cleanPhone.substring(1) : cleanPhone;
    if (waPhone && !waPhone.startsWith('964')) waPhone = `964${waPhone}`;

    const popupContent = `
      <div style="direction: rtl; text-align: right; font-family: Cairo, system-ui; min-width: 175px; display: flex; align-items: center; gap: 10px; padding: 2px;">
        <div style="width: 44px; height: 44px; border-radius: 50%; overflow: hidden; flex-shrink: 0; background: #e2e8f0; border: 2.5px solid ${color};">
          ${driver?.photo ? `<img src="${BACKEND_BASE_URL}${driver.photo}" style="width:100%;height:100%;object-fit:cover;" />` : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#475569;">${name.charAt(0)}</div>`}
        </div>
        <div style="flex: 1; min-width: 0;">
          <h4 style="margin: 0 0 2px 0; font-weight: 800; color: #1f2937; font-size: 13.5px;">${name}</h4>
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 4px;">
            <p style="margin: 0; font-size: 11px; color: #4b5563; direction: ltr; text-align: right; font-weight: 600;">${driver?.phone || ''}</p>
            ${waPhone ? `
              <button
                onclick="window.open('https://wa.me/${waPhone}', '_blank')"
                title="محادثة عبر الواتساب"
                style="background: #25D366; border: none; border-radius: 50%; width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; color: white; box-shadow: 0 2px 4px rgba(37,211,102,0.3); outline: none;"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
                </svg>
              </button>
            ` : ''}
          </div>
          <span style="display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 10px; font-weight: 700; background: ${color}20; color: ${color};">
            ${statusLabels[effStatus] || 'سويتش مطفأ'}
          </span>
        </div>
      </div>
    `;

    if (existing) {
      existing.setLatLng([lat, lng]);
      existing.setIcon(createDriverIcon(color, name, driver?.photo));
      existing.setPopupContent(popupContent);
    } else {
      const marker = L.marker([lat, lng], { icon: createDriverIcon(color, name, driver?.photo) })
        .bindPopup(popupContent)
        .addTo(mapRef.current!);
      marker.on('click', () =>
        setSelectedDriver(driver || {
          id: driverId, name, lat, lng, phone: '',
          availabilityStatus: 'offline', locationUpdatedAt: '',
        })
      );
      markersRef.current.set(driverId, marker);
    }
  };

  const focusDriver = (driver: DriverLocation) => {
    if (mapRef.current) {
      mapRef.current.setView([driver.lat, driver.lng], 16);
      markersRef.current.get(driver.id)?.openPopup();
    }
    setSelectedDriver(driver);
  };

  const available = drivers.filter(d => getDriverEffectiveStatus(d) === 'available');
  const onDelivery = drivers.filter(d => getDriverEffectiveStatus(d) === 'on_delivery');
  const offline = drivers.filter(d => getDriverEffectiveStatus(d) === 'offline');
  const suspended = drivers.filter(d => getDriverEffectiveStatus(d) === 'suspended');

  const filteredDrivers = drivers.filter(d => {
    const effStatus = getDriverEffectiveStatus(d);
    if (!selectedStatuses.has(effStatus)) return false;
    if (fullscreenSearch) {
      const q = fullscreenSearch.trim().toLowerCase();
      const nameMatch = (d.name || '').toLowerCase().includes(q);
      const phoneMatch = (d.phone || '').includes(q);
      return nameMatch || phoneMatch;
    }
    return true;
  });

  const renderStatusCheckboxes = () => {
    const items = [
      {
        key: 'available',
        label: 'متاح للعمل',
        count: available.length,
        color: statusColors.available,
        icon: (
          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.25" />
            <circle cx="12" cy="12" r="4" fill="currentColor" />
          </svg>
        )
      },
      {
        key: 'on_delivery',
        label: 'في مهمة',
        count: onDelivery.length,
        color: statusColors.on_delivery,
        icon: (
          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="1" y="3" width="15" height="13" rx="2" />
            <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
            <circle cx="5.5" cy="18.5" r="2.5" />
            <circle cx="18.5" cy="18.5" r="2.5" />
          </svg>
        )
      },
      {
        key: 'offline',
        label: 'سويتش مطفأ',
        count: offline.length,
        color: statusColors.offline,
        icon: (
          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
            <line x1="12" y1="2" x2="12" y2="12" />
          </svg>
        )
      },
      {
        key: 'suspended',
        label: 'حساب موقوف',
        count: suspended.length,
        color: statusColors.suspended,
        icon: (
          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
          </svg>
        )
      },
    ];

    return (
      <div className="tracking-status-filters" style={{
        background: 'white',
        padding: '6px 10px',
        borderRadius: 'var(--radius-sm)',
        boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
        border: '1px solid var(--border)',
        fontFamily: 'Cairo, system-ui',
        fontSize: 12,
        fontWeight: 700,
        color: 'var(--text-primary)',
        display: 'flex',
        gap: 8,
        alignItems: 'center',
        direction: 'rtl',
        flexWrap: 'nowrap',
        minWidth: 0,
        maxWidth: '100%',
        overflowX: 'auto',
        scrollbarWidth: 'thin',
      }}>
        {items.map(item => {
          const isChecked = selectedStatuses.has(item.key);
          return (
            <label
              key={item.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                flexShrink: 0,
                whiteSpace: 'nowrap',
                gap: 6,
                cursor: 'pointer',
                userSelect: 'none',
                padding: '4px 10px',
                borderRadius: '8px',
                border: `1.5px solid ${isChecked ? item.color : '#e2e8f0'}`,
                background: isChecked ? `${item.color}12` : '#f8fafc',
                color: isChecked ? item.color : '#64748b',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
              }}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggleStatusFilter(item.key)}
                style={{
                  accentColor: item.color,
                  width: 14,
                  height: 14,
                  cursor: 'pointer',
                  margin: 0,
                }}
              />
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {item.icon}
                <span>{item.label}</span>
                <span style={{
                  background: isChecked ? item.color : '#cbd5e1',
                  color: 'white',
                  padding: '1px 6px',
                  borderRadius: '10px',
                  fontSize: 10.5,
                  fontWeight: 800,
                  lineHeight: 1,
                }}>
                  {item.count}
                </span>
              </span>
            </label>
          );
        })}

        <div style={{ display: 'flex', gap: 4, marginRight: 'auto', borderRight: '1px solid #e2e8f0', paddingRight: 8, flexShrink: 0 }}>
          <button
            type="button"
            onClick={selectAllStatuses}
            style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
            title="تحديد كافة الحالات"
          >
            الكل
          </button>
          <span style={{ color: '#cbd5e1', fontSize: 11 }}>|</span>
          <button
            type="button"
            onClick={deselectAllStatuses}
            style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
            title="إلغاء تحديد الكل"
          >
            إلغاء
          </button>
        </div>
      </div>
    );
  };

  if (fullscreen) {
    return (
      <div className="tracking-fullscreen" style={{ width: '100vw', height: '100dvh', position: 'relative', margin: 0, padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'row-reverse' }}>
        {/* local stylesheet for the morphing menu button */}
        <style>{`
          .menu-btn {
            width: 44px;
            height: 44px;
            border-radius: 50%;
            background: white;
            border: 1px solid var(--border);
            box-shadow: 0 4px 12px rgba(0,0,0,0.1);
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            cursor: pointer;
            transition: all 0.3s ease;
            outline: none;
            gap: 5px;
            position: relative;
            z-index: 1100;
            flex-shrink: 0;
          }
          .menu-btn:hover {
            box-shadow: 0 6px 16px rgba(92, 115, 255, 0.15);
            border-color: var(--primary);
          }
          .menu-btn span {
            display: block;
            width: 18px;
            height: 2px;
            background-color: var(--primary);
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            transform-origin: center;
          }
          .menu-btn.open span:nth-child(1) {
            transform: translateY(7px) rotate(45deg);
          }
          .menu-btn.open span:nth-child(2) {
            opacity: 0;
            transform: scale(0);
          }
          .menu-btn.open span:nth-child(3) {
            transform: translateY(-7px) rotate(-45deg);
          }
          .tracking-fullscreen .tracking-toolbar {
            position: absolute;
            top: 16px;
            right: 16px;
            left: 68px;
            z-index: 1200;
            display: flex;
            align-items: center;
            justify-content: flex-start;
            gap: 8px;
            min-width: 0;
            pointer-events: none;
          }
          .tracking-fullscreen .tracking-toolbar > * { pointer-events: auto; }
          .tracking-fullscreen .tracking-toolbar .tracking-status-filters { flex: 0 1 auto; }
          .tracking-fullscreen .tracking-settings-panel {
            position: absolute;
            top: 76px;
            right: 16px;
            z-index: 1250;
            box-sizing: border-box;
            width: min(360px, calc(100% - 32px));
            max-height: calc(100dvh - 92px);
            overflow-y: auto;
            overscroll-behavior: contain;
          }
          @media (max-width: 1050px) {
            .tracking-fullscreen .tracking-toolbar { flex-wrap: wrap; }
            .tracking-fullscreen .tracking-toolbar .tracking-status-filters { order: 4; flex: 1 0 100%; }
            .tracking-fullscreen .tracking-settings-panel { top: 128px; max-height: calc(100dvh - 144px); }
          }
          @media (max-width: 600px) {
            .tracking-fullscreen .tracking-toolbar { top: 10px; right: 10px; left: 56px; gap: 6px; }
            .tracking-fullscreen .tracking-toolbar .menu-btn,
            .tracking-fullscreen .tracking-settings-toggle,
            .tracking-fullscreen .tracking-refresh { width: 40px; height: 40px; padding: 0; justify-content: center; }
            .tracking-fullscreen .tracking-refresh-label { display: none; }
            .tracking-fullscreen .tracking-settings-panel {
              top: 112px;
              right: 10px;
              width: min(360px, calc(100% - 20px));
              max-height: calc(100dvh - 122px);
            }
          }
        `}</style>

        {/* Map Container */}
        <div style={{ flex: 1, minWidth: 0, height: '100%', position: 'relative' }}>
          <div ref={mapContainerRef} style={{ width: '100%', height: '100%', position: 'absolute', inset: 0 }} />

          {/* Floating Controls Row (ALWAYS VISIBLE) */}
          <div className="tracking-toolbar">
            {/* Toggle Sidebar Button */}
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className={`menu-btn ${sidebarOpen ? 'open' : ''}`}
              title={sidebarOpen ? "إغلاق قائمة السائقين" : "فتح قائمة السائقين"}
            >
              <span></span>
              <span></span>
              <span></span>
            </button>

            {/* Checkbox Filters Bar */}
            {renderStatusCheckboxes()}

            {/* Settings Button */}
            <button
              type="button"
              className="tracking-settings-toggle"
              onClick={() => setSettingsPanelOpen(p => !p)}
              title="إعدادات الخريطة"
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: settingsPanelOpen ? 'var(--primary)' : 'white',
                border: `1.5px solid ${settingsPanelOpen ? 'var(--primary)' : 'var(--border)'}`,
                boxShadow: settingsPanelOpen ? '0 4px 16px rgba(92,115,255,0.35)' : '0 4px 12px rgba(0,0,0,0.1)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer',
                color: settingsPanelOpen ? 'white' : 'var(--primary)',
                transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                flexShrink: 0,
              }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
                style={{ transform: settingsPanelOpen ? 'rotate(60deg)' : 'rotate(0deg)', transition: 'transform 0.35s cubic-bezier(0.4,0,0.2,1)' }}>
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>

            {/* Refresh Button */}
            <button
              className="btn btn-primary tracking-refresh"
              onClick={loadDrivers}
              style={{
                padding: '10px 18px',
                borderRadius: 'var(--radius-sm)',
                boxShadow: '0 4px 12px rgba(92, 115, 255, 0.2)',
                fontSize: '13.5px',
                fontWeight: 700,
                gap: 8,
                display: 'inline-flex',
                alignItems: 'center'
              }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
              <span className="tracking-refresh-label">تحديث مواقع السائقين</span>
            </button>
          </div>

          {/* Map Settings Panel */}
          {settingsPanelOpen && (
            <div className="tracking-settings-panel" style={{
              background: 'white',
              borderRadius: 16,
              boxShadow: '0 20px 60px rgba(0,0,0,0.2), 0 4px 16px rgba(0,0,0,0.1)',
              border: '1px solid #e2e8f0',
              padding: '20px',
              direction: 'rtl',
              fontFamily: 'Cairo, system-ui',
              animation: 'settingsFadeIn 0.2s cubic-bezier(0.4,0,0.2,1)',
            }}>
              <style>{`
                @keyframes settingsFadeIn {
                  from { opacity: 0; transform: translateY(-10px) scale(0.97); }
                  to   { opacity: 1; transform: translateY(0)   scale(1);    }
                }
                .map-theme-btn {
                  display: flex; align-items: center; gap: 8px;
                  padding: 8px 12px; border-radius: 10px;
                  border: 1.5px solid #e2e8f0; background: #f8fafc;
                  cursor: pointer; font-family: Cairo, system-ui;
                  font-size: 12.5px; font-weight: 600; color: #334155;
                  transition: all 0.18s; width: 100%; text-align: right;
                }
                .map-theme-btn.active {
                  border-color: var(--primary);
                  background: var(--primary-bg);
                  color: var(--primary);
                }
                .map-theme-btn:hover:not(.active) {
                  border-color: #94a3b8;
                  background: #f1f5f9;
                }
                .settings-section-title {
                  font-size: 11px; font-weight: 800; color: #94a3b8;
                  text-transform: uppercase; letter-spacing: 0.5px;
                  margin: 0 0 8px 0;
                }
                .settings-toggle {
                  width: 40px; height: 22px; border-radius: 11px;
                  border: none; cursor: pointer;
                  position: relative; transition: background 0.25s;
                  flex-shrink: 0;
                }
                .settings-toggle::after {
                  content: '';
                  position: absolute; top: 3px;
                  width: 16px; height: 16px; border-radius: 50%;
                  background: white; transition: left 0.25s;
                }
              `}</style>

              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#1e293b' }}>إعدادات الخريطة</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsPanelOpen(false)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', display: 'flex', padding: 4 }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>

              {/* Section 1: Map Theme */}
              <div style={{ marginBottom: 18 }}>
                <p className="settings-section-title">ثيم الخريطة</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {MAP_THEMES.map(theme => (
                    <button
                      key={theme.id}
                      type="button"
                      className={`map-theme-btn ${activeTheme === theme.id ? 'active' : ''}`}
                      onClick={() => switchMapTheme(theme.id)}
                    >
                      <span style={{ fontSize: 16 }}>{theme.icon}</span>
                      <span>{theme.label}</span>
                      {activeTheme === theme.id && (
                        <svg style={{ marginRight: 'auto' }} xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Section 2: Map Opacity */}
              <div style={{ marginBottom: 18, paddingTop: 14, borderTop: '1px solid #f1f5f9' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <p className="settings-section-title" style={{ margin: 0 }}>شفافية الخريطة</p>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'var(--primary-bg)', padding: '2px 8px', borderRadius: 6 }}>{Math.round(mapOpacity * 100)}%</span>
                </div>
                <input
                  type="range" min="0.2" max="1" step="0.05"
                  value={mapOpacity}
                  onChange={e => {
                    const val = parseFloat(e.target.value);
                    setMapOpacity(val);
                    if (tileLayerRef.current) tileLayerRef.current.setOpacity(val);
                  }}
                  style={{ width: '100%', accentColor: 'var(--primary)', cursor: 'pointer' }}
                />
              </div>

              {/* Section 3: Toggle Options */}
              <div style={{ marginBottom: 18, paddingTop: 14, borderTop: '1px solid #f1f5f9' }}>
                <p className="settings-section-title">خيارات العرض</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>

                  {/* Show driver labels */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>إظهار اسم الكابتن</span>
                    <button
                      type="button"
                      className="settings-toggle"
                      onClick={() => setShowLabels(p => !p)}
                      style={{ background: showLabels ? 'var(--primary)' : '#cbd5e1' }}
                      title={showLabels ? 'إخفاء الأسماء' : 'إظهار الأسماء'}
                    >
                      <span style={{ position: 'absolute', top: 3, left: showLabels ? 20 : 3, width: 16, height: 16, borderRadius: '50%', background: 'white', transition: 'left 0.25s' }} />
                    </button>
                  </div>

                  {/* Auto-refresh toggle */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>التحديث التلقائي</span>
                    <button
                      type="button"
                      className="settings-toggle"
                      onClick={() => setAutoRefresh(p => !p)}
                      style={{ background: autoRefresh ? '#10b981' : '#cbd5e1' }}
                    >
                      <span style={{ position: 'absolute', top: 3, left: autoRefresh ? 20 : 3, width: 16, height: 16, borderRadius: '50%', background: 'white', transition: 'left 0.25s' }} />
                    </button>
                  </div>

                  {/* Refresh interval */}
                  {autoRefresh && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>كل {refreshInterval} ثانية</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {[10, 15, 30, 60].map(sec => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setRefreshInterval(sec)}
                            style={{
                              padding: '3px 9px',
                              borderRadius: 6,
                              border: `1.5px solid ${refreshInterval === sec ? 'var(--primary)' : '#e2e8f0'}`,
                              background: refreshInterval === sec ? 'var(--primary-bg)' : '#f8fafc',
                              color: refreshInterval === sec ? 'var(--primary)' : '#64748b',
                              fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                              fontFamily: 'Cairo',
                            }}
                          >{sec}s</button>
                        ))}
                      </div>
                    </div>
                  )}

                </div>
              </div>

              {/* Section 4: Marker Size */}
              <div style={{ paddingTop: 14, borderTop: '1px solid #f1f5f9' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <p className="settings-section-title" style={{ margin: 0 }}>حجم علامة السائق</p>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'var(--primary-bg)', padding: '2px 8px', borderRadius: 6 }}>{markerSize}px</span>
                </div>
                <input
                  type="range" min="28" max="60" step="2"
                  value={markerSize}
                  onChange={e => setMarkerSize(parseInt(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--primary)', cursor: 'pointer' }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#94a3b8', marginTop: 2 }}>
                  <span>صغير</span><span>متوسط</span><span>كبير</span>
                </div>
              </div>

              {/* Reset */}
              <button
                type="button"
                onClick={() => {
                  setActiveTheme('osm');
                  switchMapTheme('osm');
                  setMapOpacity(1);
                  if (tileLayerRef.current) tileLayerRef.current.setOpacity(1);
                  setAutoRefresh(true);
                  setRefreshInterval(15);
                  setShowLabels(true);
                  setMarkerSize(42);
                }}
                style={{
                  marginTop: 14, width: '100%',
                  padding: '8px', borderRadius: 10,
                  border: '1.5px solid #fca5a5',
                  background: '#fff1f2', color: '#ef4444',
                  fontSize: 12.5, fontWeight: 700,
                  cursor: 'pointer', fontFamily: 'Cairo',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
                إعادة الضبط الافتراضي
              </button>
            </div>
          )}

        </div>

        {/* Sidebar panel (slides from right) */}
        <div
          style={{
            width: sidebarOpen ? '340px' : '0px',
            opacity: sidebarOpen ? 1 : 0,
            overflow: 'hidden',
            height: '100%',
            backgroundColor: 'white',
            boxShadow: sidebarOpen ? '-4px 0 20px rgba(0,0,0,0.15)' : 'none',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 1001,
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            position: 'relative',
            flexShrink: 0
          }}
        >
          {/* Header */}
          <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', margin: 0, fontFamily: 'Cairo' }}>تتبع السائقين</h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 0 0' }}>{drivers.length} سائق مرصود</p>
            </div>
          </div>

          {/* Search box inside Sidebar */}
          <div style={{ padding: '16px 20px 12px 20px', flexShrink: 0 }}>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="text"
                placeholder="ابحث باسم السائق أو الهاتف..."
                className="form-input"
                value={fullscreenSearch}
                onChange={e => setFullscreenSearch(e.target.value)}
                style={{ paddingRight: 36, paddingLeft: 12, height: 40, fontSize: 13, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', width: '100%' }}
              />
            </div>
          </div>

          {/* Drivers List */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px 20px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredDrivers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)', fontSize: 13, fontFamily: 'Cairo' }}>
                لا يوجد سائقون مطبقون للبحث
              </div>
            ) : (
              filteredDrivers.map(d => {
                const isSelected = selectedDriver?.id === d.id;
                const effStatus = getDriverEffectiveStatus(d);
                const statusColor = statusColors[effStatus] || '#ef4444';
                return (
                  <div
                    key={d.id}
                    onClick={() => focusDriver(d)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: isSelected ? 'var(--primary-bg)' : '#f8fafc',
                      border: isSelected ? '1.5px solid var(--primary)' : '1.5px solid transparent',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, width: '100%' }}>
                      {/* Avatar with Photo */}
                      <div style={{
                        width: 36, height: 36, borderRadius: '50%',
                        background: '#e2e8f0',
                        border: `2px solid ${statusColor}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: 'var(--text-primary)', fontWeight: 800, fontSize: 13,
                        flexShrink: 0,
                        position: 'relative',
                        overflow: 'hidden'
                      }}>
                        {d.photo ? (
                          <img
                            src={`${BACKEND_BASE_URL}${d.photo}`}
                            alt={d.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          d.name?.charAt(0)
                        )}
                        <span style={{
                          position: 'absolute', bottom: -1, right: -1,
                          width: 9, height: 9, borderRadius: '50%',
                          background: statusColor,
                          border: '1.5px solid white',
                          zIndex: 2,
                        }} />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'Cairo' }}>{d.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'Plus Jakarta Sans', direction: 'ltr', textAlign: 'right' }}>{d.phone}</div>
                      </div>

                      {/* WhatsApp Contact Button */}
                      <button
                        type="button"
                        onClick={(e) => openWhatsApp(d.phone, e)}
                        title="محادثة الكابتن عبر الواتساب"
                        style={{
                          background: '#25D366',
                          border: 'none',
                          borderRadius: '50%',
                          width: 32,
                          height: 32,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          color: 'white',
                          flexShrink: 0,
                          boxShadow: '0 2px 6px rgba(37, 211, 102, 0.3)',
                          transition: 'all 0.2s ease',
                          outline: 'none',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.1)')}
                        onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* ─── Page Header ─── */}
      <div className="page-header">
        <h1>تتبع السائقين</h1>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            className="btn btn-ghost"
            onClick={() => window.open('/tracking-fullscreen', '_blank')}
            style={{
              padding: '8px 16px',
              fontSize: '13.5px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border)',
              backgroundColor: 'white',
              color: 'var(--text-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 600,
              boxShadow: 'var(--shadow-sm)'
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3" />
            </svg>
            عرض بملء الشاشة
          </button>
          <button
            className="btn btn-primary"
            onClick={loadDrivers}
            style={{
              padding: '8px 16px',
              fontSize: '13.5px',
              borderRadius: 'var(--radius-sm)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 700
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
            </svg>
            تحديث المواقع
          </button>
        </div>
      </div>

      {/* ─── Stats Grid ─── */}
      <div className="stats-grid">
        {/* متاح */}
        <div className="stat-card">
          <div className="stat-icon success">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          </div>
          <div className="stat-info">
            <h3>{available.length}</h3>
            <p>متاح للعمل (أونلاين)</p>
          </div>
        </div>

        {/* في مهمة */}
        <div className="stat-card">
          <div className="stat-icon warning">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div className="stat-info">
            <h3>{onDelivery.length}</h3>
            <p>في مهمة توصيل</p>
          </div>
        </div>

        {/* سويتش مطفأ */}
        <div className="stat-card">
          <div className="stat-icon danger">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
            </svg>
          </div>
          <div className="stat-info">
            <h3>{offline.length}</h3>
            <p>سويتش مطفأ (أوفلاين)</p>
          </div>
        </div>

        {/* موقوف / معطل */}
        <div className="stat-card">
          <div className="stat-icon primary">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="15" y1="9" x2="9" y2="15" />
              <line x1="9" y1="9" x2="15" y2="15" />
            </svg>
          </div>
          <div className="stat-info">
            <h3>{suspended.length}</h3>
            <p>حساب موقوف / معطل</p>
          </div>
        </div>
      </div>

      {/* ─── Map + Driver List ─── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* خريطة */}
        <div className="card" style={{ padding: 0, overflow: 'hidden', position: 'relative' }}>
          {/* Legend Checkboxes Bar */}
          <div style={{
            position: 'absolute', top: 16, right: 16, zIndex: 999,
          }}>
            {renderStatusCheckboxes()}
          </div>
          <div ref={mapContainerRef} style={{ width: '100%', height: 460 }} />
        </div>

        {/* قائمة السائقين */}
        <div className="card" style={{ padding: 0 }}>
          <div className="card-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', margin: 0 }}>
            <div>
              <div className="card-title">قائمة السائقين</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{drivers.length} سائق مرصود</div>
            </div>
          </div>

          <div style={{ padding: '12px' }}>
            {filteredDrivers.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon" style={{ paddingTop: 30 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 24 24"
                    fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="5.5" cy="17.5" r="3.5" />
                    <circle cx="18.5" cy="17.5" r="3.5" />
                    <path d="M5.5 17.5 L9 10 L14 10 L18.5 17.5" />
                    <path d="M9 10 L12 5 L15 5" />
                    <path d="M15 5 L18 5 L18.5 8" />
                    <line x1="9" y1="10" x2="14" y2="10" />
                  </svg>
                </div>
                <div className="empty-state-text">لا يوجد سائقون مطبقون للبحث والفلاتر الحالية</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
                {filteredDrivers.map(driver => {
                  const effStatus = getDriverEffectiveStatus(driver);
                  const badgeColor = statusColors[effStatus] || '#ef4444';
                  return (
                    <div
                      key={driver.id}
                      onClick={() => focusDriver(driver)}
                      className="driver-card"
                      style={{
                        border: selectedDriver?.id === driver.id
                          ? '2px solid var(--primary)'
                          : '1px solid var(--border)',
                        background: selectedDriver?.id === driver.id
                          ? 'var(--primary-bg)'
                          : 'transparent',
                        cursor: 'pointer',
                        display: 'grid',
                        gridTemplateColumns: '40px minmax(0, 1fr)',
                        gridTemplateRows: 'auto auto',
                        alignItems: 'center',
                        columnGap: 12,
                        rowGap: 8,
                        padding: '12px 14px',
                      }}
                    >
                      {/* Avatar with Photo */}
                      <div style={{
                        width: 40, height: 40, borderRadius: '50%',
                        background: '#e2e8f0',
                        border: `2px solid ${badgeColor}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: 'var(--text-primary)', fontWeight: 800, fontSize: 14,
                        flexShrink: 0,
                        gridRow: '1 / span 2',
                        position: 'relative',
                        overflow: 'hidden'
                      }}>
                        {driver.photo ? (
                          <img
                            src={`${BACKEND_BASE_URL}${driver.photo}`}
                            alt={driver.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          driver.name?.charAt(0)
                        )}
                        <span style={{
                          position: 'absolute', bottom: -1, right: -1,
                          width: 10, height: 10, borderRadius: '50%',
                          background: badgeColor,
                          border: '1.5px solid white',
                          zIndex: 2,
                        }} />
                      </div>

                      <div className="driver-info" style={{ gridColumn: 2, gridRow: 1, minWidth: 0 }}>
                        <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, fontFamily: 'Cairo' }}>{driver.name}</h4>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, minWidth: 0 }}>
                          <p style={{ direction: 'ltr', textAlign: 'right', margin: 0, minWidth: 0, whiteSpace: 'nowrap' }}>{driver.phone}</p>
                          <button
                            type="button"
                            onClick={(e) => openWhatsApp(driver.phone, e)}
                            title="محادثة الكابتن عبر الواتساب"
                            aria-label={`محادثة ${driver.name} عبر واتساب`}
                            style={{
                              background: '#25D366',
                              border: 'none',
                              borderRadius: '50%',
                              width: 28,
                              minWidth: 28,
                              height: 28,
                              padding: 0,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              cursor: 'pointer',
                              color: 'white',
                              boxShadow: '0 2px 4px rgba(37, 211, 102, 0.3)',
                              outline: 'none',
                            }}
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
                            </svg>
                          </button>
                        </div>
                        {driver.locationUpdatedAt && (
                          <p style={{ marginTop: 2, fontSize: 11 }}>
                            آخر تحديث: {new Date(driver.locationUpdatedAt).toLocaleTimeString('ar-IQ')}
                          </p>
                        )}
                      </div>
                      <span
                        style={{
                          gridColumn: 2,
                          gridRow: 2,
                          justifySelf: 'end',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 700,
                          background: `${badgeColor}20`,
                          color: badgeColor,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {statusLabels[effStatus] || 'سويتش مطفأ'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
