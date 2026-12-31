import React, { useState, useEffect } from 'react';
import io from 'socket.io-client';
import { ordersAPI, driversAPI, BACKEND_BASE_URL, refreshAdminAccessToken } from '../services/api';
import { PackageIcon, ClockIcon, CheckCircleIcon, XCircleIcon, TruckIcon, CalendarIcon, StoreIcon } from '../components/common/Icons';
import { useSearch } from '../hooks/useSearch';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';

const statusConfig: Record<string, { label: string; color: string; bg: string }> = {
  searching_driver: { label: 'بحث عن سائق', color: '#b45309', bg: 'rgba(245,158,11,0.1)' },
  assigned: { label: 'تم التعيين', color: '#1d4ed8', bg: 'rgba(59,130,246,0.1)' },
  arrived_at_restaurant: { label: 'وصل للمطعم', color: '#7c3aed', bg: 'rgba(139,92,246,0.1)' },
  heading_to_customer: { label: 'في الطريق', color: '#059669', bg: 'rgba(16,185,129,0.1)' },
  delivered: { label: 'تم التوصيل', color: '#059669', bg: 'rgba(16,185,129,0.1)' },
  cancelled: { label: 'ملغي', color: '#dc2626', bg: 'rgba(239,68,68,0.1)' },
  no_drivers_available: { label: 'لا يوجد سائقون', color: '#b45309', bg: 'rgba(245,158,11,0.1)' },
};

const formatIraqDate = (date: string) => date
  ? new Intl.DateTimeFormat('ar-IQ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Baghdad' })
      .format(new Date(`${date}T12:00:00+03:00`))
  : '';

