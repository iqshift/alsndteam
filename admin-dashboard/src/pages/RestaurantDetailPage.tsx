import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { restaurantsAPI, zonesAPI } from '../services/api';
import { MapPinIcon, MapIcon, EditIcon, TrashIcon, StoreIcon, RefreshIcon, FolderIcon, CalendarIcon, TruckIcon, CheckCircleIcon, XCircleIcon, PackageIcon, GiftIcon, InfoIcon } from '../components/common/Icons';

/* ─── Status config ─── */
const statusConfig: Record<string, { label: string; cls: string }> = {
  searching_driver:     { label: 'بحث عن سائق',    cls: 'badge-warning' },
  assigned:             { label: 'تم التعيين',      cls: 'badge-info'    },
  arrived_at_restaurant:{ label: 'وصل للمطعم',     cls: 'badge-purple'  },
  heading_to_customer:  { label: 'في الطريق',       cls: 'badge-info'    },
  delivered:            { label: 'تم التوصيل',      cls: 'badge-success' },
  cancelled:            { label: 'ملغي',             cls: 'badge-danger'  },
  no_drivers_available: { label: 'لا يوجد سائقون', cls: 'badge-warning' },
};

/* ─── Date range presets ─── */
function getRange(preset: string): { from: string; to: string } {
  const now  = new Date();
  const pad  = (n: number) => String(n).padStart(2, '0');
  const fmt  = (d: Date)   => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const today = fmt(now);

  switch (preset) {
    case 'today': {
      return { from: today, to: today };
    }
    case 'week': {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      return { from: fmt(start), to: today };
    }
    case 'month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: fmt(start), to: today };
    }
    case 'all':
    default:
      return { from: '', to: '' };
  }
}

