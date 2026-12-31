import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { driversAPI, walletAPI, BACKEND_BASE_URL } from '../services/api';
import { TruckIcon, CheckCircleIcon, RadioIcon, ActivityIcon, WalletIcon, UserIcon, EditIcon, CameraIcon, TrashIcon } from '../components/common/Icons';
import { formatInputPrice, parseInputPrice, formatPrice, formatCurrency } from '../utils/formatters';
import { useSearch } from '../hooks/useSearch';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import IqdDenominationPicker from '../components/common/IqdDenominationPicker';
import io from 'socket.io-client';

const GiftIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 12 20 22 4 22 4 12"></polyline>
    <rect x="2" y="7" width="20" height="5"></rect>
    <line x1="12" y1="22" x2="12" y2="7"></line>
    <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"></path>
    <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"></path>
  </svg>
);

const socket = io(BACKEND_BASE_URL);

export default function DriversPage() {
  const navigate = useNavigate();
  const { searchQuery } = useSearch();
  const { user } = useAuth();
  const toast = useToast();
  const canUpdate = user?.role === 'admin' || user?.permissions?.drivers?.update === true;
  const canReward = user?.role === 'admin' || user?.permissions?.wallet?.update === true;

  const [drivers, setDrivers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [quickFilter, setQuickFilter] = useState<'all' | 'bike' | 'car' | 'available' | 'on_delivery' | 'suspended'>('all');
  const [localSearch, setLocalSearch] = useState<string>('');
  const [selectedDriver, setSelectedDriver] = useState<any | null>(null);
  const [rewardAmount, setRewardAmount] = useState<string>('');
  const [rewardMessage, setRewardMessage] = useState<string>('مبروك لقد حصلت على مكافئه');
  const [submittingReward, setSubmittingReward] = useState<boolean>(false);
  const [actionTab, setActionTab] = useState<'recharge' | 'reward'>('reward');
  const [rechargeAmount, setRechargeAmount] = useState<string>('');
  const [submittingRecharge, setSubmittingRecharge] = useState<boolean>(false);
  const [viewingDriverDetailsId, setViewingDriverDetailsId] = useState<string | null>(null);
  const [driverDetailsData, setDriverDetailsData] = useState<any | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);

  // ─── Driver Edit, Delete & Photo Upload State ───
  const [editingDriver, setEditingDriver] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    password: '',
    vehicleType: 'bike',
    canAcceptBikeOrders: false,
  });
  const [submittingEdit, setSubmittingEdit] = useState<boolean>(false);
  const [uploadingDriverId, setUploadingDriverId] = useState<string | null>(null);
  const [togglingBikeDriverId, setTogglingBikeDriverId] = useState<string | null>(null);

  // ─── Driver Delete State ───
  const [deletingDriver, setDeletingDriver] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const handleDeleteDriver = async () => {
    if (!deletingDriver) return;
    setIsDeleting(true);
    try {
      await driversAPI.delete(deletingDriver.id);
      const deletedName = deletingDriver.name;
      setDrivers(prev => prev.filter(d => d.id !== deletingDriver.id));
      setDeletingDriver(null);
      toast.success(`تم حذف حساب السائق "${deletedName}" بنجاح`);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'حدث خطأ أثناء حذف السائق');
    } finally {
      setIsDeleting(false);
    }
  };

  const loadDriverDetails = async (id: string) => {
    setLoadingDetails(true);
    try {
      const { data } = await driversAPI.getDetails(id);
      setDriverDetailsData(data);
      setSelectedDriver(data.driver);
    } catch (err) {
      toast.error('فشل تحميل تفاصيل السائق');
    } finally {
      setLoadingDetails(false);
    }
  };

  const { activeGovernorateId } = useAuth();

  useEffect(() => {
    loadDrivers();

    // الاستماع الفوري لتحديث توفر السائقين
    socket.on('driver_availability_changed', (data: { driverId: string; status: string }) => {
      setDrivers(prev => prev.map(d =>
        d.id === data.driverId
          ? { ...d, availabilityStatus: data.status }
          : d
      ));
    });

    return () => {
      socket.off('driver_availability_changed');
    };
  }, [activeGovernorateId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingDriver && !submittingEdit) setEditingDriver(null);
        if (deletingDriver && !isDeleting) setDeletingDriver(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingDriver, submittingEdit, deletingDriver, isDeleting]);

  const loadDrivers = async () => {
    try {
      const { data } = await driversAPI.getAll();
      setDrivers(data);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: string, driverName?: string) => {
    const newStatus = currentStatus === 'active' ? 'suspended' : 'active';
    try {
      await driversAPI.updateStatus(id, newStatus);
      setDrivers(prev => prev.map(d => (d.id === id ? { ...d, status: newStatus } : d)));
      toast.success(
        newStatus === 'active'
          ? `تم تفعيل حساب السائق ${driverName || ''}`
          : `تم إيقاف حساب السائق ${driverName || ''}`
      );
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'فشل تغيير حالة السائق');
    }
  };

  const handleToggleAcceptBikeOrders = async (driver: any) => {
    if (!canUpdate || togglingBikeDriverId === driver.id) return;
    const nextValue = !driver.canAcceptBikeOrders;
    const otherVehicleLabel = driver.vehicleType === 'car' ? 'الدراجات' : 'السيارات';
    setTogglingBikeDriverId(driver.id);
    setDrivers(prev =>
      prev.map(d => (d.id === driver.id ? { ...d, canAcceptBikeOrders: nextValue } : d))
    );
    try {
      await driversAPI.update(driver.id, { canAcceptBikeOrders: nextValue });
      toast.success(
        nextValue
          ? `تم تفعيل استلام طلبات ${otherVehicleLabel} للسائق ${driver.name}`
          : `تم إيقاف استلام طلبات ${otherVehicleLabel} للسائق ${driver.name}`
      );
    } catch (err: any) {
      setDrivers(prev =>
        prev.map(d => (d.id === driver.id ? { ...d, canAcceptBikeOrders: !nextValue } : d))
      );
      toast.error(err.response?.data?.message || 'فشل تحديث صلاحية استلام الطلبات');
    } finally {
      setTogglingBikeDriverId(null);
    }
  };

  const handlePhotoUpload = async (driverId: string, file: File) => {
    if (!file) return;
    setUploadingDriverId(driverId);
    try {
      await driversAPI.uploadPhoto(driverId, file);
      await loadDrivers();
      if (viewingDriverDetailsId === driverId) {
        await loadDriverDetails(driverId);
      }
      toast.success('تم تحديث صورة السائق بنجاح');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'فشل تحميل الصورة');
    } finally {
      setUploadingDriverId(null);
    }
  };

  const handleSaveDriverEdit = async () => {
    if (!editingDriver) return;
    setSubmittingEdit(true);
    try {
      const payload: any = {
        name: editForm.name,
        phone: editForm.phone,
        vehicleType: editForm.vehicleType,
        canAcceptBikeOrders: editForm.canAcceptBikeOrders,
      };
      if (editForm.password.trim()) {
        payload.password = editForm.password;
      }
      await driversAPI.update(editingDriver.id, payload);
      await loadDrivers();
      if (viewingDriverDetailsId === editingDriver.id) {
        await loadDriverDetails(editingDriver.id);
      }
      setEditingDriver(null);
      toast.success('تم تحديث بيانات السائق بنجاح');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'فشل تحديث البيانات');
    } finally {
      setSubmittingEdit(false);
    }
  };

  const handleReward = async () => {
    if (!selectedDriver || !rewardAmount) return;
    setSubmittingReward(true);
    try {
      const { data } = await walletAPI.rewardDriver(selectedDriver.id, parseInputPrice(rewardAmount), rewardMessage);
      setSelectedDriver({ ...selectedDriver, walletBalance: data.balance });
      loadDrivers();
      toast.success('تمت إضافة المكافأة إلى محفظة السائق وإرسال الإشعار بنجاح');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'فشل إضافة المكافأة');
    } finally {
      setSubmittingReward(false);
    }
  };

  const handleRecharge = async () => {
    if (!selectedDriver || !rechargeAmount) return;
    const confirmMessage = `هل انت متاكد من شحن محفظة السائق ${selectedDriver.name} بقيمة ${formatCurrency(rechargeAmount)}؟`;
    if (!window.confirm(confirmMessage)) return;

    setSubmittingRecharge(true);
    try {
      const defaultMessage = `تم شحن محفظتك بمبلغ ${formatCurrency(rechargeAmount)}`;
      const { data } = await walletAPI.rewardDriver(selectedDriver.id, parseInputPrice(rechargeAmount), defaultMessage);
      setSelectedDriver({ ...selectedDriver, walletBalance: data.balance });
      loadDrivers();
      toast.success('تم شحن محفظة السائق بنجاح');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'فشل شحن المحفظة');
    } finally {
      setSubmittingRecharge(false);
    }
  };

  const stats = {
    total: drivers.length,
    active: drivers.filter(d => d.status === 'active').length,
    available: drivers.filter(d => d.availabilityStatus === 'available').length,
    onDelivery: drivers.filter(d => d.availabilityStatus === 'on_delivery').length,
    bikes: drivers.filter(d => (d.vehicleType || 'bike') !== 'car').length,
    cars: drivers.filter(d => d.vehicleType === 'car').length,
    suspended: drivers.filter(d => d.status !== 'active').length,
  };

  const effectiveSearch = (localSearch.trim() || searchQuery.trim()).toLowerCase();

  const filteredDrivers = drivers.filter((d) => {
    if (quickFilter === 'bike' && d.vehicleType === 'car') return false;
    if (quickFilter === 'car' && d.vehicleType !== 'car') return false;
    if (quickFilter === 'available' && d.availabilityStatus !== 'available') return false;
    if (quickFilter === 'on_delivery' && d.availabilityStatus !== 'on_delivery') return false;
    if (quickFilter === 'suspended' && d.status === 'active') return false;

    if (!effectiveSearch) return true;
    return (
      (d.name || '').toLowerCase().includes(effectiveSearch) ||
      (d.phone || '').toLowerCase().includes(effectiveSearch)
    );
  });

  const availConfig: Record<string, { label: string; cls: string }> = {
    available: { label: 'متاح', cls: 'badge-success' },
    on_delivery: { label: 'في مهمة', cls: 'badge-warning' },
    offline: { label: 'غير متاح', cls: 'badge-gray' },
  };

  if (viewingDriverDetailsId) {
    if (loadingDetails || !driverDetailsData) {
      return (
        <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
          <h3>جاري تحميل تفاصيل السائق...</h3>
        </div>
      );
    }

    const { driver, stats: driverStats, orders: driverOrders, transactions: driverTx } = driverDetailsData;

    return (
      <div>
        {/* Back navigation & Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <button
              onClick={() => {
                setViewingDriverDetailsId(null);
                setDriverDetailsData(null);
                setSelectedDriver(null);
              }}
              className="btn btn-ghost btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 'bold' }}
            >
              ← العودة للقائمة
            </button>

            {/* Interactive Profile Photo */}
            <div
              style={{
                position: 'relative',
                width: 48,
                height: 48,
                borderRadius: '50%',
                overflow: 'hidden',
                border: '2px solid #3b82f6',
                cursor: 'pointer',
                flexShrink: 0,
                boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
              }}
              onClick={() => document.getElementById(`details-photo-input-${driver.id}`)?.click()}
              title="اضغط لتغيير صورة السائق"
            >
              {driver.photo ? (
                <img src={`${BACKEND_BASE_URL}${driver.photo}`} alt={driver.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ width: '100%', height: '100%', backgroundColor: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1e293b', fontWeight: 'bold', fontSize: 18 }}>
                  {driver.name?.charAt(0) || 'ك'}
                </div>
              )}
              <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2px 0' }}>
                <CameraIcon size={12} />
              </div>
            </div>
            <input
              type="file"
              id={`details-photo-input-${driver.id}`}
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handlePhotoUpload(driver.id, e.target.files[0]);
                }
              }}
            />

            <div>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>تفاصيل السائق: {driver.name}</h2>
              <span className={`badge ${driver.status === 'active' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: 11, marginTop: 4 }}>
                {driver.status === 'active' ? 'نشط' : 'معلق'}
              </span>
            </div>
          </div>

          {canUpdate && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  backgroundColor: '#eff6ff',
                  color: '#1d4ed8',
                  border: '1px solid #bfdbfe',
                  fontWeight: 'bold',
                  borderRadius: 6,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
                onClick={() => {
                  setEditingDriver(driver);
                  setEditForm({
                    name: driver.name,
                    phone: driver.phone,
                    password: '',
                    vehicleType: driver.vehicleType === 'car' ? 'car' : 'bike',
                    canAcceptBikeOrders: Boolean(driver.canAcceptBikeOrders),
                  });
                }}
              >
                <EditIcon size={14} />
                <span>تعديل البيانات</span>
              </button>
              <button
                type="button"
                className={`btn btn-sm ${driver.status === 'active' ? 'btn-danger' : 'btn-success'}`}
                onClick={async () => {
                  const newStatus = driver.status === 'active' ? 'suspended' : 'active';
                  await driversAPI.updateStatus(driver.id, newStatus);
                  loadDriverDetails(driver.id);
                  loadDrivers();
                }}
              >
                {driver.status === 'active' ? 'تعليق الحساب' : 'تفعيل الحساب'}
              </button>
            </div>
          )}
        </div>

        {/* Stats Row */}
        <div className="stats-grid" style={{ marginBottom: 24 }}>
          <div className="stat-card">
            <div className="stat-icon primary">
              <TruckIcon size={24} />
            </div>
            <div className="stat-info">
              <h3>{driverStats.today.count} طلب</h3>
              <p>طلبات اليوم</p>
              <strong style={{ color: 'rgba(255, 255, 255, 0.95)', fontSize: 16 }}>{driverStats.today.earnings} د.ع</strong>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon success">
              <CheckCircleIcon size={24} />
            </div>
            <div className="stat-info">
              <h3>{driverStats.week.count} طلب</h3>
              <p>طلبات هذا الأسبوع</p>
              <strong style={{ color: 'var(--success)', fontSize: 16 }}>{formatCurrency(driverStats.week.earnings)}</strong>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon warning">
              <RadioIcon size={24} />
            </div>
            <div className="stat-info">
              <h3>{driverStats.month.count} طلب</h3>
              <p>طلبات هذا الشهر</p>
              <strong style={{ color: 'var(--warning)', fontSize: 16 }}>{formatCurrency(driverStats.month.earnings)}</strong>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon info">
              <WalletIcon size={24} />
            </div>
            <div className="stat-info">
              <h3>{formatCurrency(driver.walletBalance)}</h3>
              <p>رصيد المحفظة الحالي</p>
              <strong style={{ color: 'var(--primary)', fontSize: 16 }}>إجمالي: {driverStats.allTime.count} طلب</strong>
            </div>
          </div>
        </div>

        {/* Two column layout */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 2fr', gap: 24 }}>

          {/* Right column: Wallet management & Details info */}
          <div className="card">
            <h3 style={{ marginTop: 0, borderBottom: '1px solid #f1f5f9', paddingBottom: 12 }}>إدارة رصيد المحفظة</h3>

            {canReward && <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <IqdDenominationPicker
                compact
                title="اختر فئة العملة للمكافأة"
                selectedAmount={parseInputPrice(rewardAmount) || 0}
                onSelect={(val) => setRewardAmount(formatInputPrice(val))}
              />
              <div>
                <label style={{ fontSize: 11, color: '#6b7280', display: 'block', marginBottom: 4 }}>قيمة المكافأة (د.ع)</label>
                <input
                  type="text"
                  value={rewardAmount}
                  onChange={(e) => setRewardAmount(formatInputPrice(e.target.value))}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    color: '#1e293b',
                    fontSize: 14,
                    fontWeight: 'bold'
                  }}
                  placeholder="مثال: 5000"
                />
              </div>

              <div>
                <label style={{ fontSize: 11, color: '#6b7280', display: 'block', marginBottom: 4 }}>نص إشعار المكافأة للمستلم</label>
                <input
                  type="text"
                  value={rewardMessage}
                  onChange={(e) => setRewardMessage(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    color: '#1e293b',
                    fontSize: 13
                  }}
                  placeholder="اكتب رسالة الإشعار هنا..."
                />
              </div>

              <button
                type="button"
                className="btn btn-success"
                onClick={async () => {
                  await handleReward();
                  loadDriverDetails(driver.id);
                }}
                disabled={submittingReward || !rewardAmount || parseInputPrice(rewardAmount) <= 0}
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: 8,
                  fontWeight: 'bold',
                  fontSize: 14,
                  marginTop: 8,
                  backgroundColor: '#10b981',
                  color: 'white',
                  border: 'none',
                  cursor: (!rewardAmount || parseInputPrice(rewardAmount) <= 0) ? 'not-allowed' : 'pointer'
                }}
              >
                {submittingReward ? 'جاري منح المكافأة...' : `منح مكافأة ${rewardAmount ? `بقيمة ${rewardAmount} د.ع` : ''}`}
              </button>
            </div>}

            <div style={{ marginTop: canReward ? 24 : 0 }}>
              <h4 style={{ margin: '0 0 12px 0' }}>معلومات السائق الفنية</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                <div><strong>الهاتف:</strong> <span style={{ direction: 'ltr', display: 'inline-block' }}>{driver.phone}</span></div>
                <div><strong>حالة التوفر:</strong> {availConfig[driver.availabilityStatus]?.label || driver.availabilityStatus}</div>
                <div><strong>تاريخ الانضمام:</strong> {new Date(driver.createdAt).toLocaleDateString('ar-IQ')}</div>
              </div>
            </div>
          </div>

          {/* Left column: Driver's recent orders & transactions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div className="card">
              <h3 style={{ marginTop: 0, marginBottom: 16 }}>الطلبات الأخيرة</h3>
              <table className="table" style={{ fontSize: 13 }}>
                <thead>
                  <tr>
                    <th>رقم الطلب</th>
                    <th>المطعم</th>
                    <th>القيمة</th>
                    <th>التوصيل</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {driverOrders.length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', padding: 20 }}>لا توجد طلبات بعد</td></tr>
                  ) : (
                    driverOrders.map((o: any) => (
                      <tr key={o.id}>
                        <td>#{o.orderNumber || 'غير محدد'}</td>
                        <td>{o.restaurant?.name || 'غير معروف'}</td>
                        <td>{o.orderValue} د.ع</td>
                        <td>{o.deliveryPrice} د.ع</td>
                        <td>
                          <span className={`badge ${o.status === 'delivered' ? 'badge-success' : o.status === 'cancelled' ? 'badge-danger' : 'badge-warning'}`}>
                            {o.status === 'delivered' ? 'تم التوصيل' : o.status === 'cancelled' ? 'ملغي' : 'قيد التوصيل'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0, marginBottom: 16 }}>الحركات المالية الأخيرة</h3>
              <table className="table" style={{ fontSize: 13 }}>
                <thead>
                  <tr>
                    <th>نوع الحركة</th>
                    <th>المبلغ</th>
                    <th>الرصيد بعد الحركة</th>
                    <th>التاريخ</th>
                  </tr>
                </thead>
                <tbody>
                  {driverTx.length === 0 ? (
                    <tr><td colSpan={4} style={{ textAlign: 'center', padding: 20 }}>لا توجد عمليات سابقة</td></tr>
                  ) : (
                    driverTx.map((t: any) => (
                      <tr key={t.id}>
                        <td>
                          <span style={{ color: t.type === 'recharge' ? '#10b981' : '#ef4444', fontWeight: 'bold' }}>
                            {t.type === 'recharge' ? 'شحن / مكافأة' : 'استقطاع طلب'}
                          </span>
                        </td>
                        <td>{t.amount} د.ع</td>
                        <td>{t.balanceAfter} د.ع</td>
                        <td>{new Date(t.createdAt).toLocaleString('ar-IQ')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>

      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1>السائقون</h1>
        <button className="btn btn-ghost btn-sm" onClick={loadDrivers}>تحديث</button>
      </div>

      <div className="stats-grid">
        <div
          className={`stat-card stat-card-clickable ${quickFilter === 'all' ? 'is-selected' : ''}`}
          onClick={() => setQuickFilter('all')}
          title="عرض جميع السائقين"
        >
          <div className="stat-icon primary">
            <TruckIcon size={24} />
          </div>
          <div className="stat-info"><h3>{stats.total}</h3><p>إجمالي السائقين</p></div>
        </div>
        <div
          className={`stat-card stat-card-clickable ${quickFilter === 'car' ? 'is-selected' : ''}`}
          onClick={() => setQuickFilter(quickFilter === 'car' ? 'all' : 'car')}
          title="عرض سائقي السيارات"
        >
          <div className="stat-icon success">
            <CheckCircleIcon size={24} />
          </div>
          <div className="stat-info">
            <h3>{stats.active}</h3>
            <p>نشطون ({stats.bikes} دراجة · {stats.cars} سيارة)</p>
          </div>
        </div>
        <div
          className={`stat-card stat-card-clickable ${quickFilter === 'available' ? 'is-selected' : ''}`}
          onClick={() => setQuickFilter(quickFilter === 'available' ? 'all' : 'available')}
          title="تصفية المتاحين الآن"
        >
          <div className="stat-icon info">
            <RadioIcon size={24} />
          </div>
          <div className="stat-info"><h3>{stats.available}</h3><p>متاحون الآن</p></div>
        </div>
        <div
          className={`stat-card stat-card-clickable ${quickFilter === 'on_delivery' ? 'is-selected' : ''}`}
          onClick={() => setQuickFilter(quickFilter === 'on_delivery' ? 'all' : 'on_delivery')}
          title="تصفية السائقين في مهمة"
        >
          <div className="stat-icon warning">
            <ActivityIcon size={24} />
          </div>
          <div className="stat-info"><h3>{stats.onDelivery}</h3><p>في مهمة</p></div>
        </div>
      </div>

      <div className="table-container">
        <div className="ux-toolbar">
          <div className="ux-filter-pills">
            {[
              { id: 'all' as const, label: 'الكل', count: stats.total },
              { id: 'bike' as const, label: 'دراجات', count: stats.bikes },
              { id: 'car' as const, label: 'سيارات', count: stats.cars },
              { id: 'available' as const, label: 'متاحون', count: stats.available },
              { id: 'on_delivery' as const, label: 'في مهمة', count: stats.onDelivery },
              { id: 'suspended' as const, label: 'موقوفون', count: stats.suspended },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`ux-pill ${quickFilter === item.id ? 'active' : ''}`}
                onClick={() => setQuickFilter(item.id)}
              >
                <span>{item.label}</span>
                <span className="ux-pill-count">{item.count}</span>
              </button>
            ))}
          </div>

          <div className="ux-search-input-wrap">
            <input
              type="text"
              className="ux-search-input"
              placeholder="بحث باسم السائق أو رقم الهاتف..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
            />
            {localSearch && (
              <button
                type="button"
                className="ux-search-clear"
                aria-label="مسح البحث"
                onClick={() => setLocalSearch('')}
              >
                ×
              </button>
            )}
          </div>
        </div>

        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 64 }}>الصورة</th>
              <th>الاسم</th>
              <th>الهاتف</th>
              <th>المركبة / استلام المركبة الأخرى</th>
              <th>الرصيد</th>
              <th>الحالة</th>
              <th>التوفر</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40, color: '#9ca3af' }}>جاري التحميل...</td></tr>
            ) : filteredDrivers.length === 0 ? (
              <tr><td colSpan={8}>
                <div className="empty-state">
                  <div className="empty-state-icon" style={{ color: 'var(--primary)' }}>
                    <UserIcon size={48} />
                  </div>
                  <div className="empty-state-text">
                    {drivers.length === 0 ? 'لا يوجد سائقون بعد' : 'لا توجد نتائج مطابقة للفلتر أو البحث الحالي'}
                  </div>
                  {(quickFilter !== 'all' || localSearch) && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ marginTop: 12 }}
                      onClick={() => {
                        setQuickFilter('all');
                        setLocalSearch('');
                      }}
                    >
                      عرض جميع السائقين
                    </button>
                  )}
                </div>
              </td></tr>
            ) : (
              filteredDrivers.map(driver => (
                <tr
                  key={driver.id}
                  className="clickable-row"
                  onClick={() => {
                    navigate(`/drivers/${driver.id}`);
                  }}
                >
                  {/* Driver Photo Cell */}
                  <td onClick={(e) => e.stopPropagation()}>
                    <div
                      style={{
                        position: 'relative',
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        overflow: 'hidden',
                        border: '2px solid #e2e8f0',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: '#f1f5f9',
                      }}
                      onClick={() => document.getElementById(`table-photo-input-${driver.id}`)?.click()}
                      title="اضغط لتغير صورة البروفايل"
                    >
                      {uploadingDriverId === driver.id ? (
                        <span style={{ fontSize: 10, fontWeight: 'bold', color: '#3b82f6' }}>جاري...</span>
                      ) : driver.photo ? (
                        <img
                          src={`${BACKEND_BASE_URL}${driver.photo}`}
                          alt={driver.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#e2e8f0', color: '#475569', fontWeight: 'bold', fontSize: 16 }}>
                          {driver.name?.charAt(0) || 'ك'}
                        </div>
                      )}
                      <div
                        style={{
                          position: 'absolute',
                          bottom: 0,
                          left: 0,
                          right: 0,
                          backgroundColor: 'rgba(15, 23, 42, 0.65)',
                          color: 'white',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '2px 0',
                        }}
                      >
                        <CameraIcon size={12} />
                      </div>
                      <input
                        type="file"
                        id={`table-photo-input-${driver.id}`}
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            handlePhotoUpload(driver.id, e.target.files[0]);
                          }
                        }}
                      />
                    </div>
                  </td>

                  <td><strong style={{ color: '#1d4ed8', textDecoration: 'underline' }}>{driver.name}</strong></td>
                  <td><span style={{ direction: 'ltr', display: 'inline-block' }}>{driver.phone}</span></td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                      <span className={`vehicle-badge ${driver.vehicleType === 'car' ? 'is-car' : 'is-bike'}`}>
                        {driver.vehicleType === 'car' ? 'سيارة' : 'دراجة'}
                      </span>
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          cursor: canUpdate ? 'pointer' : 'default',
                          fontSize: 11.5,
                          color: driver.canAcceptBikeOrders ? '#047857' : 'var(--text-secondary)',
                          fontWeight: 700,
                          userSelect: 'none',
                        }}
                        title={
                          driver.vehicleType === 'car'
                            ? 'السماح لسائق السيارة باستلام طلبات الدراجات أيضاً'
                            : 'السماح لسائق الدراجة باستلام طلبات السيارات أيضاً'
                        }
                      >
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(driver.canAcceptBikeOrders)}
                          disabled={!canUpdate || togglingBikeDriverId === driver.id}
                          onClick={() => handleToggleAcceptBikeOrders(driver)}
                          style={{
                            width: 38,
                            height: 22,
                            borderRadius: 999,
                            border: 'none',
                            padding: 2,
                            backgroundColor: driver.canAcceptBikeOrders ? '#10b981' : '#cbd5e1',
                            position: 'relative',
                            cursor: canUpdate ? 'pointer' : 'not-allowed',
                            transition: 'background-color 0.2s ease',
                            opacity: togglingBikeDriverId === driver.id ? 0.6 : 1,
                            flexShrink: 0,
                          }}
                        >
                          <span
                            style={{
                              display: 'block',
                              width: 18,
                              height: 18,
                              borderRadius: '50%',
                              backgroundColor: '#ffffff',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                              transform: driver.canAcceptBikeOrders ? 'translateX(-16px)' : 'translateX(0)',
                              transition: 'transform 0.2s ease',
                            }}
                          />
                        </button>
                        <span>
                          {driver.vehicleType === 'car' ? 'طلبات الدراجة:' : 'طلبات السيارة:'}{' '}
                          <strong>{driver.canAcceptBikeOrders ? 'مفعّل' : 'معطّل'}</strong>
                        </span>
                      </label>
                    </div>
                  </td>
                  <td><strong>{formatPrice(driver.walletBalance)}</strong> د.ع</td>
                  <td>
                    <span className={`badge ${driver.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                      {driver.status === 'active' ? 'نشط' : 'معلق'}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${availConfig[driver.availabilityStatus]?.cls || 'badge-gray'}`}>
                      {availConfig[driver.availabilityStatus]?.label || driver.availabilityStatus}
                    </span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {canUpdate && (
                        <>
                          <button
                            className="btn btn-sm"
                            style={{
                              backgroundColor: '#eff6ff',
                              color: '#1d4ed8',
                              border: '1px solid #bfdbfe',
                              fontWeight: 'bold',
                              borderRadius: 6,
                              padding: '4px 10px',
                              fontSize: 12,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5
                            }}
                            onClick={() => {
                              setEditingDriver(driver);
                              setEditForm({
                                name: driver.name,
                                phone: driver.phone,
                                password: '',
                                vehicleType: driver.vehicleType === 'car' ? 'car' : 'bike',
                                canAcceptBikeOrders: Boolean(driver.canAcceptBikeOrders),
                              });
                            }}
                          >
                            <EditIcon size={14} />
                            <span>تعديل</span>
                          </button>
                          <button
                            className={`btn btn-sm ${driver.status === 'active' ? 'btn-warning' : 'btn-success'}`}
                            style={{ borderRadius: 6, padding: '4px 10px', fontSize: 12 }}
                            onClick={() => {
                              handleToggleStatus(driver.id, driver.status, driver.name);
                            }}
                          >
                            {driver.status === 'active' ? 'إيقاف' : 'تفعيل'}
                          </button>
                          <button
                            className="btn btn-sm"
                            style={{
                              backgroundColor: '#fef2f2',
                              color: '#ef4444',
                              border: '1px solid #fecaca',
                              fontWeight: 'bold',
                              borderRadius: 6,
                              padding: '4px 10px',
                              fontSize: 12,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4
                            }}
                            onClick={() => setDeletingDriver(driver)}
                          >
                            <TrashIcon size={14} />
                            <span>حذف</span>
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Driver Edit Modal */}
      {editingDriver && (
        <div
          onClick={() => { if (!submittingEdit) setEditingDriver(null); }}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: 16
          }}>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: 16,
              width: '100%',
              maxWidth: 440,
              padding: 24,
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
              direction: 'rtl'
            }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>تعديل بيانات السائق</h3>
              <button
                onClick={() => setEditingDriver(null)}
                style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: '#64748b' }}
              >×</button>
            </div>

            {/* Driver Avatar with Edit Overlay */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 20 }}>
              <div
                style={{
                  position: 'relative',
                  width: 84,
                  height: 84,
                  borderRadius: '50%',
                  overflow: 'hidden',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                  border: '3px solid #3b82f6',
                  cursor: 'pointer'
                }}
                onClick={() => document.getElementById(`modal-photo-input-${editingDriver.id}`)?.click()}
              >
                {editingDriver.photo ? (
                  <img
                    src={`${BACKEND_BASE_URL}${editingDriver.photo}`}
                    alt={editingDriver.name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <div style={{ width: '100%', height: '100%', backgroundColor: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', fontSize: 28, fontWeight: 'bold' }}>
                    {editingDriver.name?.charAt(0) || 'ك'}
                  </div>
                )}
                <div style={{
                  position: 'absolute', bottom: 0, left: 0, right: 0,
                  backgroundColor: 'rgba(15, 23, 42, 0.75)',
                  color: 'white', fontSize: 11, fontWeight: 'bold',
                  padding: '4px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4
                }}>
                  <CameraIcon size={13} />
                  <span>تغيير</span>
                </div>
              </div>
              <input
                type="file"
                id={`modal-photo-input-${editingDriver.id}`}
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handlePhotoUpload(editingDriver.id, e.target.files[0]);
                  }
                }}
              />
              <span style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>اضغط على الصورة لتغييرها</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 6 }}>اسم السائق</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
                />
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 6 }}>رقم الهاتف</label>
                <input
                  type="text"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14, direction: 'ltr' }}
                />
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 6 }}>نوع المركبة</label>
                <div style={{ display: 'flex', gap: 10 }}>
                  {[
                    { id: 'bike', label: 'دراجة' },
                    { id: 'car', label: 'سيارة' },
                  ].map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        setEditForm({
                          ...editForm,
                          vehicleType: v.id,
                        })
                      }
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: editForm.vehicleType === v.id ? '2px solid var(--primary)' : '1px solid #cbd5e1',
                        backgroundColor: editForm.vehicleType === v.id ? 'rgba(0, 168, 168, 0.08)' : '#f8fafc',
                        color: editForm.vehicleType === v.id ? 'var(--primary)' : '#334155',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: 10,
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                    {editForm.vehicleType === 'car' ? 'استلام طلبات الدراجة' : 'استلام طلبات السيارة'}
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {editForm.vehicleType === 'car'
                      ? 'السماح لهذا السائق باستلام طلبات الدراجات بالإضافة للسيارات'
                      : 'السماح لهذا السائق باستلام طلبات السيارات بالإضافة للدراجات'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={editForm.canAcceptBikeOrders}
                  onClick={() =>
                    setEditForm({ ...editForm, canAcceptBikeOrders: !editForm.canAcceptBikeOrders })
                  }
                  style={{
                    width: 42,
                    height: 24,
                    borderRadius: 999,
                    border: 'none',
                    padding: 2,
                    backgroundColor: editForm.canAcceptBikeOrders ? '#10b981' : '#cbd5e1',
                    cursor: 'pointer',
                    transition: 'background-color 0.2s ease',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      display: 'block',
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      backgroundColor: '#ffffff',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                      transform: editForm.canAcceptBikeOrders ? 'translateX(-18px)' : 'translateX(0)',
                      transition: 'transform 0.2s ease',
                    }}
                  />
                </button>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 6 }}>كلمة المرور الجديدة (اختياري)</label>
                <input
                  type="password"
                  value={editForm.password}
                  placeholder="إتركها فارغة إذا لم ترد التغيير"
                  onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
                />
              </div>

              <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1, padding: 12, borderRadius: 8, fontWeight: 'bold' }}
                  disabled={submittingEdit || !editForm.name || !editForm.phone}
                  onClick={handleSaveDriverEdit}
                >
                  {submittingEdit ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: 12, borderRadius: 8 }}
                  onClick={() => setEditingDriver(null)}
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Driver Delete Modal */}
      {deletingDriver && (
        <div
          onClick={() => { if (!isDeleting) setDeletingDriver(null); }}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: 16
          }}>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: 16,
              width: '100%',
              maxWidth: 440,
              padding: 24,
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
              direction: 'rtl'
            }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, color: '#ef4444' }}>
              <div style={{
                width: 44, height: 44, borderRadius: '50%',
                backgroundColor: '#fef2f2', border: '1px solid #fecaca',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <TrashIcon size={24} />
              </div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>حذف حساب السائق</h3>
            </div>
            <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, margin: '0 0 20px 0' }}>
              هل أنت تأكد من رغبتك في حذف حساب السائق <strong style={{ color: '#0f172a' }}>"{deletingDriver.name}"</strong> نهائياً من المنصة؟
              <br />
              <span style={{ color: '#ef4444', fontSize: 12, marginTop: 8, display: 'block', fontWeight: 600 }}>
                سيتم مسح حساب السائق نهائياً وإزالة جميع الرسائل وإرشادات المحفظة وإلغاء ارتباطه بالطلبات السابقة.
              </span>
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                className="btn btn-secondary"
                onClick={() => setDeletingDriver(null)}
                disabled={isDeleting}
                style={{ padding: '8px 16px', borderRadius: 10 }}
              >
                إلغاء
              </button>
              <button
                className="btn"
                style={{
                  backgroundColor: '#ef4444',
                  color: '#ffffff',
                  fontWeight: 'bold',
                  padding: '8px 18px',
                  borderRadius: 10
                }}
                onClick={handleDeleteDriver}
                disabled={isDeleting}
              >
                {isDeleting ? 'جاري الحذف...' : 'حذف الحساب نهائياً'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