export default function OrdersPage() {
  const { searchQuery } = useSearch();
  const { user } = useAuth();
  const toast = useToast();
  const canUpdate = user?.role === 'admin' || user?.permissions?.orders?.update === true;

  const [orders, setOrders] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<string | null>(null);
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [vehicleFilter, setVehicleFilter] = useState<'all' | 'bike' | 'car'>('all');
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [pageDates, setPageDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [todayDate, setTodayDate] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [dayTotal, setDayTotal] = useState(0);
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [totalOrders, setTotalOrders] = useState(0);
  const [orderStats, setOrderStats] = useState({ active: 0, delivered: 0, cancelled: 0 });
  const [debouncedSearch, setDebouncedSearch] = useState(searchQuery.trim());
  const [viewDriver, setViewDriver] = useState<any | null>(null);
  const [viewOrder, setViewOrder] = useState<any | null>(null);
  const [transferOrder, setTransferOrder] = useState<any | null>(null);
  const [transferDrivers, setTransferDrivers] = useState<any[]>([]);
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);


  const { activeGovernorateId } = useAuth();

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const applyPage = (data: any) => {
    setOrders(data.items || []);
    setTotalOrders(data.total || 0);
    setFilteredTotal(data.filteredTotal || 0);
    setPageCount(data.pageCount || 1);
    setPageDates(data.dates || []);
    setSelectedDate(data.date || '');
    setTodayDate(data.todayDate || '');
    setDayTotal(data.dayTotal || 0);
    setOrderStats(data.stats || { active: 0, delivered: 0, cancelled: 0 });
    if (data.page && data.page !== page) setPage(data.page);
  };

  useEffect(() => {
    loadData();

    let active = true;
    let refreshing = false;
    let refreshQueued = false;
    const refreshOrders = async () => {
      if (refreshing) {
        refreshQueued = true;
        return;
      }
      refreshing = true;
      try {
        const { data } = await ordersAPI.getPage({ page, status: filter, search: debouncedSearch, date: dateFilter || undefined });
        if (active) applyPage(data);
      } catch {
        // Keep the last successful list while the connection recovers.
      } finally {
        refreshing = false;
        if (active && refreshQueued) {
          refreshQueued = false;
          refreshOrders();
        }
      }
    };

    const socket = io(BACKEND_BASE_URL, { autoConnect: false });
    const joinOrders = async (renewToken = false) => {
      try {
        if (renewToken) await refreshAdminAccessToken();
        if (!active || !socket.connected) return;
        socket.emit('join_admin_orders', { token: localStorage.getItem('admin_token') },
          (response: { ok?: boolean }) => {
            if (active && response?.ok === false && !renewToken) joinOrders(true);
          });
      } catch {
        // A later reconnect or visibility change will retry authentication.
      }
    };
    socket.on('connect', () => {
      joinOrders();
      refreshOrders();
    });
    socket.on('admin_order_created', refreshOrders);
    socket.on('admin_order_changed', refreshOrders);
    socket.on('admin_orders_auth_expired', () => joinOrders(true));
    socket.connect();

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshOrders();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    const fallbackTimer = setInterval(refreshOrders, 30000);
    return () => {
      active = false;
      clearInterval(fallbackTimer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      socket.disconnect();
    };
  }, [activeGovernorateId, page, filter, debouncedSearch, dateFilter]);

  const loadData = async () => {
    setLoading(true);
    try {
      const { data } = await ordersAPI.getPage({ page, status: filter, search: debouncedSearch, date: dateFilter || undefined });
      applyPage(data);
    } catch {
      // Keep the last successful page while the connection recovers.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedOrder && !assignBusy) setSelectedOrder(null);
        if (transferOrder && !transferBusy) setTransferOrder(null);
        if (viewDriver) setViewDriver(null);
        if (viewOrder) setViewOrder(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedOrder, assignBusy, transferOrder, transferBusy, viewDriver, viewOrder]);

  const handleAssign = async (orderId: string, driverId: string) => {
    if (assignBusy) return;
    const driver = drivers.find((candidate) => candidate.id === driverId);
    const activeCount = Number(driver?.activeOrdersCount || 0);
    if (activeCount >= 2 && !window.confirm(
      `السائق ${driver.name} يحمل طلبين نشطين. هل تريد تعيين طلب ثالث له يدوياً؟`,
    )) return;
    setAssignBusy(true);
    try {
      await ordersAPI.manuallyAssign(orderId, driverId);
      setSelectedOrder(null);
      toast.success(`تم تعيين السائق ${driver?.name || ''} بنجاح`);
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'فشل التعيين');
    } finally {
      setAssignBusy(false);
    }
  };

  const openManualAssign = async (order: any) => {
    setSelectedOrder(order.id);
    setDrivers([]);
    setAssignLoading(true);
    try {
      const { data } = await driversAPI.getAvailable(
        order.governorateId || order.restaurant?.governorateId || undefined,
        true,
      );
      setDrivers(data || []);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'تعذر تحميل السائقين');
      setSelectedOrder(null);
    } finally {
      setAssignLoading(false);
    }
  };

  const openTransfer = async (order: any) => {
    setTransferOrder(order);
    setTransferDrivers([]);
    setTransferLoading(true);
    try {
      const { data } = await driversAPI.getAvailable(
        order.governorateId || order.restaurant?.governorateId || order.driver?.governorateId || undefined,
      );
      setTransferDrivers((data || []).filter((driver: any) => driver.id !== order.driverId));
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'تعذر تحميل السائقين المتاحين');
      setTransferOrder(null);
    } finally {
      setTransferLoading(false);
    }
  };

  const handleTransfer = async (driver: any) => {
    if (!transferOrder || transferBusy) return;
    const number = transferOrder.orderNumber || transferOrder.id.slice(0, 8);
    if (!window.confirm(`تحويل الطلب #${number} من ${transferOrder.driver?.name || 'السائق الحالي'} إلى ${driver.name} مع إبقاء حالته الحالية؟`)) return;
    setTransferBusy(true);
    try {
      await ordersAPI.transfer(transferOrder.id, driver.id);
      setTransferOrder(null);
      toast.success(`تم تحويل الطلب #${number} إلى ${driver.name}`);
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'فشل تحويل الطلب');
    } finally {
      setTransferBusy(false);
    }
  };

  const handleCancelOrder = async (order: any) => {
    const orderNum = String(order.orderNumber || parseInt(order.id.replace(/-/g, '').slice(0, 8), 16)).slice(0, 6);
    if (!window.confirm(`هل أنت متأكد من إلغاء الطلب رقم (${orderNum})؟`)) {
      return;
    }
    try {
      await ordersAPI.cancelOrder(order.id);
      toast.success(`تم إلغاء الطلب #${orderNum}`);
      loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'فشل إلغاء الطلب');
    }
  };

  const filtered = vehicleFilter === 'all'
    ? orders
    : orders.filter((o) => ((o.vehicleType || 'bike') === 'car' ? 'car' : 'bike') === vehicleFilter);

  const stats = {
    total: totalOrders,
    ...orderStats,
  };
  const completionRate = stats.total > 0 ? Math.round((stats.delivered / stats.total) * 100) : 0;
  const cancelRate = stats.total > 0 ? Math.round((stats.cancelled / stats.total) * 100) : 0;

  return (
    <div>
      <div className="page-header">
        <h1>الطلبات</h1>
        <button className="btn btn-ghost btn-sm" onClick={loadData}>تحديث</button>
      </div>

      <div className="stats-grid">
        <div
          className={`stat-card stat-card-clickable ${filter === 'all' ? 'is-selected' : ''}`}
          onClick={() => { setFilter('all'); setPage(1); }}
          title="عرض جميع الطلبات"
        >
          <div className="stat-icon primary">
            <PackageIcon size={24} />
          </div>
          <div className="stat-info">
            <h3>{stats.total}</h3>
            <p>إجمالي الطلبات</p>
            <span className="stat-percentage">اليوم المحدد: {dayTotal} طلب</span>
          </div>
        </div>
        <div
          className={`stat-card stat-card-clickable ${filter === 'searching_driver' ? 'is-selected' : ''}`}
          onClick={() => { setFilter(filter === 'searching_driver' ? 'all' : 'searching_driver'); setPage(1); }}
          title="تصفية الطلبات التي تبحث عن سائق"
        >
          <div className="stat-icon warning">
            <ClockIcon size={24} />
          </div>
          <div className="stat-info">
            <h3>{stats.active}</h3>
            <p>طلبات نشطة</p>
            <span className="stat-percentage">قيد البحث أو التوصيل حالياً</span>
          </div>
        </div>
        <div
          className={`stat-card stat-card-clickable ${filter === 'delivered' ? 'is-selected' : ''}`}
          onClick={() => { setFilter(filter === 'delivered' ? 'all' : 'delivered'); setPage(1); }}
          title="تصفية الطلبات المكتملة"
        >
          <div className="stat-icon success">
            <CheckCircleIcon size={24} />
          </div>
          <div className="stat-info">
            <h3>{stats.delivered}</h3>
            <p>تم التوصيل</p>
            <span className="stat-percentage">معدل الإكمال: {completionRate}%</span>
          </div>
        </div>
        <div
          className={`stat-card stat-card-clickable ${filter === 'cancelled' ? 'is-selected' : ''}`}
          onClick={() => { setFilter(filter === 'cancelled' ? 'all' : 'cancelled'); setPage(1); }}
          title="تصفية الطلبات الملغية"
        >
          <div className="stat-icon danger">
            <XCircleIcon size={24} />
          </div>
          <div className="stat-info">
            <h3>{stats.cancelled}</h3>
            <p>ملغية</p>
            <span className="stat-percentage">نسبة الإلغاء: {cancelRate}%</span>
          </div>
        </div>
      </div>

      <div className="table-container">
        <div className="card-header orders-filter-header">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, flex: '1 1 320px' }}>
            <span className="card-title">قائمة الطلبات</span>
            <div style={{ display: 'flex', alignItems: 'end', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '7px 12px', minWidth: 160 }}>
                <span style={{ display: 'block', color: '#64748b', fontSize: 11 }}>التاريخ</span>
                <strong style={{ display: 'block', fontSize: 15, color: '#0f172a', whiteSpace: 'nowrap' }}>{formatIraqDate(selectedDate)}</strong>
              </div>
              <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 10, padding: '7px 12px', minWidth: 94 }}>
                <span style={{ display: 'block', color: '#475569', fontSize: 11 }}>عدد الطلبات</span>
                <strong style={{ display: 'block', fontSize: 16, color: '#4f46e5' }}>{filteredTotal}</strong>
                {filteredTotal !== dayTotal && <span style={{ color: '#64748b', fontSize: 11 }}>من أصل {dayTotal}</span>}
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, color: '#475569', fontSize: 11 }}>
                اختيار تاريخ
                <input type="date" className="form-input" style={{ width: 'auto', minWidth: 145, padding: '6px 8px', fontSize: 12 }} value={dateFilter || selectedDate} max={todayDate || undefined} aria-label="اختيار تاريخ الطلبات" onChange={event => { setDateFilter(event.target.value); setPage(1); }} />
              </label>
            </div>
          </div>
          <div className="orders-filter-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {['all', 'searching_driver', 'delivered', 'cancelled'].map(f => (
              <button
                key={f}
                className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => { setFilter(f); setPage(1); }}
              >
                {f === 'all' ? 'الكل' : statusConfig[f]?.label || f}
              </button>
            ))}
            <span style={{ width: 1, height: 20, background: 'var(--border)', margin: '0 2px' }} />
            {[
              { id: 'all' as const, label: 'كل المركبات' },
              { id: 'bike' as const, label: 'دراجة' },
              { id: 'car' as const, label: 'سيارة' },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                className={`ux-pill ${vehicleFilter === v.id ? 'active' : ''}`}
                style={{ padding: '5px 11px', fontSize: 12 }}
                onClick={() => setVehicleFilter(v.id)}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>

        <table className="table">
          <thead>
            <tr>
              <th>رقم الطلب</th>
              <th>المطعم</th>
              <th>المركبة</th>
              <th>الملاحظات</th>
              <th>الحالة</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: '#9ca3af' }}>جاري التحميل...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6}>
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <PackageIcon size={48} />
                  </div>
                  <div className="empty-state-text">لا توجد طلبات مطابقة</div>
                  {vehicleFilter !== 'all' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ marginTop: 10 }}
                      onClick={() => setVehicleFilter('all')}
                    >
                      عرض كل المركبات
                    </button>
                  )}
                </div>
              </td></tr>
            ) : (
              filtered.map((order) => {
                const st = statusConfig[order.status] || { label: order.status, color: '#6b7280', bg: '#f3f4f6' };
                const notes = order.nearestLandmark && order.nearestLandmark.trim() && order.nearestLandmark.trim() !== 'لا يوجد'
                  ? order.nearestLandmark.trim()
                  : '-';
                const isCar = order.vehicleType === 'car';
                return (
                  <tr key={order.id} className="clickable-row" onClick={() => setViewOrder(order)}>
                    <td>
                      <span 
                        style={{ fontFamily: 'monospace', fontSize: 13, color: '#1d4ed8', cursor: 'pointer', textDecoration: 'underline', fontWeight: 'bold' }}
                      >
                        #{String(order.orderNumber || parseInt(order.id.replace(/-/g, '').slice(0, 8), 16)).slice(0, 6)}
                      </span>
                    </td>
                    <td><strong>{order.restaurant?.name || '-'}</strong></td>
                    <td>
                      <span className={`vehicle-badge ${isCar ? 'is-car' : 'is-bike'}`}>
                        {isCar ? 'سيارة' : 'دراجة'}
                      </span>
                    </td>
                    <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={notes}>{notes}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div>
                        <span className="badge" style={{ color: st.color, background: st.bg }}>{st.label}</span>
                        {order.driver && (
                          <div style={{ fontSize: 11, color: '#4b5563', marginTop: 4 }}>
                            السائق:{' '}
                            <span
                              style={{ cursor: 'pointer', textDecoration: 'underline', color: '#1d4ed8', fontWeight: 'bold' }}
                              onClick={() => setViewDriver(order.driver)}
                            >
                              {order.driver.name}
                            </span>
                          </div>
                        )}
                      </div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {['searching_driver', 'no_drivers_available'].includes(order.status) && canUpdate && (
                          <button className="btn btn-primary btn-sm" onClick={() => openManualAssign(order)}>
                            تعيين يدوي
                          </button>
                        )}
                        {order.driverId && ['assigned', 'arrived_at_restaurant', 'heading_to_customer'].includes(order.status) && canUpdate && (
                          <button className="btn btn-ghost btn-sm" onClick={() => openTransfer(order)}>
                            تحويل الطلب
                          </button>
                        )}
                        {!['delivered', 'cancelled'].includes(order.status) && canUpdate && (
                          <button 
                            className="btn btn-sm" 
                            style={{ 
                              background: '#fef2f2', 
                              color: '#dc2626', 
                              border: '1px solid #fca5a5', 
                              fontSize: 12, 
                              fontWeight: 700,
                              padding: '5px 12px',
                              borderRadius: 8,
                              cursor: 'pointer' 
                            }} 
                            onClick={() => handleCancelOrder(order)}
                          >
                            إلغاء الطلب
                          </button>
                        )}
                      </div>
                    </td>

                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ─── Mobile Order Cards (visible only on mobile via CSS) ─── */}
      <div className="mobile-order-cards" style={{ marginTop: 8 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 40, color: '#9ca3af' }}>جاري التحميل...</div>
        ) : filtered.length === 0 ? (
          <div className="mobile-order-card" style={{ textAlign: 'center', padding: 40, color: '#9ca3af' }}>
            <div style={{ fontSize: 40, marginBottom: 8 }}></div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>لا توجد طلبات</div>
          </div>
        ) : (
          filtered.map((order) => {
            const st = statusConfig[order.status] || { label: order.status, color: '#6b7280', bg: '#f3f4f6' };
            const orderNum = String(order.orderNumber || parseInt(order.id.replace(/-/g, '').slice(0, 8), 16)).slice(0, 6);
            return (
              <div key={`m-${order.id}`} className="mobile-order-card">
                <div className="mobile-order-card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="mobile-order-card-num"
                      onClick={() => setViewOrder(order)}
                      style={{ cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      #{orderNum}
                    </span>
                    <span className={`vehicle-badge ${order.vehicleType === 'car' ? 'is-car' : 'is-bike'}`}>
                      {order.vehicleType === 'car' ? 'سيارة' : 'دراجة'}
                    </span>
                  </div>
                  <span className="badge" style={{ color: st.color, background: st.bg, fontSize: 11 }}>{st.label}</span>
                </div>
                <div className="mobile-order-card-body">
                  <div className="mobile-order-field" style={{ gridColumn: 'span 2' }}>
                    <span className="mobile-order-field-label">المطعم</span>
                    <span className="mobile-order-field-value">{order.restaurant?.name || '-'}</span>
                  </div>
                  {order.nearestLandmark && order.nearestLandmark.trim() && order.nearestLandmark.trim() !== 'لا يوجد' && (
                    <div className="mobile-order-field" style={{ gridColumn: 'span 2' }}>
                      <span className="mobile-order-field-label">الملاحظات</span>
                      <span className="mobile-order-field-value">{order.nearestLandmark.trim()}</span>
                    </div>
                  )}
                  {order.driver && (
                    <div className="mobile-order-field" style={{ gridColumn: 'span 2' }}>
                      <span className="mobile-order-field-label">السائق</span>
                      <span
                        className="mobile-order-field-value"
                        style={{ color: '#1d4ed8', cursor: 'pointer', textDecoration: 'underline' }}
                        onClick={() => setViewDriver(order.driver)}
                      >
                        {order.driver.name}
                      </span>
                    </div>
                  )}
                </div>
                <div className="mobile-order-card-actions">
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setViewOrder(order)}
                    style={{ flex: 1, justifyContent: 'center' }}
                  >
                    عرض التفاصيل
                  </button>
                  {['searching_driver', 'no_drivers_available'].includes(order.status) && canUpdate && (
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => openManualAssign(order)}
                      style={{ flex: 1, justifyContent: 'center' }}
                    >
                      تعيين يدوي
                    </button>
                  )}
                  {order.driverId && ['assigned', 'arrived_at_restaurant', 'heading_to_customer'].includes(order.status) && canUpdate && (
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => openTransfer(order)}
                      style={{ flex: 1, justifyContent: 'center' }}
                    >
                      تحويل
                    </button>
                  )}
                  {!['delivered', 'cancelled'].includes(order.status) && canUpdate && (
                    <button
                      className="btn btn-sm"
                      style={{
                        flex: 1,
                        justifyContent: 'center',
                        background: '#fef2f2',
                        color: '#dc2626',
                        border: '1px solid #fca5a5',
                        fontWeight: 700,
                        borderRadius: 8,
                      }}
                      onClick={() => handleCancelOrder(order)}
                    >
                      إلغاء
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: '16px 4px', direction: 'rtl' }}>
        <span style={{ color: '#64748b', fontSize: 13 }}>
          {`طلبات ${formatIraqDate(selectedDate)}: ${filteredTotal}${filteredTotal !== dayTotal ? ` من أصل ${dayTotal}` : ''} طلب`}
        </span>
        {pageCount > 1 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} aria-label="صفحات الطلبات">
            <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => { setDateFilter(pageDates[page - 2]); setPage(page - 1); }}>السابق</button>
            {Array.from({ length: pageCount }, (_, index) => index + 1)
              .filter(number => number === 1 || number === pageCount || Math.abs(number - page) <= 2)
              .map(number => (
                <button key={number} className={`btn btn-sm ${number === page ? 'btn-primary' : 'btn-ghost'}`} aria-current={number === page ? 'page' : undefined} title={formatIraqDate(pageDates[number - 1])} onClick={() => { setDateFilter(pageDates[number - 1]); setPage(number); }}>{number}</button>
              ))}
            <button className="btn btn-ghost btn-sm" disabled={page >= pageCount} onClick={() => { setDateFilter(pageDates[page]); setPage(page + 1); }}>التالي</button>
          </div>
        )}
      </div>

      {selectedOrder && (
        <div className="modal-overlay" onClick={() => setSelectedOrder(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-title">تعيين سائق يدوياً</div>
            <div className="modal-subtitle">يمكن تعيين طلب ثالث يدوياً لسائق يحمل طلبين. يتوقف العرض التلقائي عند طلبين.</div>

            {assignLoading ? (
              <div style={{ padding: 24, textAlign: 'center' }}>جاري تحميل السائقين...</div>
            ) : drivers.length === 0 ? (
              <div className="empty-state" style={{ padding: 30 }}>
                <div className="empty-state-icon">
                  <TruckIcon size={48} />
                </div>
                <div className="empty-state-text">لا يوجد سائقون مؤهلون للتعيين حالياً</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '50vh', overflowY: 'auto' }}>
                {drivers.map(driver => {
                  const selected = orders.find((order) => order.id === selectedOrder);
                  const required = Number(selected?.driverDeduction || 0) + Number(selected?.restaurantCommission || 0);
                  const insufficientBalance = Number(driver.walletBalance) < Number(driver.committedBalance || 0) + required;
                  return (
                  <div key={driver.id} className="driver-card">
                    <div className="driver-info">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h4 style={{ margin: 0 }}>{driver.name}</h4>
                        <span className={`vehicle-badge ${driver.vehicleType === 'car' ? 'is-car' : 'is-bike'}`}>
                          {driver.vehicleType === 'car' ? 'سيارة' : 'دراجة'}
                        </span>
                      </div>
                      <p>{driver.phone} — الرصيد: {driver.walletBalance} د.ع — طلبات نشطة: {driver.activeOrdersCount || 0} من 3</p>
                      {Number(driver.activeOrdersCount || 0) >= 2 && <p style={{ color: '#b45309' }}>تعيين استثنائي: سيكون هذا الطلب الثالث</p>}
                      {insufficientBalance && <p style={{ color: '#dc2626' }}>الرصيد لا يكفي للطلبات النشطة وهذا الطلب</p>}
                    </div>
                    {canUpdate && (
                      <button className="btn btn-success btn-sm" disabled={assignBusy || insufficientBalance} onClick={() => handleAssign(selectedOrder, driver.id)}>
                        تعيين
                      </button>
                    )}
                  </div>
                  );
                })}
              </div>
            )}

            <div className="modal-actions">
              <button className="btn btn-ghost" disabled={assignBusy} onClick={() => setSelectedOrder(null)}>إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {transferOrder && (
        <div className="modal-overlay" onClick={() => { if (!transferBusy) setTransferOrder(null); }}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-title">تحويل الطلب #{transferOrder.orderNumber || transferOrder.id.slice(0, 8)}</div>
            <div className="modal-subtitle">
              السائق الحالي: {transferOrder.driver?.name || '-'} · الحالة: {statusConfig[transferOrder.status]?.label || transferOrder.status}
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '12px 0' }}>
              اختر سائقاً متاحاً من محافظة الطلب. ستبقى حالة الطلب وبيانات الزبون كما هي.
            </p>
            {transferLoading ? (
              <div style={{ padding: 24, textAlign: 'center' }}>جاري تحميل السائقين...</div>
            ) : transferDrivers.length === 0 ? (
              <div className="empty-state" style={{ padding: 24 }}>لا يوجد سائقون متاحون للتحويل حالياً</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '50vh', overflowY: 'auto' }}>
                {transferDrivers.map(driver => (
                  <div key={driver.id} className="driver-card">
                    <div className="driver-info">
                      <h4>{driver.name}</h4>
                      <p>{driver.phone} — الرصيد: {driver.walletBalance} د.ع</p>
                    </div>
                    <button className="btn btn-primary btn-sm" disabled={transferBusy} onClick={() => handleTransfer(driver)}>
                      تحويل
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="modal-actions">
              <button className="btn btn-ghost" disabled={transferBusy} onClick={() => setTransferOrder(null)}>إغلاق</button>
            </div>
          </div>
        </div>
      )}

      {viewDriver && (
        <div className="modal-overlay" onClick={() => setViewDriver(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-title">تفاصيل السائق</div>
            <div className="modal-subtitle">معلومات شريك التوصيل</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '10px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f3f4f6', paddingBottom: 8 }}>
                <span style={{ color: '#9ca3af' }}>الاسم:</span>
                <strong>{viewDriver.name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f3f4f6', paddingBottom: 8 }}>
                <span style={{ color: '#9ca3af' }}>رقم الهاتف:</span>
                <strong style={{ direction: 'ltr' }}>{viewDriver.phone}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f3f4f6', paddingBottom: 8 }}>
                <span style={{ color: '#9ca3af' }}>الرصيد بالمحفظة:</span>
                <strong>{viewDriver.walletBalance ? `${viewDriver.walletBalance} د.ع` : '0 د.ع'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f3f4f6', paddingBottom: 8 }}>
                <span style={{ color: '#9ca3af' }}>حالة الحساب:</span>
                <span className={`badge ${viewDriver.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                  {viewDriver.status === 'active' ? 'نشط' : 'معلق'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f3f4f6', paddingBottom: 8 }}>
                <span style={{ color: '#9ca3af' }}>التوفر الحالي:</span>
                <strong style={{ color: viewDriver.availabilityStatus === 'available' ? '#10b981' : '#f59e0b' }}>
                  {viewDriver.availabilityStatus === 'available' ? 'متاح' : viewDriver.availabilityStatus === 'on_delivery' ? 'في مهمة' : 'غير متصل'}
                </strong>
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setViewDriver(null)}>إغلاق</button>
            </div>
          </div>
        </div>
      )}

      {viewOrder && (
        <div className="modal-overlay" onClick={() => setViewOrder(null)}>
          <div className="modal-content" style={{ maxWidth: 500 }} onClick={e => e.stopPropagation()}>
            <div className="modal-title">تفاصيل الطلب #{String(viewOrder.orderNumber || parseInt(viewOrder.id.replace(/-/g, '').slice(0, 8), 16)).slice(0, 6)}</div>
            <div className="modal-subtitle">عرض كامل لبيانات وحالة الطلب</div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, maxHeight: '60vh', overflowY: 'auto', padding: '10px 0' }}>
              <div style={{ borderBottom: '1px solid #f3f4f6', paddingBottom: 6 }}>
                <div style={{ color: '#9ca3af', fontSize: 12 }}>المطعم</div>
                <strong>{viewOrder.restaurant?.name || '-'}</strong>
              </div>
              <div style={{ borderBottom: '1px solid #f3f4f6', paddingBottom: 6 }}>
                <div style={{ color: '#9ca3af', fontSize: 12 }}>نوع المركبة</div>
                <span className={`vehicle-badge ${viewOrder.vehicleType === 'car' ? 'is-car' : 'is-bike'}`} style={{ marginTop: 4 }}>
                  {viewOrder.vehicleType === 'car' ? 'سيارة' : 'دراجة'}
                </span>
              </div>
              <div style={{ borderBottom: '1px solid #f3f4f6', paddingBottom: 6 }}>
                <div style={{ color: '#9ca3af', fontSize: 12 }}>خصم السائق</div>
                <strong>{viewOrder.driverDeduction} د.ع</strong>
              </div>
              <div style={{ borderBottom: '1px solid #f3f4f6', paddingBottom: 6, gridColumn: 'span 2' }}>
                <div style={{ color: '#9ca3af', fontSize: 12 }}>الملاحظات</div>
                <strong>
                  {viewOrder.nearestLandmark && viewOrder.nearestLandmark.trim() && viewOrder.nearestLandmark.trim() !== 'لا يوجد'
                    ? viewOrder.nearestLandmark.trim()
                    : '-'}
                </strong>
              </div>
              <div style={{ borderBottom: '1px solid #f3f4f6', paddingBottom: 6, gridColumn: 'span 2' }}>
                <div style={{ color: '#9ca3af', fontSize: 12 }}>الحالة الحالية</div>
                <span className="badge" style={{ color: statusConfig[viewOrder.status]?.color, background: statusConfig[viewOrder.status]?.bg }}>
                  {statusConfig[viewOrder.status]?.label || viewOrder.status}
                </span>
              </div>
              {viewOrder.driver && (
                <div style={{ borderBottom: '1px solid #f3f4f6', paddingBottom: 6, gridColumn: 'span 2' }}>
                  <div style={{ color: '#9ca3af', fontSize: 12 }}>السائق المعين</div>
                  <strong style={{ color: '#1d4ed8', cursor: 'pointer', textDecoration: 'underline' }} onClick={() => { setViewDriver(viewOrder.driver); setViewOrder(null); }}>
                    {viewOrder.driver.name} ({viewOrder.driver.phone})
                  </strong>
                </div>
              )}
              
              <div style={{ gridColumn: 'span 2', marginTop: 8 }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: 13, color: '#374151' }}>المخطط الزمني للطلب</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, paddingRight: 10, borderRight: '2px solid #e5e7eb' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <CalendarIcon size={12} />
                    <span>تاريخ الإنشاء: {new Date(viewOrder.createdAt).toLocaleString('ar-IQ')}</span>
                  </div>
                  {viewOrder.assignedAt && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <TruckIcon size={12} />
                      <span>وقت التعيين: {new Date(viewOrder.assignedAt).toLocaleString('ar-IQ')}</span>
                    </div>
                  )}
                  {viewOrder.arrivedRestaurantAt && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <StoreIcon size={12} />
                      <span>الوصول للمطعم: {new Date(viewOrder.arrivedRestaurantAt).toLocaleString('ar-IQ')}</span>
                    </div>
                  )}
                  {viewOrder.pickedUpAt && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <PackageIcon size={12} />
                      <span>استلام الطلب: {new Date(viewOrder.pickedUpAt).toLocaleString('ar-IQ')}</span>
                    </div>
                  )}
                  {viewOrder.deliveredAt && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <CheckCircleIcon size={12} style={{ color: '#10b981' }} />
                      <span>تم التوصيل: {new Date(viewOrder.deliveredAt).toLocaleString('ar-IQ')}</span>
                    </div>
                  )}
                  {viewOrder.cancelledAt && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <XCircleIcon size={12} style={{ color: '#ef4444' }} />
                      <span>تم الإلغاء: {new Date(viewOrder.cancelledAt).toLocaleString('ar-IQ')}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setViewOrder(null)}>إغلاق</button>
            </div>
          </div>
        </div>
      )}
    </div>

  );
}