export default function RestaurantDetailPage() {
  const { id }    = useParams<{ id: string }>();
  const navigate  = useNavigate();

  // حساب تاريخ اليوم كقيمة افتراضية
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  })();

  const [restaurant, setRestaurant] = useState<any>(null);
  const [orders,     setOrders]     = useState<any[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [preset,     setPreset]     = useState('today');     // ← اليوم افتراضياً
  const [fromDate,   setFromDate]   = useState(todayStr);
  const [toDate,     setToDate]     = useState(todayStr);
  const [exporting,  setExporting]  = useState(false);

  /* ─── Custom Zone Prices & Order Modals State ─── */
  const [viewMode,            setViewMode]            = useState<'orders' | 'zones'>('orders');
  const [viewOrder,           setViewOrder]           = useState<any | null>(null);
  const [viewDriver,          setViewDriver]          = useState<any | null>(null);
  const [customPrices,        setCustomPrices]        = useState<any[]>([]);
  const [parentZonesMap,      setParentZonesMap]      = useState<Record<string, string>>({});
  const [allZones,            setAllZones]            = useState<any[]>([]);
  const [expandedZones,       setExpandedZones]       = useState<Record<string, boolean>>({});
  const [loadingPrices,       setLoadingPrices]       = useState<boolean>(false);
  const [priceSearch,         setPriceSearch]         = useState<string>('');
  const [editingZoneId,       setEditingZoneId]       = useState<string | null>(null);
  const [editDeliveryPrice,   setEditDeliveryPrice]   = useState<number>(0);
  const [editDriverDeduction, setEditDriverDeduction] = useState<number>(0);
  const [savingPrice,         setSavingPrice]         = useState<boolean>(false);
  const [resettingPrices,     setResettingPrices]     = useState<boolean>(false);

  const toggleExpandZone = (zoneId: string) => {
    setExpandedZones(prev => ({ ...prev, [zoneId]: !prev[zoneId] }));
  };

  /* ─── Fetch Custom Zone Prices & Parent Zones Map ─── */
  const loadCustomPrices = useCallback(async () => {
    if (!id) return;
    setLoadingPrices(true);
    try {
      const [pricesRes, zonesRes] = await Promise.all([
        restaurantsAPI.getCustomZonePrices(id).catch(() => ({ data: [] })),
        zonesAPI.getAll().catch(() => ({ data: [] })),
      ]);
      const pData = Array.isArray(pricesRes.data) ? pricesRes.data : [];
      const zData = Array.isArray(zonesRes.data) ? zonesRes.data : [];

      const zMap: Record<string, string> = {};
      const initExpanded: Record<string, boolean> = {};

      zData.forEach((z: any) => {
        if (z.id && z.name) zMap[z.id] = z.name;
        if (z.isGroup || !z.parentId) initExpanded[z.id] = true;
      });

      setParentZonesMap(zMap);
      setAllZones(zData);
      setExpandedZones(initExpanded);
      setCustomPrices(pData);
    } catch (err) {
      console.error('Failed to load custom zone prices', err);
    } finally {
      setLoadingPrices(false);
    }
  }, [id]);

  useEffect(() => {
    if (viewMode === 'zones') {
      loadCustomPrices();
    }
  }, [viewMode, loadCustomPrices]);

  const handleSaveCustomPrice = async (deliveryZoneId: string) => {
    if (!id) return;
    setSavingPrice(true);
    try {
      const existing = customPrices.find((p) => p.deliveryZoneId === deliveryZoneId);
      await restaurantsAPI.upsertCustomZonePrice(id, {
        deliveryZoneId,
        deliveryPrice: editDeliveryPrice,
        driverDeduction: editDriverDeduction,
        isDriverDeductionOverridden: true,
        isFreeDelivery: existing ? existing.isFreeDelivery : false,
      });
      setEditingZoneId(null);
      await loadCustomPrices();
    } catch (err) {
      alert('حدث خطأ أثناء حفظ السعر المخصص');
    } finally {
      setSavingPrice(false);
    }
  };

  const handleToggleFreeDelivery = async (deliveryZoneId: string, isFreeDelivery: boolean) => {
    if (!id) return;
    try {
      const existing = customPrices.find((p) => p.deliveryZoneId === deliveryZoneId);
      const deliveryPrice = existing ? Number(existing.deliveryPrice) : 0;
      const driverDeduction = existing ? Number(existing.driverDeduction) : 500;
      const isDriverDeductionOverridden = existing ? existing.isDriverDeductionOverridden : false;

      setCustomPrices((prev) =>
        prev.map((p) => (p.deliveryZoneId === deliveryZoneId ? { ...p, isFreeDelivery } : p))
      );

      await restaurantsAPI.upsertCustomZonePrice(id, {
        deliveryZoneId,
        deliveryPrice,
        driverDeduction,
        isDriverDeductionOverridden,
        isFreeDelivery,
      });
    } catch (err) {
      console.error(err);
      await loadCustomPrices();
    }
  };

  const handleResetFromTemplate = async () => {
    if (!id) return;
    if (!window.confirm('هل أنت تأكد من استعادة القالب الرئيسي؟ سيتم إعادة تعيين جميع الأسعار المخصصة للمطعم لتطابق القالب الأساسي.')) return;
    setResettingPrices(true);
    try {
      await restaurantsAPI.importCustomZonePrices(id);
      await loadCustomPrices();
      alert('تم إعادة استيراد القالب الرئيسي للمطعم بنجاح');
    } catch (err) {
      alert('حدث خطأ أثناء إعادة الاستيراد');
    } finally {
      setResettingPrices(false);
    }
  };

  const filteredPrices = customPrices.filter(p => {
    if (!priceSearch.trim()) return true;
    const name = p.deliveryZone?.name || '';
    return name.toLowerCase().includes(priceSearch.toLowerCase().trim());
  });

  /* ─── Fetch ─── */
  const load = useCallback(async (from?: string, to?: string) => {
    if (!id) return;
    setLoading(true);
    try {
      const params: any = {};
      if (from) params.from = from;
      if (to)   params.to   = to;

      const [restRes, ordersRes] = await Promise.all([
        restaurantsAPI.getById(id).catch(() => ({ data: null })),
        restaurantsAPI.getOrders(id, params).catch(() => ({ data: [] })),
      ]);
      setRestaurant(restRes.data);
      setOrders(Array.isArray(ordersRes.data) ? ordersRes.data : []);
    } finally {
      setLoading(false);
    }
  }, [id]);

  // تحميل بيانات اليوم افتراضياً عند فتح الصفحة
  useEffect(() => { load(todayStr, todayStr); }, [load]);

  /* ─── Apply preset ─── */
  const applyPreset = (p: string) => {
    setPreset(p);
    if (p === 'custom') return;          // let user pick dates
    const { from, to } = getRange(p);
    setFromDate(from);
    setToDate(to);
    load(from || undefined, to || undefined);
  };

  const applyCustom = () => {
    load(fromDate || undefined, toDate || undefined);
  };

  /* ─── Stats ─── */
  const total     = orders.length;
  const delivered = orders.filter(o => o.status === 'delivered').length;
  const cancelled = orders.filter(o => o.status === 'cancelled').length;
  const revenue   = orders
    .filter(o => o.status === 'delivered')
    .reduce((s, o) => s + (parseFloat(o.orderValue || 0)), 0);

  /* ─── PDF Export ─── */
  const exportPDF = () => {
    setExporting(true);
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = 'none';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) return;

      const dateStr = new Date().toLocaleDateString('ar-IQ');
      const timeStr = new Date().toLocaleTimeString('ar-IQ');

      const statusLabels: Record<string, string> = {
        searching_driver: 'بحث عن سائق',
        assigned: 'تم التعيين',
        arrived_at_restaurant: 'وصل للمطعم',
        heading_to_customer: 'في الطريق',
        delivered: 'تم التوصيل',
        cancelled: 'ملغي',
        no_drivers_available: 'لا يوجد سائقون',
      };

      const tableRowsHTML = orders.map(o => {
        const oDate = new Date(o.createdAt);
        const amount = parseFloat(o.orderValue || 0);
        return `
          <tr>
            <td>#${parseInt(String(o.id).replace(/-/g, '').slice(0, 8), 16)}</td>
            <td>${oDate.toLocaleDateString('ar-IQ')}</td>
            <td style="direction: ltr; text-align: center;">${oDate.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}</td>
            <td style="direction: ltr;">${o.customerPhone || '-'}</td>
            <td>${o.zone?.name || '-'}</td>
            <td><strong>${amount.toLocaleString('en-US')} د.ع</strong></td>
            <td>${statusLabels[o.status] || o.status}</td>
          </tr>
        `;
      }).join('');

      const periodLabel = (() => {
        if (preset === 'today') return 'اليوم';
        if (preset === 'week') return 'هذا الأسبوع';
        if (preset === 'month') return 'هذا الشهر';
        if (preset === 'custom') return `الفترة مخصص من: ${fromDate} إلى: ${toDate}`;
        return 'الكل';
      })();

      const htmlContent = `
        <!DOCTYPE html>
        <html dir="rtl" lang="ar">
        <head>
          <meta charset="UTF-8">
          <title>تقرير مبيعات مطعم ${restaurant?.name || ''}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
            }
            body {
              font-family: 'Cairo', sans-serif;
              color: #1e293b;
              padding: 40px;
              background: #fff;
              line-height: 1.5;
            }
            header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 2px solid #e2e8f0;
              padding-bottom: 20px;
              margin-bottom: 24px;
            }
            .title {
              font-size: 24px;
              font-weight: 800;
              color: #5c73ff;
            }
            .meta {
              text-align: left;
              font-size: 13px;
              color: #64748b;
            }
            .restaurant-box {
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 12px;
              padding: 16px 20px;
              margin-bottom: 24px;
            }
            .restaurant-name {
              font-size: 18px;
              font-weight: 700;
              color: #1e293b;
              margin-bottom: 4px;
            }
            .stats-grid {
              display: grid;
              grid-template-columns: repeat(4, 1fr);
              gap: 16px;
              margin-bottom: 28px;
            }
            .stat-card {
              border: 1px solid #e2e8f0;
              border-radius: 12px;
              padding: 16px;
              text-align: center;
            }
            .stat-card h3 {
              font-size: 20px;
              font-weight: 800;
              color: #1e293b;
              margin-bottom: 4px;
            }
            .stat-card p {
              font-size: 12px;
              color: #64748b;
            }
            .table-title {
              font-size: 16px;
              font-weight: 700;
              margin-bottom: 12px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 20px;
            }
            th, td {
              border: 1px solid #e2e8f0;
              padding: 10px 12px;
              font-size: 12px;
              text-align: right;
            }
            th {
              background: #f1f5f9;
              font-weight: 700;
              color: #475569;
            }
            tr:nth-child(even) {
              background: #f8fafc;
            }
            footer {
              margin-top: 40px;
              text-align: center;
              font-size: 11px;
              color: #94a3b8;
              border-top: 1px dashed #e2e8f0;
              padding-top: 20px;
            }
          </style>
        </head>
        <body>
          <header>
            <div>
              <div class="title">تقرير طلبات ومبيعات المطعم</div>
              <div style="font-size: 14px; font-weight: 600; color: #475569; margin-top: 4px;">فترة التقرير: ${periodLabel}</div>
            </div>
            <div class="meta">
              <div>تاريخ الطباعة: ${dateStr}</div>
              <div>وقت الطباعة: ${timeStr}</div>
            </div>
          </header>

          <div class="restaurant-box">
            <div class="restaurant-name">${restaurant?.name || ''}</div>
            <div style="font-size: 13px; color: #64748b;">رقم الهاتف: <span style="direction: ltr; display: inline-block;">${restaurant?.phone || ''}</span></div>
          </div>

          <div class="stats-grid">
            <div class="stat-card" style="border-top: 4px solid #5c73ff;">
              <h3>${total}</h3>
              <p>إجمالي الطلبات</p>
            </div>
            <div class="stat-card" style="border-top: 4px solid #10b981;">
              <h3>${delivered}</h3>
              <p>تم التوصيل</p>
            </div>
            <div class="stat-card" style="border-top: 4px solid #ef4444;">
              <h3>${cancelled}</h3>
              <p>ملغية</p>
            </div>
            <div class="stat-card" style="border-top: 4px solid #f59e0b;">
              <h3>${revenue.toLocaleString('en-US')} د.ع</h3>
              <p>الإيرادات الإجمالية</p>
            </div>
          </div>

          <div class="table-title">قائمة تفاصيل الطلبات</div>
          <table>
            <thead>
              <tr>
                <th>رقم الطلب</th>
                <th>التاريخ</th>
                <th>الوقت</th>
                <th>رقم العميل</th>
                <th>المنطقة</th>
                <th>قيمة الطلب</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              ${tableRowsHTML}
            </tbody>
          </table>

          <footer>
            هذا التقرير تم إنشاؤه تلقائياً بواسطة منصة إدارة التوصيل.
          </footer>
        </body>
        </html>
      `;

      doc.open();
      doc.write(htmlContent);
      doc.close();

      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          document.body.removeChild(iframe);
          setExporting(false);
        }, 1000);
      }, 500);

    } catch (err) {
      console.error(err);
      setExporting(false);
    }
  };

  /* ─── Render ─── */
  return (
    <div>
      {/* Page Header */}
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            className="btn btn-ghost"
            onClick={() => navigate('/restaurants')}
            style={{ padding: '8px 14px', fontSize: 13 }}
          >
            ← العودة للمطاعم
          </button>
          <h1 style={{ margin: 0 }}>
            {loading ? 'جاري التحميل...' : (restaurant?.name || 'تفاصيل المطعم')}
          </h1>
          {restaurant && (
            <span className={`badge ${restaurant.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
              {restaurant.status === 'active' ? 'نشط' : 'معلق'}
            </span>
          )}
        </div>
        <button
          className="btn btn-primary"
          onClick={exportPDF}
          disabled={exporting || orders.length === 0}
          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          تصدير PDF
        </button>
      </div>

      {/* Restaurant Info Card */}
      {restaurant && (
        <div className="card" style={{ marginBottom: 24, padding: '20px 28px' }}>
          <div style={{ display: 'flex', gap: 40, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{
                width: 56, height: 56, borderRadius: 16,
                background: 'var(--primary-gradient)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'white', fontSize: 22, fontWeight: 800, flexShrink: 0,
              }}>
                {restaurant.name?.charAt(0)}
              </div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>{restaurant.name}</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', direction: 'ltr', textAlign: 'right', marginTop: 2 }}>{restaurant.phone}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>تاريخ التسجيل</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {new Date(restaurant.createdAt).toLocaleDateString('ar-IQ')}
                </div>
              </div>
              {restaurant.zone && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>المنطقة</div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>{restaurant.zone.name}</div>
                </div>
              )}
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>نظام الفوترة</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {restaurant.billingMode === 'subscription' ? 'اشتراك شهري' : 'عمولة لكل طلب'}
                </div>
              </div>
              {restaurant.billingMode === 'subscription' && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>تاريخ انتهاء الاشتراك</div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                    {restaurant.subscriptionExpiresAt ? new Date(restaurant.subscriptionExpiresAt).toLocaleDateString('ar-IQ') : 'دائم'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Stats Grid */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-icon primary">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/>
              <path d="M16 10a4 4 0 0 1-8 0"/>
            </svg>
          </div>
          <div className="stat-info"><h3>{total}</h3><p>إجمالي الطلبات</p></div>
        </div>

        <div className="stat-card">
          <div className="stat-icon success">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
          </div>
          <div className="stat-info"><h3>{delivered}</h3><p>تم التوصيل</p></div>
        </div>

        <div className="stat-card">
          <div className="stat-icon danger">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
            </svg>
          </div>
          <div className="stat-info"><h3>{cancelled}</h3><p>ملغية</p></div>
        </div>

        <div className="stat-card">
          <div className="stat-icon warning">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
          </div>
          <div className="stat-info">
            <h3>{revenue.toLocaleString('en-US')}</h3>
            <p>الإيرادات (د.ع)</p>
          </div>
        </div>
      </div>

      {/* Filter Bar & View Selector */}
      <div className="card" style={{ marginBottom: 20, padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          
          {/* Dropdown Menu on the LEFT (Red Box Area in screenshot) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>عرض:</span>
            <select
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as 'orders' | 'zones')}
              className="form-control"
              style={{
                fontWeight: 700,
                fontSize: 14,
                borderRadius: 10,
                padding: '8px 16px',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                border: '1.5px solid #cbd5e1',
                background: 'var(--bg-card)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="orders">الطلبات</option>
              <option value="zones">مناطق التوصيل</option>
            </select>
          </div>

          {/* Right side controls depending on viewMode */}
          {viewMode === 'orders' ? (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginLeft: 4 }}>الفترة:</span>

              {[
                { key: 'all',    label: 'الكل' },
                { key: 'today',  label: 'اليوم' },
                { key: 'week',   label: 'هذا الأسبوع' },
                { key: 'month',  label: 'هذا الشهر' },
                { key: 'custom', label: 'مخصص' },
              ].map(p => (
                <button
                  key={p.key}
                  className={`btn btn-sm ${preset === p.key ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => applyPreset(p.key)}
                >
                  {p.label}
                </button>
              ))}

              {preset === 'custom' && (
                <>
                  <input
                    type="date"
                    className="form-input"
                    value={fromDate}
                    onChange={e => setFromDate(e.target.value)}
                    style={{ width: 140, padding: '6px 10px', fontSize: 13 }}
                  />
                  <span style={{ color: 'var(--text-muted)' }}>—</span>
                  <input
                    type="date"
                    className="form-input"
                    value={toDate}
                    onChange={e => setToDate(e.target.value)}
                    style={{ width: 140, padding: '6px 10px', fontSize: 13 }}
                  />
                  <button className="btn btn-primary btn-sm" onClick={applyCustom}>بحث</button>
                </>
              )}

              {total > 0 && (
                <span style={{ marginRight: 'auto', fontSize: 13, color: 'var(--text-muted)' }}>
                  {total} طلب في الفترة المحددة
                </span>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="form-input"
                placeholder="بحث برقم أو اسم الحي..."
                value={priceSearch}
                onChange={e => setPriceSearch(e.target.value)}
                style={{ width: 220, padding: '6px 12px', fontSize: 13 }}
              />
              <button
                className="btn btn-ghost btn-sm"
                onClick={handleResetFromTemplate}
                disabled={resettingPrices}
                style={{ color: '#d12363', borderColor: '#fbcfe8', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <RefreshIcon size={15} />
                <span>{resettingPrices ? 'جاري الاستيراد...' : 'إعادة استيراد القالب الرئيسي'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Bottom Section: Orders vs Delivery Zones */}
      {viewMode === 'zones' ? (() => {
        const parentGroups = allZones.filter(z => z.isGroup || (!z.parentId && allZones.some(c => c.parentId === z.id)));
        const searchLower  = priceSearch.trim().toLowerCase();

        const filteredPrices = customPrices.filter(p => {
          if (!searchLower) return true;
          const zName = (p.deliveryZone?.name || '').toLowerCase();
          const pName = p.deliveryZone?.parentId ? (parentZonesMap[p.deliveryZone.parentId] || '').toLowerCase() : '';
          return zName.includes(searchLower) || pName.includes(searchLower);
        });

        // Group filtered prices by parent group ID
        const groupedPrices = parentGroups.map(group => {
          const children = filteredPrices.filter(p => p.deliveryZone?.parentId === group.id);
          return { group, children };
        }).filter(g => g.children.length > 0 || (searchLower && g.group.name.toLowerCase().includes(searchLower)));

        // Standalone prices (without parent group)
        const standalonePrices = filteredPrices.filter(p => {
          const pId = p.deliveryZone?.parentId;
          return !pId || !parentGroups.some(g => g.id === pId);
        });

        return (
          <div className="table-container">
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-card)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <MapIcon size={20} style={{ color: 'var(--primary)' }} />
                  <span>أسعار التوصيل المخصصة للمطعم ({restaurant?.name || ''})</span>
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                  التعديلات تطبق حصرياً على هذا المطعم دون التأثير على القالب الرئيسي أو باقي المطاعم.
                </p>
              </div>
              <span className="badge badge-info" style={{ fontSize: 12, padding: '6px 12px', fontWeight: 800 }}>
                عدد الأحياء: {filteredPrices.length}
              </span>
            </div>

            <table className="table">
              <thead>
                <tr>
                  <th>اسم الحي</th>
                  <th>النوع</th>
                  <th>المنطقة الرئيسية</th>
                  <th>سعر التوصيل من {restaurant?.name || 'المطعم'}</th>
                  <th>استقطاع السائق</th>
                  <th style={{ textAlign: 'center' }}>توصيل مجاني (على المطعم)</th>
                  <th>الحالة</th>
                  <th style={{ width: 100 }}>الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {loadingPrices ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: 50, color: 'var(--text-muted)' }}>
                      جاري تحميل أسعار التوصيل المخصصة للمطعم...
                    </td>
                  </tr>
                ) : filteredPrices.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <div className="empty-state" style={{ padding: '40px 20px' }}>
                        <div className="empty-state-icon">
                          <MapIcon size={48} />
                        </div>
                        <div className="empty-state-text" style={{ fontSize: 16, fontWeight: 800, marginTop: 12 }}>
                          لا توجد أحياء توصيل تطابق البحث
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <>
                    {/* 1. صفوف المناطق الرئيسية والأحياء التابعة لها كـ شجرة */}
                    {groupedPrices.map(({ group, children }) => {
                      const isExpanded = expandedZones[group.id] !== false; // default expanded

                      return (
                        <React.Fragment key={group.id}>
                          {/* صف تجميع المنطقة الرئيسية */}
                          <tr style={{ background: 'var(--bg-light)', borderBottom: '1px solid var(--border-color)' }}>
                            <td colSpan={2} style={{ padding: '12px 16px', verticalAlign: 'middle' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <span
                                  onClick={() => toggleExpandZone(group.id)}
                                  style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', color: 'var(--text-secondary)' }}
                                >
                                  <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="3"
                                    style={{ transform: isExpanded ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s' }}
                                  >
                                    <polyline points="6 9 12 15 18 9" />
                                  </svg>
                                </span>
                                <FolderIcon size={18} style={{ color: 'var(--primary)' }} />
                                <span style={{ fontSize: 15, fontWeight: 900, color: 'var(--text-primary)' }}>{group.name}</span>
                                <span className="badge badge-primary" style={{ fontSize: 11, fontWeight: 800 }}>
                                  رئيسية (تضم أحياء)
                                </span>
                              </div>
                            </td>
                            <td style={{ color: 'var(--text-secondary)', fontSize: 13, fontWeight: 700 }}>
                              {group.name}
                            </td>
                            <td style={{ color: 'var(--text-muted)' }}>—</td>
                            <td style={{ color: 'var(--text-muted)' }}>—</td>
                            <td style={{ color: 'var(--text-muted)', textAlign: 'center' }}>—</td>
                            <td>
                              <span className="badge badge-success" style={{ fontSize: 11, fontWeight: 800 }}>
                                مفعل
                              </span>
                            </td>
                            <td>—</td>
                          </tr>

                          {/* الأحياء الفرعية داخل المنطقة الرئيسية */}
                          {isExpanded && children.map((p) => {
                            const isEditing = editingZoneId === p.deliveryZoneId;
                            const zoneName  = p.deliveryZone?.name || 'حي غير معروف';

                            return (
                              <tr key={p.deliveryZoneId} style={{ borderBottom: '1px solid var(--border-light)' }}>
                                {/* اسم الحي مفصول وبأيقونة هويته */}
                                <td style={{ paddingRight: 36 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <MapPinIcon size={15} style={{ color: 'var(--primary)' }} />
                                    <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>{zoneName}</span>
                                  </div>
                                </td>

                                {/* النوع */}
                                <td>
                                  <span className="badge badge-success" style={{ fontSize: 11, fontWeight: 800 }}>
                                    حي
                                  </span>
                                </td>

                                {/* المنطقة الرئيسية */}
                                <td style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>
                                  {group.name}
                                </td>

                                {/* سعر التوصيل من المطعم */}
                                <td>
                                  {isEditing ? (
                                    <input
                                      type="number"
                                      className="form-input"
                                      value={editDeliveryPrice}
                                      onChange={(e) => setEditDeliveryPrice(Number(e.target.value))}
                                      style={{ width: 110, padding: '4px 8px', fontWeight: 800, fontSize: 13 }}
                                    />
                                  ) : (
                                    <span style={{ fontSize: 14, fontWeight: 900, color: 'var(--primary)' }}>
                                      {Number(p.deliveryPrice).toLocaleString('en-US')} د.ع
                                    </span>
                                  )}
                                </td>

                                {/* استقطاع السائق */}
                                <td>
                                  {isEditing ? (
                                    <input
                                      type="number"
                                      className="form-input"
                                      value={editDriverDeduction}
                                      onChange={(e) => setEditDriverDeduction(Number(e.target.value))}
                                      style={{ width: 110, padding: '4px 8px', fontWeight: 800, fontSize: 13 }}
                                    />
                                  ) : (
                                    <span style={{ fontSize: 14, fontWeight: 900, color: '#10b981' }}>
                                      {Number(p.driverDeduction).toLocaleString('en-US')} د.ع
                                    </span>
                                  )}
                                </td>

                                {/* توصيل مجاني (على المطعم) */}
                                <td style={{ textAlign: 'center' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                                    <label style={{ position: 'relative', display: 'inline-block', width: 42, height: 24, cursor: 'pointer' }}>
                                      <input
                                        type="checkbox"
                                        checked={!!p.isFreeDelivery}
                                        onChange={(e) => handleToggleFreeDelivery(p.deliveryZoneId, e.target.checked)}
                                        style={{ opacity: 0, width: 0, height: 0 }}
                                      />
                                      <span
                                        style={{
                                          position: 'absolute',
                                          top: 0, left: 0, right: 0, bottom: 0,
                                          backgroundColor: p.isFreeDelivery ? '#8b5cf6' : '#d1d5db',
                                          borderRadius: 24,
                                          transition: '0.3s',
                                        }}
                                      >
                                        <span
                                          style={{
                                            position: 'absolute',
                                            height: 18,
                                            width: 18,
                                            left: p.isFreeDelivery ? 21 : 3,
                                            bottom: 3,
                                            backgroundColor: '#ffffff',
                                            borderRadius: '50%',
                                            transition: '0.3s',
                                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                                          }}
                                        />
                                      </span>
                                    </label>
                                    {p.isFreeDelivery && (
                                      <span className="badge badge-purple" style={{ fontSize: 10, fontWeight: 900, background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                        <GiftIcon size={12} />
                                        <span>مجاني</span>
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {/* الحالة */}
                                <td>
                                  {p.isDriverDeductionOverridden ? (
                                    <span className="badge badge-purple" style={{ fontSize: 11, fontWeight: 800 }}>
                                      مخصص للمطعم
                                    </span>
                                  ) : (
                                    <span className="badge badge-success" style={{ fontSize: 11, fontWeight: 800 }}>
                                      مفعل
                                    </span>
                                  )}
                                </td>

                                {/* الإجراءات */}
                                <td>
                                  {isEditing ? (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                      <button
                                        className="btn btn-primary btn-sm"
                                        onClick={() => handleSaveCustomPrice(p.deliveryZoneId)}
                                        disabled={savingPrice}
                                        style={{ padding: '4px 10px', fontSize: 12, fontWeight: 700 }}
                                      >
                                        {savingPrice ? 'حفظ...' : 'حفظ'}
                                      </button>
                                      <button
                                        className="btn btn-ghost btn-sm"
                                        onClick={() => setEditingZoneId(null)}
                                        style={{ padding: '4px 10px', fontSize: 12 }}
                                      >
                                        إلغاء
                                      </button>
                                    </div>
                                  ) : (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                      <button
                                        className="action-btn btn-edit"
                                        onClick={() => {
                                          setEditingZoneId(p.deliveryZoneId);
                                          setEditDeliveryPrice(Number(p.deliveryPrice));
                                          setEditDriverDeduction(Number(p.driverDeduction));
                                        }}
                                        title="تعديل السعر"
                                      >
                                        <EditIcon size={15} />
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      );
                    })}

                    {/* 2. الأحياء المستقلة */}
                    {standalonePrices.length > 0 && (
                      <>
                        <tr style={{ background: 'var(--bg-light)', borderBottom: '1px solid var(--border-color)' }}>
                          <td colSpan={8} style={{ padding: '10px 16px', fontSize: 13, fontWeight: 800, color: 'var(--text-secondary)' }}>
                            أحياء مستقلة
                          </td>
                        </tr>
                        {standalonePrices.map((p) => {
                          const isEditing = editingZoneId === p.deliveryZoneId;
                          const zoneName  = p.deliveryZone?.name || 'حي غير معروف';

                          return (
                            <tr key={p.deliveryZoneId} style={{ borderBottom: '1px solid var(--border-light)' }}>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <MapPinIcon size={15} style={{ color: 'var(--primary)' }} />
                                  <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>{zoneName}</span>
                                </div>
                              </td>
                              <td>
                                <span className="badge" style={{ background: 'var(--bg-light)', color: 'var(--text-secondary)', fontSize: 11, fontWeight: 800 }}>
                                  حي مستقل
                                </span>
                              </td>
                              <td style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>
                                مستقل
                              </td>
                              <td>
                                {isEditing ? (
                                  <input
                                    type="number"
                                    className="form-input"
                                    value={editDeliveryPrice}
                                    onChange={(e) => setEditDeliveryPrice(Number(e.target.value))}
                                    style={{ width: 110, padding: '4px 8px', fontWeight: 800, fontSize: 13 }}
                                  />
                                ) : (
                                  <span style={{ fontSize: 14, fontWeight: 900, color: 'var(--primary)' }}>
                                    {Number(p.deliveryPrice).toLocaleString('en-US')} د.ع
                                  </span>
                                )}
                              </td>
                              <td>
                                {isEditing ? (
                                  <input
                                    type="number"
                                    className="form-input"
                                    value={editDriverDeduction}
                                    onChange={(e) => setEditDriverDeduction(Number(e.target.value))}
                                    style={{ width: 110, padding: '4px 8px', fontWeight: 800, fontSize: 13 }}
                                  />
                                ) : (
                                  <span style={{ fontSize: 14, fontWeight: 900, color: '#10b981' }}>
                                    {Number(p.driverDeduction).toLocaleString('en-US')} د.ع
                                  </span>
                                )}
                              </td>

                              {/* توصيل مجاني (على المطعم) */}
                              <td style={{ textAlign: 'center' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                                  <label style={{ position: 'relative', display: 'inline-block', width: 42, height: 24, cursor: 'pointer' }}>
                                    <input
                                      type="checkbox"
                                      checked={!!p.isFreeDelivery}
                                      onChange={(e) => handleToggleFreeDelivery(p.deliveryZoneId, e.target.checked)}
                                      style={{ opacity: 0, width: 0, height: 0 }}
                                    />
                                    <span
                                      style={{
                                        position: 'absolute',
                                        top: 0, left: 0, right: 0, bottom: 0,
                                        backgroundColor: p.isFreeDelivery ? '#8b5cf6' : '#d1d5db',
                                        borderRadius: 24,
                                        transition: '0.3s',
                                      }}
                                    >
                                      <span
                                        style={{
                                          position: 'absolute',
                                          height: 18,
                                          width: 18,
                                          left: p.isFreeDelivery ? 21 : 3,
                                          bottom: 3,
                                          backgroundColor: '#ffffff',
                                          borderRadius: '50%',
                                          transition: '0.3s',
                                          boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                                        }}
                                      />
                                    </span>
                                  </label>
                                  {p.isFreeDelivery && (
                                    <span className="badge badge-purple" style={{ fontSize: 10, fontWeight: 900, background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                      <GiftIcon size={12} />
                                      <span>مجاني</span>
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td>
                                {p.isDriverDeductionOverridden ? (
                                  <span className="badge badge-purple" style={{ fontSize: 11, fontWeight: 800 }}>
                                    مخصص للمطعم
                                  </span>
                                ) : (
                                  <span className="badge badge-success" style={{ fontSize: 11, fontWeight: 800 }}>
                                    مفعل
                                  </span>
                                )}
                              </td>
                              <td>
                                {isEditing ? (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <button
                                      className="btn btn-primary btn-sm"
                                      onClick={() => handleSaveCustomPrice(p.deliveryZoneId)}
                                      disabled={savingPrice}
                                      style={{ padding: '4px 10px', fontSize: 12, fontWeight: 700 }}
                                    >
                                      {savingPrice ? 'حفظ...' : 'حفظ'}
                                    </button>
                                    <button
                                      className="btn btn-ghost btn-sm"
                                      onClick={() => setEditingZoneId(null)}
                                      style={{ padding: '4px 10px', fontSize: 12 }}
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                ) : (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <button
                                      className="action-btn btn-edit"
                                      onClick={() => {
                                        setEditingZoneId(p.deliveryZoneId);
                                        setEditDeliveryPrice(Number(p.deliveryPrice));
                                        setEditDriverDeduction(Number(p.driverDeduction));
                                      }}
                                      title="تعديل السعر"
                                    >
                                      <EditIcon size={15} />
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        );
      })() : (
        /* Orders Table */
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>رقم الطلب</th>
                <th>التاريخ</th>
                <th>الوقت</th>
                <th>رقم العميل</th>
                <th>المنطقة / العنوان</th>
                <th>قيمة الطلب</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 50, color: 'var(--text-muted)' }}>
                    جاري التحميل...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state">
                      <div className="empty-state-icon">
                        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24"
                          fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
                          <line x1="3" y1="6" x2="21" y2="6"/>
                          <path d="M16 10a4 4 0 0 1-8 0"/>
                        </svg>
                      </div>
                      <div className="empty-state-text">لا توجد طلبات في الفترة المحددة</div>
                    </div>
                  </td>
                </tr>
              ) : (
                orders.map((order, idx) => {
                  const date    = new Date(order.createdAt);
                  const status  = statusConfig[order.status] || { label: order.status, cls: 'badge-gray' };
                  const amount  = parseFloat(order.orderValue || 0);
                  const displayOrderNum = order.orderNumber ? `#${order.orderNumber}` : `#${order.id.slice(0, 8)}`;

                  return (
                    <tr key={order.id || idx}>
                      <td>
                        <span
                          style={{ color: '#1d4ed8', cursor: 'pointer', textDecoration: 'underline', fontWeight: 800 }}
                          onClick={() => setViewOrder(order)}
                          title="اضغط لمعاينة تفاصيل الطلب"
                        >
                          {displayOrderNum}
                        </span>
                      </td>
                      <td>{date.toLocaleDateString('en-GB')}</td>
                      <td style={{ direction: 'ltr', textAlign: 'center' }}>{date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</td>
                      <td>
                        <span style={{ direction: 'ltr', display: 'inline-block' }}>{order.customerPhone || '-'}</span>
                      </td>
                      <td>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>{order.zone?.name || '-'}</div>
                        {order.customerAddress && (
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{order.customerAddress}</div>
                        )}
                      </td>
                      <td>
                        <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>{amount.toLocaleString('en-US')}</strong>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginRight: 4 }}>د.ع</span>
                      </td>
                      <td>
                        <span className={`badge ${status.cls}`}>{status.label}</span>
                        {order.driver && (
                          <div style={{ marginTop: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                            السائق:{' '}
                            <span
                              style={{ color: '#1d4ed8', cursor: 'pointer', textDecoration: 'underline', fontWeight: 700 }}
                              onClick={() => setViewDriver(order.driver)}
                            >
                              {order.driver.name}
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Modal: Order Details ── */}
      {viewOrder && (
        <div className="modal-overlay" onClick={() => setViewOrder(null)}>
          <div className="modal-content" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
            <div className="modal-title" style={{ fontSize: 18, fontWeight: 900, color: 'var(--text-primary)' }}>
              تفاصيل الطلب #{viewOrder.orderNumber || viewOrder.id.slice(0, 8)}
            </div>
            <div className="modal-subtitle" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              عرض كامل لبيانات وحالة الطلب للمطعم
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, maxHeight: '60vh', overflowY: 'auto', padding: '12px 0' }}>
              <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>المطعم</div>
                <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>{viewOrder.restaurant?.name || restaurant?.name || '-'}</strong>
              </div>
              <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>حي / منطقة التوصيل</div>
                <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>{viewOrder.zone?.name || '-'}</strong>
              </div>
              <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>هاتف العميل</div>
                <strong style={{ direction: 'ltr', display: 'inline-block', fontSize: 14 }}>{viewOrder.customerPhone || '-'}</strong>
              </div>
              <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>عنوان التوصيل</div>
                <strong style={{ fontSize: 14 }}>{viewOrder.customerAddress || '-'}</strong>
              </div>
              <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>النقطة الدالة</div>
                <strong style={{ fontSize: 14 }}>{viewOrder.nearestLandmark || '-'}</strong>
              </div>
              <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>سعر التوصيل للمطعم</div>
                <strong style={{ fontSize: 14, color: 'var(--primary)' }}>{Number(viewOrder.deliveryPrice || 0).toLocaleString('en-US')} د.ع</strong>
              </div>
              <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>استقطاع السائق</div>
                <strong style={{ fontSize: 14, color: '#10b981' }}>{Number(viewOrder.driverDeduction || 0).toLocaleString('en-US')} د.ع</strong>
              </div>
              <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>قيمة الطلب</div>
                <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>{Number(viewOrder.orderValue || 0).toLocaleString('en-US')} د.ع</strong>
              </div>
              <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>نوع التوصيل</div>
                {viewOrder.isFreeDelivery ? (
                  <span className="badge badge-purple" style={{ fontSize: 12, fontWeight: 900, background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <GiftIcon size={14} />
                    <span>مجاني للزبون (على المطعم)</span>
                  </span>
                ) : (
                  <strong style={{ fontSize: 13, color: 'var(--text-muted)' }}>عادي (على الزبون)</strong>
                )}
              </div>

              {viewOrder.isFreeDelivery && (
                <div style={{ gridColumn: 'span 2', background: 'rgba(139, 92, 246, 0.08)', borderRadius: 8, padding: '10px 14px', border: '1px solid rgba(139, 92, 246, 0.2)' }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#7c3aed', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <InfoIcon size={14} />
                    <span>تفاصيل التسوية المالية لطلب التوصيل المجاني:</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#4b5563' }}>
                    • يدفع السائق للمطعم عند الاستلام: <strong style={{ color: '#10b981' }}>{Math.max(0, Number(viewOrder.orderValue) - Number(viewOrder.deliveryPrice) - Number(viewOrder.restaurantCommission || 0)).toLocaleString('en-US')} د.ع</strong>
                  </div>
                  <div style={{ fontSize: 12, color: '#4b5563', marginTop: 2 }}>
                    • يجمع السائق من الزبون عند التسليم: <strong style={{ color: '#1d4ed8' }}>{Number(viewOrder.orderValue).toLocaleString('en-US')} د.ع</strong>
                  </div>
                </div>
              )}

              <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6, gridColumn: 'span 2' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 4 }}>الحالة الحالية</div>
                <span className={`badge ${statusConfig[viewOrder.status]?.cls || 'badge-gray'}`} style={{ fontSize: 12, fontWeight: 800 }}>
                  {statusConfig[viewOrder.status]?.label || viewOrder.status}
                </span>
              </div>
              {viewOrder.driver && (
                <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 6, gridColumn: 'span 2' }}>
                  <div style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 2 }}>السائق المعين للطلب</div>
                  <strong
                    style={{ color: '#1d4ed8', cursor: 'pointer', textDecoration: 'underline', fontSize: 14 }}
                    onClick={() => { setViewDriver(viewOrder.driver); setViewOrder(null); }}
                  >
                    {viewOrder.driver.name} ({viewOrder.driver.phone})
                  </strong>
                </div>
              )}
              
              <div style={{ gridColumn: 'span 2', marginTop: 8 }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: 13, color: 'var(--text-primary)' }}>المخطط الزمني للطلب</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, paddingRight: 8, borderRight: '2px solid var(--border-color)' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <CalendarIcon size={13} />
                    <span>تاريخ الإنشاء: {new Date(viewOrder.createdAt).toLocaleString('en-GB')}</span>
                  </div>
                  {viewOrder.assignedAt && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <TruckIcon size={13} />
                      <span>وقت التعيين: {new Date(viewOrder.assignedAt).toLocaleString('en-GB')}</span>
                    </div>
                  )}
                  {viewOrder.arrivedRestaurantAt && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <StoreIcon size={13} />
                      <span>الوصول للمطعم: {new Date(viewOrder.arrivedRestaurantAt).toLocaleString('en-GB')}</span>
                    </div>
                  )}
                  {viewOrder.pickedUpAt && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <PackageIcon size={13} />
                      <span>استلام الطلب: {new Date(viewOrder.pickedUpAt).toLocaleString('en-GB')}</span>
                    </div>
                  )}
                  {viewOrder.deliveredAt && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <CheckCircleIcon size={13} style={{ color: '#10b981' }} />
                      <span>تم التوصيل: {new Date(viewOrder.deliveredAt).toLocaleString('en-GB')}</span>
                    </div>
                  )}
                  {viewOrder.cancelledAt && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <XCircleIcon size={13} style={{ color: '#ef4444' }} />
                      <span>تم الإلغاء: {new Date(viewOrder.cancelledAt).toLocaleString('en-GB')}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="modal-actions" style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setViewOrder(null)}>إغلاق</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Driver Info ── */}
      {viewDriver && (
        <div className="modal-overlay" onClick={() => setViewDriver(null)}>
          <div className="modal-content" style={{ maxWidth: 420 }} onClick={e => e.stopPropagation()}>
            <div className="modal-title" style={{ fontSize: 18, fontWeight: 900, color: 'var(--text-primary)' }}>
              بطاقة بيانات السائق
            </div>
            <div className="modal-subtitle" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              معلومات السائق المعين للتوصيل
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '16px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-light)', paddingBottom: 8 }}>
                <span style={{ color: 'var(--text-muted)' }}>اسم السائق:</span>
                <strong style={{ fontSize: 15, color: 'var(--text-primary)' }}>{viewDriver.name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-light)', paddingBottom: 8 }}>
                <span style={{ color: 'var(--text-muted)' }}>رقم الهاتف:</span>
                <strong style={{ direction: 'ltr', fontSize: 14 }}>{viewDriver.phone}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-light)', paddingBottom: 8 }}>
                <span style={{ color: 'var(--text-muted)' }}>رصيد المحفظة:</span>
                <strong style={{ fontSize: 14, color: 'var(--primary)' }}>
                  {viewDriver.walletBalance ? `${Number(viewDriver.walletBalance).toLocaleString('en-US')} د.ع` : '0 د.ع'}
                </strong>
              </div>
            </div>

            <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setViewDriver(null)}>إغلاق</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
