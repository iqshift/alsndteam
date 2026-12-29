import React, { useState, useEffect, useMemo } from 'react';
import { reportsAPI } from '../services/api';
import {
  PackageIcon,
  CheckCircleIcon,
  WalletIcon,
  XCircleIcon,
  DownloadIcon,
  ClockIcon,
  StoreIcon,
  MapPinIcon,
  TruckIcon,
  ChartIcon,
} from '../components/common/Icons';

type DatePreset = 'today' | 'yesterday' | 'week' | 'month' | 'last_month';

export default function ReportsPage() {
  const [activePreset, setActivePreset] = useState<DatePreset>('today');
  const [from, setFrom] = useState(() => new Date().toISOString().split('T')[0]);
  const [to, setTo] = useState(() => new Date().toISOString().split('T')[0]);

  const [activeTab, setActiveTab] = useState<'drivers' | 'restaurants' | 'zones'>('drivers');
  const [searchFilter, setSearchFilter] = useState('');

  const [summary, setSummary] = useState<any>(null);
  const [driversReport, setDriversReport] = useState<any[]>([]);
  const [restaurantsReport, setRestaurantsReport] = useState<any[]>([]);
  const [zonesReport, setZonesReport] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Apply Quick Date Presets
  const applyPreset = (preset: DatePreset) => {
    setActivePreset(preset);
    const now = new Date();
    let startDate = new Date();
    let endDate = new Date();

    if (preset === 'today') {
      startDate = now;
      endDate = now;
    } else if (preset === 'yesterday') {
      startDate = new Date(now.getTime() - 86400000);
      endDate = new Date(now.getTime() - 86400000);
    } else if (preset === 'week') {
      startDate = new Date(now.getTime() - 7 * 86400000);
      endDate = now;
    } else if (preset === 'month') {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      endDate = now;
    } else if (preset === 'last_month') {
      startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      endDate = new Date(now.getFullYear(), now.getMonth(), 0);
    }

    const fromStr = startDate.toISOString().split('T')[0];
    const toStr = endDate.toISOString().split('T')[0];
    setFrom(fromStr);
    setTo(toStr);
    loadReportsWithDates(fromStr, toStr);
  };

  const loadReportsWithDates = async (fStr: string, tStr: string) => {
    setLoading(true);
    try {
      const [sRes, dRes, rRes, zRes] = await Promise.all([
        reportsAPI.getSummary({ from: fStr, to: tStr }).catch(() => ({ data: null })),
        reportsAPI.getDrivers({ from: fStr, to: tStr }).catch(() => ({ data: [] })),
        reportsAPI.getRestaurants({ from: fStr, to: tStr }).catch(() => ({ data: [] })),
        reportsAPI.getZones({ from: fStr, to: tStr }).catch(() => ({ data: [] })),
      ]);
      setSummary(sRes.data);
      setDriversReport(dRes.data || []);
      setRestaurantsReport(rRes.data || []);
      setZonesReport(zRes.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReportsWithDates(from, to);
  }, []);

  // Top 3 Rankings
  const top3Restaurants = useMemo(() => {
    return [...restaurantsReport]
      .sort((a, b) => Number(b.totalOrders || b.total_orders || 0) - Number(a.totalOrders || a.total_orders || 0))
      .slice(0, 3);
  }, [restaurantsReport]);

  const top3Drivers = useMemo(() => {
    return [...driversReport]
      .sort((a, b) => Number(b.totalDeliveries || b.total_deliveries || 0) - Number(a.totalDeliveries || a.total_deliveries || 0))
      .slice(0, 3);
  }, [driversReport]);

  // Filtered lists based on search
  const filteredDrivers = useMemo(() => {
    if (!searchFilter.trim()) return driversReport;
    const q = searchFilter.toLowerCase();
    return driversReport.filter(
      d =>
        (d.name || d.driverName || '').toLowerCase().includes(q) ||
        (d.phone || '').includes(q)
    );
  }, [driversReport, searchFilter]);

  const filteredRestaurants = useMemo(() => {
    if (!searchFilter.trim()) return restaurantsReport;
    const q = searchFilter.toLowerCase();
    return restaurantsReport.filter(
      r =>
        (r.name || '').toLowerCase().includes(q) ||
        (r.phone || '').includes(q)
    );
  }, [restaurantsReport, searchFilter]);

  const filteredZones = useMemo(() => {
    if (!searchFilter.trim()) return zonesReport;
    const q = searchFilter.toLowerCase();
    return zonesReport.filter(z =>
      (z.name || z.zoneName || '').toLowerCase().includes(q)
    );
  }, [zonesReport, searchFilter]);

  // Export CSV Helper
  const handleExportCSV = () => {
    let csvContent = 'data:text/csv;charset=utf-8,\uFEFF';
    if (activeTab === 'drivers') {
      csvContent += 'اسم السائق,الهاتف,عدد التوصيلات المكتملة,إجمالي خصومات المحفظة التشغيلية,متوسط زمن التوصيل (دقيقة)\n';
      filteredDrivers.forEach(d => {
        csvContent += `"${d.name || d.driverName || ''}","${d.phone || ''}",${d.totalDeliveries || d.total_deliveries || 0},${d.totalEarned || d.total_earned || 0},${Math.round(Number(d.avgDeliveryTime || d.avg_delivery_time || 0))}\n`;
      });
    } else if (activeTab === 'restaurants') {
      csvContent += 'اسم المطعم,الهاتف,نوع الاشتراك,إجمالي الطلبات,الطلبات المكتملة,إجمالي التوصيل,إجمالي عمولات الطلبات التشغيلية\n';
      filteredRestaurants.forEach(r => {
        csvContent += `"${r.name || ''}","${r.phone || ''}","${r.billingMode === 'subscription' ? 'اشتراك شهري' : 'عمولة بالطلب'}",${r.totalOrders || 0},${r.deliveredOrders || 0},${r.totalDeliveryPrice || 0},${r.totalCommissions || 0}\n`;
      });
    } else {
      csvContent += 'المنطقة,عدد الطلبات,إجمالي أجور التوصيل\n';
      filteredZones.forEach(z => {
        csvContent += `"${z.name || z.zoneName || ''}",${z.totalOrders || z.total_orders || 0},${z.totalRevenue || z.total_revenue || 0}\n`;
      });
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `report_${activeTab}_${from}_${to}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalOrders = summary?.totalOrders || 0;
  const deliveredOrders = summary?.deliveredOrders || 0;
  const cancelledOrders = summary?.cancelledOrders || 0;
  const successRate = totalOrders ? Math.round((deliveredOrders / totalOrders) * 100) : 0;

  // Chart max revenue helper
  const maxRevenueVal = Math.max(
    Number(summary?.totalDeliveryRevenue || 0),
    Number(summary?.totalDriverDeductions || 0),
    Number(summary?.totalRestaurantCommissions || 0),
    1
  );

  return (
    <div style={{ paddingBottom: 50 }}>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 900, color: '#0f172a' }}>تقارير المنظومة والتحليل المالي</h1>
          <p style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
            تحليل شامل ومفصل لأداء الرحلات، أداء السائقين، والمطاعم والمناطق للهوية الرسمية
          </p>
        </div>
        <button
          className="btn"
          onClick={handleExportCSV}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontWeight: 800,
            padding: '10px 20px',
            backgroundColor: '#d12363',
            color: '#ffffff',
            border: 'none',
            borderRadius: 8,
            boxShadow: '0 2px 8px rgba(209, 35, 99, 0.25)',
          }}
        >
          <DownloadIcon size={18} />
          <span>تصدير التقرير الحالي (CSV)</span>
        </button>
      </div>

      {/* Date Filters Card */}
      <div className="card" style={{ padding: 20, borderRadius: 12, marginBottom: 24, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Presets */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              onClick={() => applyPreset('today')}
              style={{
                padding: '8px 16px',
                borderRadius: 8,
                fontWeight: 800,
                fontSize: 13,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activePreset === 'today' ? '#d12363' : '#f1f5f9',
                color: activePreset === 'today' ? '#ffffff' : '#475569',
              }}
            >
              اليوم
            </button>
            <button
              onClick={() => applyPreset('yesterday')}
              style={{
                padding: '8px 16px',
                borderRadius: 8,
                fontWeight: 800,
                fontSize: 13,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activePreset === 'yesterday' ? '#d12363' : '#f1f5f9',
                color: activePreset === 'yesterday' ? '#ffffff' : '#475569',
              }}
            >
              أمس
            </button>
            <button
              onClick={() => applyPreset('week')}
              style={{
                padding: '8px 16px',
                borderRadius: 8,
                fontWeight: 800,
                fontSize: 13,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activePreset === 'week' ? '#d12363' : '#f1f5f9',
                color: activePreset === 'week' ? '#ffffff' : '#475569',
              }}
            >
              آخر 7 أيام
            </button>
            <button
              onClick={() => applyPreset('month')}
              style={{
                padding: '8px 16px',
                borderRadius: 8,
                fontWeight: 800,
                fontSize: 13,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activePreset === 'month' ? '#d12363' : '#f1f5f9',
                color: activePreset === 'month' ? '#ffffff' : '#475569',
              }}
            >
              هذا الشهر
            </button>
            <button
              onClick={() => applyPreset('last_month')}
              style={{
                padding: '8px 16px',
                borderRadius: 8,
                fontWeight: 800,
                fontSize: 13,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activePreset === 'last_month' ? '#d12363' : '#f1f5f9',
                color: activePreset === 'last_month' ? '#ffffff' : '#475569',
              }}
            >
              الشهر الماضي
            </button>
          </div>

          {/* Date Picker Inputs */}
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b' }}>من:</span>
              <input
                className="form-input"
                type="date"
                value={from}
                onChange={e => { setFrom(e.target.value); setActivePreset('today'); }}
                style={{ width: 145, padding: '6px 10px', fontSize: 13 }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b' }}>إلى:</span>
              <input
                className="form-input"
                type="date"
                value={to}
                onChange={e => { setTo(e.target.value); setActivePreset('today'); }}
                style={{ width: 145, padding: '6px 10px', fontSize: 13 }}
              />
            </div>
            <button
              className="btn"
              onClick={() => loadReportsWithDates(from, to)}
              disabled={loading}
              style={{
                fontWeight: 800,
                padding: '8px 16px',
                fontSize: 13,
                backgroundColor: '#d12363',
                color: '#ffffff',
                border: 'none',
                borderRadius: 8,
              }}
            >
              {loading ? 'جاري...' : 'تطبيق التصفية'}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBottom: 28 }}>
        {/* Card 1: Total Orders */}
        <div className="card" style={{ padding: 18, borderRadius: 12, borderRight: '4px solid #d12363' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>إجمالي الطلبات</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#0f172a', marginTop: 4 }}>
                {totalOrders.toLocaleString()}
              </div>
            </div>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#fdf2f8', color: '#d12363', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <PackageIcon size={22} />
            </div>
          </div>
          <div style={{ marginTop: 10, fontSize: 12, fontWeight: 800, color: '#d12363', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>نسبة إنجاز الطلبات: {successRate}%</span>
          </div>
        </div>

        {/* Card 2: Delivered Orders */}
        <div className="card" style={{ padding: 18, borderRadius: 12, borderRight: '4px solid #10b981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>الطلبات المكتملة</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#059669', marginTop: 4 }}>
                {deliveredOrders.toLocaleString()}
              </div>
            </div>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircleIcon size={22} />
            </div>
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: '#64748b' }}>
            تم التوصيل بنجاح للعملاء
          </div>
        </div>

        {/* Card 3: Total Delivery Revenue */}
        <div className="card" style={{ padding: 18, borderRadius: 12, borderRight: '4px solid #0284c7' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>إجمالي أجور التوصيل</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: '#0284c7', marginTop: 4 }}>
                {Number(summary?.totalDeliveryRevenue || 0).toLocaleString()} <span style={{ fontSize: 12, fontWeight: 700 }}>د.ع</span>
              </div>
            </div>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#f0f9ff', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <WalletIcon size={22} />
            </div>
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: '#64748b' }}>
            إجمالي مبالغ أجور التوصيل
          </div>
        </div>

        {/* Card 4: Driver Deductions */}
        <div className="card" style={{ padding: 18, borderRadius: 12, borderRight: '4px solid #8b5cf6' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>خصومات محافظ السائقين</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: '#7c3aed', marginTop: 4 }}>
                {Number(summary?.totalDriverDeductions || 0).toLocaleString()} <span style={{ fontSize: 12, fontWeight: 700 }}>د.ع</span>
              </div>
            </div>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#f5f3ff', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TruckIcon size={22} />
            </div>
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: '#64748b' }}>
            مبلغ تشغيلي مستهلك من أرصدة مشحونة مسبقاً
          </div>
        </div>

        {/* Card 5: Restaurant Commissions */}
        <div className="card" style={{ padding: 18, borderRadius: 12, borderRight: '4px solid #f59e0b' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>عمولات الطلبات التشغيلية</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: '#d97706', marginTop: 4 }}>
                {Number(summary?.totalRestaurantCommissions || 0).toLocaleString()} <span style={{ fontSize: 12, fontWeight: 700 }}>د.ع</span>
              </div>
            </div>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#fffbeb', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <StoreIcon size={22} />
            </div>
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: '#64748b' }}>
            خصومات تشغيلية لا تُضاف إلى أرباح المنصة
          </div>
        </div>

        {/* Card 6: Avg Delivery Time */}
        <div className="card" style={{ padding: 18, borderRadius: 12, borderRight: '4px solid #ec4899' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>متوسط وقت التوصيل</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#db2777', marginTop: 4 }}>
                {summary?.avgDeliveryTime || 0} <span style={{ fontSize: 14, fontWeight: 700 }}>دقيقة</span>
              </div>
            </div>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#fdf2f8', color: '#db2777', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ClockIcon size={22} />
            </div>
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: '#64748b' }}>
            سرعة الإنجاز والوصول
          </div>
        </div>
      </div>

      {/* ─── SECTION 1: Top 3 Rankings (المراكز الثلاثة الأولى للمطاعم والسائقين) ─── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 20, marginBottom: 28 }}>
        {/* Top 3 Restaurants */}
        <div className="card" style={{ padding: 20, borderRadius: 12, borderTop: '4px solid #d12363' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <StoreIcon size={22} style={{ color: '#d12363' }} />
            <h2 style={{ fontSize: 16, fontWeight: 900, color: '#0f172a', margin: 0 }}>
              أكثر المطاعم طلباً (المراكز الـ 3 الأولى)
            </h2>
          </div>

          {top3Restaurants.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '30px 10px', color: '#94a3b8', fontSize: 13 }}>
              لا توجد طلبات مطاعم مسجلة لهذه الفترة
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {top3Restaurants.map((res: any, idx: number) => {
                const rankBadge = idx === 0 ? 'المركز الأول' : idx === 1 ? 'المركز الثاني' : 'المركز الثالث';
                const rankColor = idx === 0 ? '#b45309' : idx === 1 ? '#475569' : '#b45309';
                const rankBg = idx === 0 ? '#fef3c7' : idx === 1 ? '#f1f5f9' : '#fff7ed';

                return (
                  <div
                    key={res.id || idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 14,
                      borderRadius: 10,
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: '50%',
                          backgroundColor: idx === 0 ? '#d12363' : '#475569',
                          color: '#ffffff',
                          fontWeight: 900,
                          fontSize: 16,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {idx + 1}
                      </div>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 900, color: '#0f172a' }}>{res.name}</div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{res.phone || '-'}</div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'left' }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          backgroundColor: rankBg,
                          color: rankColor,
                          padding: '2px 8px',
                          borderRadius: 6,
                          display: 'inline-block',
                          marginBottom: 4,
                        }}
                      >
                        {rankBadge}
                      </span>
                      <div style={{ fontSize: 14, fontWeight: 900, color: '#d12363' }}>
                        {Number(res.totalOrders || res.total_orders || 0)} طلب
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top 3 Drivers */}
        <div className="card" style={{ padding: 20, borderRadius: 12, borderTop: '4px solid #10b981' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <TruckIcon size={22} style={{ color: '#10b981' }} />
            <h2 style={{ fontSize: 16, fontWeight: 900, color: '#0f172a', margin: 0 }}>
              أكثر السائقين إيصالاً للطلبات (المراكز الـ 3 الأولى)
            </h2>
          </div>

          {top3Drivers.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '30px 10px', color: '#94a3b8', fontSize: 13 }}>
              لا توجد رحلات توصيل سائقين لهذه الفترة
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {top3Drivers.map((drv: any, idx: number) => {
                const rankBadge = idx === 0 ? 'المركز الأول' : idx === 1 ? 'المركز الثاني' : 'المركز الثالث';
                const rankColor = idx === 0 ? '#047857' : idx === 1 ? '#475569' : '#b45309';
                const rankBg = idx === 0 ? '#d1fae5' : idx === 1 ? '#f1f5f9' : '#fff7ed';

                return (
                  <div
                    key={drv.id || idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 14,
                      borderRadius: 10,
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: '50%',
                          backgroundColor: idx === 0 ? '#10b981' : '#475569',
                          color: '#ffffff',
                          fontWeight: 900,
                          fontSize: 16,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {idx + 1}
                      </div>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 900, color: '#0f172a' }}>{drv.name || drv.driverName}</div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{drv.phone || '-'}</div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'left' }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          backgroundColor: rankBg,
                          color: rankColor,
                          padding: '2px 8px',
                          borderRadius: 6,
                          display: 'inline-block',
                          marginBottom: 4,
                        }}
                      >
                        {rankBadge}
                      </span>
                      <div style={{ fontSize: 14, fontWeight: 900, color: '#059669' }}>
                        {Number(drv.totalDeliveries || drv.total_deliveries || 0)} رحلة مكتملة
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ─── SECTION 2: Interactive SVG Financial Chart (الرسم البياني التفاعلي) ─── */}
      <div className="card" style={{ padding: 20, borderRadius: 12, marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <ChartIcon size={22} style={{ color: '#d12363' }} />
          <h2 style={{ fontSize: 16, fontWeight: 900, color: '#0f172a', margin: 0 }}>
            الرسم البياني لتوزيع التدفقات المالية للرحلات
          </h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Bar 1: Total Delivery Revenue */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
              <span style={{ color: '#0284c7' }}>إجمالي أجور التوصيل (Delivery Revenue)</span>
              <span style={{ color: '#0284c7' }}>{Number(summary?.totalDeliveryRevenue || 0).toLocaleString()} د.ع</span>
            </div>
            <div style={{ height: 14, borderRadius: 7, backgroundColor: '#e0f2fe', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(100, (Number(summary?.totalDeliveryRevenue || 0) / maxRevenueVal) * 100)}%`,
                  backgroundColor: '#0284c7',
                  borderRadius: 7,
                  transition: 'width 0.5s ease',
                }}
              />
            </div>
          </div>

          {/* Bar 2: Driver Deductions */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
              <span style={{ color: '#7c3aed' }}>خصومات محافظ السائقين التشغيلية</span>
              <span style={{ color: '#7c3aed' }}>{Number(summary?.totalDriverDeductions || 0).toLocaleString()} د.ع</span>
            </div>
            <div style={{ height: 14, borderRadius: 7, backgroundColor: '#f3e8ff', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(100, (Number(summary?.totalDriverDeductions || 0) / maxRevenueVal) * 100)}%`,
                  backgroundColor: '#8b5cf6',
                  borderRadius: 7,
                  transition: 'width 0.5s ease',
                }}
              />
            </div>
          </div>

          {/* Bar 3: Restaurant Commissions */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
              <span style={{ color: '#d97706' }}>عمولات الطلبات التشغيلية</span>
              <span style={{ color: '#d97706' }}>{Number(summary?.totalRestaurantCommissions || 0).toLocaleString()} د.ع</span>
            </div>
            <div style={{ height: 14, borderRadius: 7, backgroundColor: '#fef3c7', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(100, (Number(summary?.totalRestaurantCommissions || 0) / maxRevenueVal) * 100)}%`,
                  backgroundColor: '#f59e0b',
                  borderRadius: 7,
                  transition: 'width 0.5s ease',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ─── SECTION 3: Detailed Tables with Tabs Matching Brand Colors ─── */}
      <div className="card" style={{ borderRadius: 12, overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
          {/* Navigation Tabs */}
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => setActiveTab('drivers')}
              style={{
                padding: '8px 18px',
                borderRadius: 8,
                fontWeight: 800,
                fontSize: 13,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activeTab === 'drivers' ? '#d12363' : '#e2e8f0',
                color: activeTab === 'drivers' ? '#ffffff' : '#475569',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <TruckIcon size={16} />
              <span>أداء السائقين ({driversReport.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('restaurants')}
              style={{
                padding: '8px 18px',
                borderRadius: 8,
                fontWeight: 800,
                fontSize: 13,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activeTab === 'restaurants' ? '#d12363' : '#e2e8f0',
                color: activeTab === 'restaurants' ? '#ffffff' : '#475569',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <StoreIcon size={16} />
              <span>أداء المطاعم ({restaurantsReport.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('zones')}
              style={{
                padding: '8px 18px',
                borderRadius: 8,
                fontWeight: 800,
                fontSize: 13,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activeTab === 'zones' ? '#d12363' : '#e2e8f0',
                color: activeTab === 'zones' ? '#ffffff' : '#475569',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <MapPinIcon size={16} />
              <span>أداء المناطق والأحياء ({zonesReport.length})</span>
            </button>
          </div>

          {/* Search Box */}
          <div style={{ width: 280 }}>
            <input
              className="form-input"
              type="text"
              placeholder="تصفية التقرير بالاسم..."
              value={searchFilter}
              onChange={e => setSearchFilter(e.target.value)}
              style={{ padding: '7px 12px', fontSize: 13, borderRadius: 8 }}
            />
          </div>
        </div>

        {/* Tab 1: Drivers Report Table */}
        {activeTab === 'drivers' && (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>السائق / الكابتن</th>
                  <th>رقم الهاتف</th>
                  <th>الرحلات المكتملة</th>
                  <th>خصومات المحفظة التشغيلية</th>
                  <th>متوسط سرعة التوصيل</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
                      جاري تحميل تقرير السائقين...
                    </td>
                  </tr>
                ) : filteredDrivers.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <div className="empty-state" style={{ padding: 40 }}>
                        <div className="empty-state-icon"><TruckIcon size={40} /></div>
                        <div className="empty-state-text">لا توجد بيانات سائقين للفترة المحددة</div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredDrivers.map((d: any, i: number) => {
                    const deliveries = Number(d.totalDeliveries || d.total_deliveries || 0);
                    const earned = Number(d.totalEarned || d.total_earned || 0);
                    const avgTime = Math.round(Number(d.avgDeliveryTime || d.avg_delivery_time || 0));

                    return (
                      <tr key={d.id || i}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width: 34, height: 34, borderRadius: '50%', background: '#fdf2f8', color: '#d12363', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>
                              {(d.name || d.driverName || 'ك')[0]}
                            </div>
                            <span style={{ fontWeight: 800, color: '#0f172a' }}>{d.name || d.driverName || '-'}</span>
                          </div>
                        </td>
                        <td style={{ fontSize: 13, color: '#475569', fontWeight: 700 }}>{d.phone || '-'}</td>
                        <td>
                          <span className="badge" style={{ backgroundColor: '#fdf2f8', color: '#d12363', fontSize: 12, fontWeight: 800 }}>
                            {deliveries} رحلة
                          </span>
                        </td>
                        <td style={{ fontWeight: 900, color: '#059669', fontSize: 14 }}>
                          {earned.toLocaleString()} د.ع
                        </td>
                        <td style={{ fontWeight: 700, color: '#475569', fontSize: 13 }}>
                          {avgTime > 0 ? `${avgTime} دقيقة` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Restaurants Report Table */}
        {activeTab === 'restaurants' && (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>المطعم</th>
                  <th>رقم الهاتف</th>
                  <th>نظام الاشتراك</th>
                  <th>إجمالي الطلبات</th>
                  <th>الطلبات المكتملة</th>
                  <th>إجمالي أجور التوصيل</th>
                  <th>عمولات الطلبات التشغيلية</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
                      جاري تحميل تقرير المطاعم...
                    </td>
                  </tr>
                ) : filteredRestaurants.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="empty-state" style={{ padding: 40 }}>
                        <div className="empty-state-icon"><StoreIcon size={40} /></div>
                        <div className="empty-state-text">لا توجد بيانات مطاعم للفترة المحددة</div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredRestaurants.map((r: any, i: number) => {
                    const totalOrd = Number(r.totalOrders || 0);
                    const delivOrd = Number(r.deliveredOrders || 0);
                    const delivPrice = Number(r.totalDeliveryPrice || 0);
                    const comm = Number(r.totalCommissions || 0);

                    return (
                      <tr key={r.id || i}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <StoreIcon size={18} style={{ color: '#d12363' }} />
                            <span style={{ fontWeight: 800, color: '#0f172a' }}>{r.name || '-'}</span>
                          </div>
                        </td>
                        <td style={{ fontSize: 13, color: '#475569', fontWeight: 700 }}>{r.phone || '-'}</td>
                        <td>
                          <span className={`badge ${r.billingMode === 'subscription' ? 'badge-primary' : 'badge-success'}`} style={{ fontSize: 11, fontWeight: 800 }}>
                            {r.billingMode === 'subscription' ? 'اشتراك شهري' : 'عمولة بالطلب'}
                          </span>
                        </td>
                        <td style={{ fontWeight: 800 }}>{totalOrd}</td>
                        <td>
                          <span className="badge badge-success" style={{ fontWeight: 800 }}>{delivOrd} مكتمل</span>
                        </td>
                        <td style={{ fontWeight: 900, color: '#0284c7' }}>{delivPrice.toLocaleString()} د.ع</td>
                        <td style={{ fontWeight: 900, color: '#d97706' }}>{comm.toLocaleString()} د.ع</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Zones Report Table */}
        {activeTab === 'zones' && (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>المنطقة / الحي</th>
                  <th>عدد الطلبات</th>
                  <th>إجمالي أجور التوصيل</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
                      جاري تحميل تقرير المناطق...
                    </td>
                  </tr>
                ) : filteredZones.length === 0 ? (
                  <tr>
                    <td colSpan={3}>
                      <div className="empty-state" style={{ padding: 40 }}>
                        <div className="empty-state-icon"><MapPinIcon size={40} /></div>
                        <div className="empty-state-text">لا توجد بيانات مناطق للفترة المحددة</div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredZones.map((z: any, i: number) => {
                    const totalOrd = Number(z.totalOrders || z.total_orders || 0);
                    const rev = Number(z.totalRevenue || z.total_revenue || 0);

                    return (
                      <tr key={z.id || i}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <MapPinIcon size={16} style={{ color: '#d12363' }} />
                            <span style={{ fontWeight: 800, color: '#0f172a' }}>{z.name || z.zoneName || '-'}</span>
                          </div>
                        </td>
                        <td style={{ fontWeight: 800 }}>{totalOrd} طلب</td>
                        <td style={{ fontWeight: 900, color: '#059669', fontSize: 14 }}>{rev.toLocaleString()} د.ع</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
