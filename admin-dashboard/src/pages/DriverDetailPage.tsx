import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { driversAPI, walletAPI, BACKEND_BASE_URL } from '../services/api';
import {
  TruckIcon,
  CheckCircleIcon,
  XCircleIcon,
  WalletIcon,
  UserIcon,
  EditIcon,
  CameraIcon,
  MapPinIcon,
  ClockIcon,
  DollarSignIcon,
  PhoneIcon,
  CalendarIcon,
  GiftIcon,
  WhatsAppIcon,
} from '../components/common/Icons';
import { formatInputPrice, parseInputPrice } from '../utils/formatters';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import IqdDenominationPicker, { getIqdBanknoteImage } from '../components/common/IqdDenominationPicker';

type PeriodRange = 'all' | 'today' | 'week' | 'month' | 'custom';

export default function DriverDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const canUpdate = user?.role === 'admin' || user?.permissions?.drivers?.update === true;
  const canReward = user?.role === 'admin' || user?.permissions?.wallet?.update === true;

  const [driverData, setDriverData] = useState<any>(null);
  const [driver, setDriver] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Period filter state
  const [period, setPeriod] = useState<PeriodRange>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  // Reward state
  const [rewardAmount, setRewardAmount] = useState<string>('');
  const [rewardDenomination, setRewardDenomination] = useState<number | undefined>(undefined);
  const [rewardMessage, setRewardMessage] = useState<string>('مبروك لقد حصلت على مكافأة');
  const [submittingReward, setSubmittingReward] = useState<boolean>(false);

  // Edit modal state
  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', phone: '', password: '' });
  const [submittingEdit, setSubmittingEdit] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const loadDetails = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const { data } = await driversAPI.getDetails(id);
      setDriverData(data);
      setDriver(data.driver);
      setEditForm({ name: data.driver.name || '', phone: data.driver.phone || '', password: '' });
    } catch (err) {
      console.error('Failed to load driver details:', err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  // Filter orders and calculate dynamic stats based on period
  const filteredData = useMemo(() => {
    if (!driverData) return { orders: [], stats: { totalDelivered: 0, platformDeductions: 0, driverNetEarnings: 0 } };

    const rawOrders: any[] = driverData.orders || [];
    const now = new Date();

    let start: Date | null = null;
    let end: Date | null = null;

    if (period === 'today') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === 'week') {
      const sunday = new Date(now);
      sunday.setDate(now.getDate() - now.getDay());
      sunday.setHours(0, 0, 0, 0);
      start = sunday;
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === 'custom' && fromDate && toDate) {
      start = new Date(fromDate);
      end = new Date(toDate);
      end.setHours(23, 59, 59, 999);
    }

    const filteredOrders = rawOrders.filter((o) => {
      if (!start || !end) return true;
      const orderDate = new Date(o.createdAt);
      return orderDate >= start && orderDate <= end;
    });

    const deliveredOrders = filteredOrders.filter((o) => o.status === 'delivered');
    const deliveredCount = deliveredOrders.length;

    // مجموع عمولة المنصة المقتطعة من السائق للفترة
    const platformDeductions = deliveredOrders.reduce((sum, o) => {
      return sum + Number(o.driverDeduction || 0);
    }, 0);

    // أرباح السائق الصافية للفترة = سعر التوصيل مطروحاً منه عمولة السائق فقط
    const driverNetEarnings = deliveredOrders.reduce((sum, o) => {
      const deliveryPrice = Number(o.deliveryPrice || 0);
      const deduction = Number(o.driverDeduction || 0);
      return sum + (deliveryPrice - deduction);
    }, 0);

    return {
      orders: filteredOrders,
      stats: {
        totalDelivered: deliveredCount,
        platformDeductions,
        driverNetEarnings,
      },
    };
  }, [driverData, period, fromDate, toDate]);

  const formatWhatsAppUrl = (phone: string) => {
    if (!phone) return '#';
    let cleaned = phone.replace(/[^0-9]/g, '');
    if (cleaned.startsWith('0')) {
      cleaned = '964' + cleaned.slice(1);
    } else if (!cleaned.startsWith('964')) {
      cleaned = '964' + cleaned;
    }
    return `https://wa.me/${cleaned}`;
  };

  const handleReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    const numAmt = parseInputPrice(rewardAmount);
    if (!numAmt || numAmt <= 0) {
      toast.warning('الرجاء إدخال مبلغ مكافأة صحيح');
      return;
    }

    setSubmittingReward(true);
    try {
      await walletAPI.rewardDriver(id, numAmt, rewardMessage, rewardDenomination);
      toast.success(`تم منح المكافأة بمبلغ ${formatInputPrice(numAmt)} د.ع بنجاح`);
      setRewardAmount('');
      setRewardDenomination(undefined);
      loadDetails();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'فشل إضافة المكافأة');
    } finally {
      setSubmittingReward(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!driver || !id) return;
    const newStatus = driver.status === 'active' ? 'suspended' : 'active';
    try {
      await driversAPI.updateStatus(id, newStatus);
      loadDetails();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل تغيير حالة السائق');
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSubmittingEdit(true);
    try {
      await driversAPI.update(id, editForm);
      setShowEdit(false);
      loadDetails();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل تحديث بيانات السائق');
    } finally {
      setSubmittingEdit(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    setUploadingPhoto(true);
    try {
      await driversAPI.uploadPhoto(id, file);
      loadDetails();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل رفع صورة السائق');
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
        جاري تحميل تفاصيل السائق...
      </div>
    );
  }

  if (!driver) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <h2>السائق غير موجود</h2>
        <button onClick={() => navigate('/drivers')} className="btn btn-primary" style={{ marginTop: 16 }}>
          العودة لقائمة السائقين
        </button>
      </div>
    );
  }

  const driverPhotoUrl = driver.imageUrl
    ? (driver.imageUrl.startsWith('http') ? driver.imageUrl : `${BACKEND_BASE_URL}${driver.imageUrl}`)
    : null;

  return (
    <div style={{ paddingBottom: 40 }}>
      {/* ─── Top Header & Controls ─── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            تفاصيل السائق: {driver.name}
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4, margin: 0 }}>
            معاينة شاملة لمحفظة السائق، سجل الطلبات المنفذة، وإدارة الحساب
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => navigate('/drivers')}
            className="btn btn-ghost"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              fontSize: 13,
              fontWeight: 700,
              color: 'var(--text-primary)',
              padding: '8px 16px',
              borderRadius: 'var(--radius-sm)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span>← العودة لقائمة السائقين</span>
          </button>

          {canUpdate && (
            <>
              <button
                onClick={() => setShowEdit(true)}
                className="btn btn-ghost"
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: 600,
                  height: 38,
                  padding: '0 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                }}
              >
                <EditIcon size={16} />
                <span>تعديل البيانات</span>
              </button>

              <button
                onClick={handleToggleStatus}
                className={`btn ${driver.status === 'active' ? 'btn-danger' : 'btn-success'}`}
                style={{ fontSize: 13, fontWeight: 700, height: 38, padding: '0 16px', borderRadius: 'var(--radius-sm)' }}
              >
                {driver.status === 'active' ? 'تعليق الحساب' : 'تفعيل الحساب'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* ─── Period Filter Bar (مطابق للهوية البصرية 100%) ─── */}
      <div style={{
        background: 'var(--bg-card)',
        padding: '10px 20px',
        borderRadius: 40,
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-xs)',
        marginBottom: 24,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-secondary)' }}>الفترة:</span>
          <div style={{ display: 'flex', gap: 6, background: 'var(--bg-main)', padding: 4, borderRadius: 30 }}>
            <button
              onClick={() => setPeriod('all')}
              style={{
                border: 'none',
                padding: '6px 18px',
                borderRadius: 20,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                background: period === 'all' ? 'var(--primary)' : 'transparent',
                color: period === 'all' ? '#fff' : 'var(--text-secondary)',
                boxShadow: period === 'all' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
              }}
            >
              الكل
            </button>
            <button
              onClick={() => setPeriod('today')}
              style={{
                border: 'none',
                padding: '6px 18px',
                borderRadius: 20,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                background: period === 'today' ? 'var(--primary)' : 'transparent',
                color: period === 'today' ? '#fff' : 'var(--text-secondary)',
                boxShadow: period === 'today' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
              }}
            >
              اليوم
            </button>
            <button
              onClick={() => setPeriod('week')}
              style={{
                border: 'none',
                padding: '6px 18px',
                borderRadius: 20,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                background: period === 'week' ? 'var(--primary)' : 'transparent',
                color: period === 'week' ? '#fff' : 'var(--text-secondary)',
                boxShadow: period === 'week' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
              }}
            >
              هذا الأسبوع
            </button>
            <button
              onClick={() => setPeriod('month')}
              style={{
                border: 'none',
                padding: '6px 18px',
                borderRadius: 20,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                background: period === 'month' ? 'var(--primary)' : 'transparent',
                color: period === 'month' ? '#fff' : 'var(--text-secondary)',
                boxShadow: period === 'month' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
              }}
            >
              هذا الشهر
            </button>
            <button
              onClick={() => setPeriod('custom')}
              style={{
                border: 'none',
                padding: '6px 18px',
                borderRadius: 20,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                background: period === 'custom' ? 'var(--primary)' : 'transparent',
                color: period === 'custom' ? '#fff' : 'var(--text-secondary)',
                boxShadow: period === 'custom' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
              }}
            >
              مخصص
            </button>
          </div>
        </div>

        {period === 'custom' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>من:</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                style={{ padding: '4px 10px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 12, background: 'var(--bg-card)', color: 'var(--text-primary)' }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>إلى:</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                style={{ padding: '4px 10px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 12, background: 'var(--bg-card)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>
        )}
      </div>

      {/* ─── Profile Header Card + WhatsApp Button ─── */}
      <div style={{ background: 'var(--bg-card)', padding: 24, borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', marginBottom: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap', flex: 1 }}>
          <div style={{ position: 'relative', width: 84, height: 84 }}>
            {driverPhotoUrl ? (
              <img
                src={driverPhotoUrl}
                alt={driver.name}
                style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', border: '3px solid var(--primary-light)' }}
              />
            ) : (
              <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: 'var(--primary-bg)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32, fontWeight: 800 }}>
                {driver.name ? driver.name.charAt(0) : 'S'}
              </div>
            )}
            {canUpdate && (
              <label
                htmlFor="driver-photo-input"
                style={{
                  position: 'absolute',
                  bottom: 0,
                  right: 0,
                  background: 'var(--primary)',
                  color: '#fff',
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <CameraIcon size={14} />
                <input id="driver-photo-input" type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} disabled={uploadingPhoto} />
              </label>
            )}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                {driver.name}
              </h1>
              <span className={`badge ${driver.status === 'active' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: 12, padding: '4px 10px' }}>
                {driver.status === 'active' ? 'حساب نشط' : 'حساب معلق'}
              </span>
              <span className={`badge ${driver.availabilityStatus === 'online' ? 'badge-info' : 'badge-neutral'}`} style={{ fontSize: 12, padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{
                  width: 8, height: 8, borderRadius: '50%',
                  backgroundColor: driver.availabilityStatus === 'online' ? '#10b981' : '#64748b',
                  display: 'inline-block',
                }} />
                {driver.availabilityStatus === 'online' ? 'متواجد أونلاين' : 'غير متواجد'}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 20, marginTop: 10, flexWrap: 'wrap', fontSize: 13, color: 'var(--text-secondary)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, direction: 'ltr', textAlign: 'right', fontWeight: 600 }}>
                <PhoneIcon size={14} style={{ color: 'var(--primary)' }} />
                {driver.phone}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <MapPinIcon size={14} style={{ color: 'var(--primary)' }} />
                المحافظة: {driver.governorate?.name || 'بغداد'}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CalendarIcon size={14} style={{ color: 'var(--primary)' }} />
                انضم بتاريخ: {new Date(driver.createdAt).toLocaleDateString('ar-IQ')}
              </span>
            </div>
          </div>
        </div>

        {/* WhatsApp Button (زر التواصل بالواتساب) */}
        <div>
          <a
            href={formatWhatsAppUrl(driver.phone)}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              backgroundColor: '#25D366',
              color: '#ffffff',
              border: 'none',
              fontWeight: 700,
              fontSize: 13,
              padding: '10px 20px',
              borderRadius: 'var(--radius-sm)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(37, 211, 102, 0.3)',
              textDecoration: 'none',
              transition: 'all 0.2s ease',
            }}
          >
            <WhatsAppIcon size={18} />
            <span>تواصل عبر الواتساب</span>
          </a>
        </div>
      </div>

      {/* ─── 4 KPI Stats Grid (مع تعديل أرباح السائق الصافية واستقطاعات المنصة) ─── */}
      <div className="stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20, marginBottom: 28 }}>
        {/* Card 1: Wallet Balance */}
        <div className="stat-card" style={{ background: 'var(--primary)', color: '#fff', border: 'none' }}>
          <div className="stat-icon" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>
            <WalletIcon size={24} />
          </div>
          <div className="stat-info">
            <h3 style={{ fontSize: 22, fontWeight: 800, color: '#fff' }}>
              {Number(driver.walletBalance || 0).toLocaleString('en-US')} <span style={{ fontSize: 12 }}>د.ع</span>
            </h3>
            <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.85)', margin: 0 }}>رصيد المحفظة الحالي</p>
          </div>
        </div>

        {/* Card 2: Completed Orders */}
        <div className="stat-card">
          <div className="stat-icon success">
            <CheckCircleIcon size={24} />
          </div>
          <div className="stat-info">
            <h3 style={{ fontSize: 22, fontWeight: 800 }}>{filteredData.stats.totalDelivered}</h3>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>إجمالي الطلبات المكتملة</p>
          </div>
        </div>

        {/* Card 3: Platform Deductions */}
        <div className="stat-card">
          <div className="stat-icon warning">
            <ClockIcon size={24} />
          </div>
          <div className="stat-info">
            <h3 style={{ fontSize: 22, fontWeight: 800 }}>
              {filteredData.stats.platformDeductions.toLocaleString('en-US')} <span style={{ fontSize: 12 }}>د.ع</span>
            </h3>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>إجمالي عمولة المنصة المقتطعة</p>
          </div>
        </div>

        {/* Card 4: Net Driver Earnings (أرباح السائق الصافية = سعر التوصيل - عمولة السائق) */}
        <div className="stat-card">
          <div className="stat-icon primary">
            <DollarSignIcon size={24} />
          </div>
          <div className="stat-info">
            <h3 style={{ fontSize: 22, fontWeight: 800 }}>
              {filteredData.stats.driverNetEarnings.toLocaleString('en-US')} <span style={{ fontSize: 12 }}>د.ع</span>
            </h3>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>أرباح السائق الصافية للفترة</p>
          </div>
        </div>
      </div>

      {/* ─── Actions & Order Log Grid ─── */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 24, marginBottom: 32 }}>
        {/* Recent Orders List */}
        <div style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', padding: 20 }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, marginBottom: 16, color: 'var(--text-primary)' }}>
            سجل طلبات السائق ({filteredData.orders.length})
          </h3>

          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>رقم الطلب</th>
                  <th>المطعم</th>
                  <th>الملاحظات</th>
                  <th>خصم السائق</th>
                  <th>الحالة</th>
                  <th>التاريخ</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 30, color: 'var(--text-secondary)' }}>
                      لا توجد طلبات منفذة في هذه الفترة
                    </td>
                  </tr>
                ) : (
                  filteredData.orders.map((o: any) => {
                    const notes = o.nearestLandmark && o.nearestLandmark.trim() && o.nearestLandmark.trim() !== 'لا يوجد'
                      ? o.nearestLandmark.trim()
                      : '-';
                    return (
                      <tr key={o.id}>
                        <td><strong>#{o.orderNumber || o.id.slice(0, 6)}</strong></td>
                        <td>{o.restaurant?.name || 'مطعم'}</td>
                        <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={notes}>{notes}</td>
                        <td>{Number(o.driverDeduction || 0).toLocaleString('en-US')} د.ع</td>
                        <td>
                          <span className={`badge ${o.status === 'delivered' ? 'badge-success' : o.status === 'cancelled' ? 'badge-danger' : 'badge-warning'}`}>
                            {o.status === 'delivered' ? 'تم التوصيل' : o.status === 'cancelled' ? 'ملغي' : o.status}
                          </span>
                        </td>
                        <td>{new Date(o.createdAt).toLocaleDateString('ar-IQ')}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Reward Action Box ONLY */}
        {canReward && <div style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', padding: 20 }}>
          <div style={{ marginBottom: 16, borderBottom: '1px solid var(--border)', paddingBottom: 12 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <GiftIcon size={20} style={{ color: 'var(--success)' }} />
              <span>منح مكافأة للسائق</span>
            </h3>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, margin: 0 }}>
              إضافة رصيد مكافأة مباشر إلى محفظة الكابتن مع إرسال إشعار فوري
            </p>
          </div>

          <form onSubmit={handleReward}>
            <IqdDenominationPicker
              compact
              title="اختر فئة العملة للمكافأة"
              selectedAmount={rewardDenomination || parseInputPrice(rewardAmount) || 0}
              onSelect={(val) => {
                setRewardAmount(formatInputPrice(val));
                setRewardDenomination(val);
              }}
            />
            {getIqdBanknoteImage(rewardDenomination || parseInputPrice(rewardAmount)) && (
              <div
                style={{
                  marginBottom: 12,
                  padding: 10,
                  borderRadius: 12,
                  background: 'var(--bg-page)',
                  border: '1px solid var(--border)',
                  textAlign: 'center',
                }}
              >
                <img
                  src={getIqdBanknoteImage(rewardDenomination || parseInputPrice(rewardAmount))!}
                  alt="صورة العملة المختارة"
                  style={{ maxWidth: '100%', maxHeight: 74, objectFit: 'contain', borderRadius: 8 }}
                />
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                  ستظهر هذه الصورة للسائق مع إشعار المكافأة
                </div>
              </div>
            )}
            <div className="form-group">
              <label className="form-label">مبلغ المكافأة (د.ع)</label>
              <input
                type="text"
                className="form-input"
                placeholder="مثال: 5,000"
                value={rewardAmount}
                onChange={(e) => {
                  const formatted = formatInputPrice(e.target.value);
                  setRewardAmount(formatted);
                  const num = parseInputPrice(formatted);
                  setRewardDenomination([250, 500, 1000, 5000, 10000, 25000, 50000].includes(num) ? num : undefined);
                }}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">نص الإشعار للمستلم</label>
              <input
                type="text"
                className="form-input"
                value={rewardMessage}
                onChange={(e) => setRewardMessage(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-success" style={{ width: '100%', marginTop: 12, height: 42, fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }} disabled={submittingReward}>
              <GiftIcon size={18} />
              <span>{submittingReward ? 'جاري الإرسال...' : 'منح المكافأة الآن'}</span>
            </button>
          </form>
        </div>}
      </div>

      {/* ─── Edit Driver Modal ─── */}
      {showEdit && (
        <div className="modal-overlay" onClick={() => setShowEdit(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ width: 420 }}>
            <div className="modal-title">تعديل بيانات السائق</div>
            <div className="modal-subtitle">تحديث الاسم أو رقم الهاتف أو كلمة المرور</div>

            <form onSubmit={handleEditSubmit}>
              <div className="form-group">
                <label className="form-label">اسم السائق</label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">رقم الهاتف</label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  required
                  style={{ direction: 'ltr', textAlign: 'right' }}
                />
              </div>
              <div className="form-group">
                <label className="form-label">كلمة مرور جديدة (اختياري)</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="اتركها فارغة للتخطي"
                  value={editForm.password}
                  onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                />
              </div>

              <div className="modal-actions" style={{ marginTop: 20 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={submittingEdit}>
                  {submittingEdit ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setShowEdit(false)}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
