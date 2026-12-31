import { openGovernorateView } from '../utils/governorateView';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { governoratesAPI, staffAPI } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import {
  MapPinIcon,
  UsersIcon,
  PlusIcon,
  EditIcon,
  TrashIcon,
  CheckCircleIcon,
  GlobeIcon,
} from '../components/common/Icons';

const IRAQ_GOVERNORATES_PRESETS = [
  { name: 'بغداد',       code: 'BG',  lat: 33.3128,  lng: 44.3615 },
  { name: 'البصرة',      code: 'BS',  lat: 30.5085,  lng: 47.7804 },
  { name: 'النجف',       code: 'NJ',  lat: 31.9905,  lng: 44.3150 },
  { name: 'كربلاء',      code: 'KR',  lat: 32.6157,  lng: 44.0248 },
  { name: 'بابل',        code: 'BB',  lat: 32.4722,  lng: 44.4219 },
  { name: 'واسط',        code: 'WS',  lat: 32.5422,  lng: 45.8163 },
  { name: 'ديالى',       code: 'DY',  lat: 33.7661,  lng: 44.9429 },
  { name: 'الأنبار',     code: 'AN',  lat: 33.4258,  lng: 43.2999 },
  { name: 'صلاح الدين',  code: 'SD',  lat: 34.5593,  lng: 43.6778 },
  { name: 'نينوى',       code: 'NK',  lat: 36.3412,  lng: 43.1476 },
  { name: 'كركوك',       code: 'KK',  lat: 35.4681,  lng: 44.3922 },
  { name: 'أربيل',       code: 'AR',  lat: 36.1912,  lng: 44.0092 },
  { name: 'دهوك',        code: 'DH',  lat: 36.8657,  lng: 42.9898 },
  { name: 'السليمانية',  code: 'SL',  lat: 35.5573,  lng: 45.4351 },
  { name: 'ميسان',       code: 'MY',  lat: 31.8433,  lng: 47.1475 },
  { name: 'ذي قار',      code: 'DQ',  lat: 31.0444,  lng: 46.2563 },
  { name: 'المثنى',      code: 'MT',  lat: 31.3267,  lng: 45.2812 },
  { name: 'القادسية',    code: 'QD',  lat: 31.9968,  lng: 44.9249 },
];

const LANDMARK_IMAGE_BY_CODE: Record<string, string> = {
  AR: 'اربيل.png',
  BS: 'البصره.png',
  SL: 'السليمانية.png',
  QD: 'القادسية.png',
  MT: 'المثنى.png',
  NJ: 'النجف.png',
  BB: 'بابل.png',
  BG: 'بغداد.png',
  DH: 'دهوك.png',
  DY: 'ديالى.png',
  DQ: 'ذي قار.png',
  SD: 'صلاح الدين.png',
  KR: 'كربلاء.png',
  KK: 'كركوك.png',
  MY: 'ميسان.png',
  NK: 'نينوى.png',
  WS: 'واسط.png',
  AN: 'الانبار.png',
};

export default function GovernoratesPage() {
  const navigate = useNavigate();
  const { user, setSelectedGovernorateId } = useAuth();
  const [governorates, setGovernorates] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal States
  const [showGovModal, setShowGovModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [editingGov, setEditingGov] = useState<any | null>(null);

  // Governorate Form
  const [govName, setGovName] = useState('');
  const [govCode, setGovCode] = useState('');
  const [govLat, setGovLat] = useState<number>(33.3128);
  const [govLng, setGovLng] = useState<number>(44.3615);
  const [govSupportPhone, setGovSupportPhone] = useState('');

  // Admin Account Form
  const [adminName, setAdminName] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [selectedGovId, setSelectedGovId] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [govRes, staffRes] = await Promise.all([
        governoratesAPI.getAll(),
        staffAPI.getAll(),
      ]);
      
      const rawGovs = govRes.data;
      let govsData: any[] = [];
      if (Array.isArray(rawGovs)) {
        govsData = rawGovs;
      } else if (rawGovs && typeof rawGovs === 'object') {
        govsData = [rawGovs];
      }
      setGovernorates(govsData);
      setAdmins(Array.isArray(staffRes.data) ? staffRes.data : []);
    } catch (err: any) {
      console.error('Error loading governorates data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreateGov = () => {
    setEditingGov(null);
    const firstPreset = IRAQ_GOVERNORATES_PRESETS[0];
    setGovName(firstPreset.name);
    setGovCode(firstPreset.code);
    setGovLat(firstPreset.lat);
    setGovLng(firstPreset.lng);
    setGovSupportPhone('');
    setShowGovModal(true);
  };

  const handleOpenEditGov = (gov: any) => {
    setEditingGov(gov);
    setGovName(gov.name);
    setGovCode(gov.code);
    setGovLat(Number(gov.lat));
    setGovLng(Number(gov.lng));
    setGovSupportPhone(gov.supportPhone || '');
    setShowGovModal(true);
  };

  const handleSaveGov = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!govName || !govCode) return;
    setSaving(true);
    try {
      if (editingGov) {
        await governoratesAPI.update(editingGov.id, {
          name: govName,
          code: govCode,
          lat: Number(govLat),
          lng: Number(govLng),
          supportPhone: govSupportPhone,
        });
      } else {
        await governoratesAPI.create({
          name: govName,
          code: govCode,
          lat: Number(govLat),
          lng: Number(govLng),
          supportPhone: govSupportPhone,
        });
      }
      setShowGovModal(false);
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'حدث خطأ أثناء حفظ المحافظة');
    } finally {
      setSaving(false);
    }
  };

  // Delete Governorate Security Modal States
  const [showDeleteGovModal, setShowDeleteGovModal] = useState(false);
  const [targetGovToDelete, setTargetGovToDelete] = useState<any | null>(null);
  const [superAdminPasswordConfirm, setSuperAdminPasswordConfirm] = useState('');
  const [deletingGov, setDeletingGov] = useState(false);

  // Edit Admin Modal States
  const [editingAdmin, setEditingAdmin] = useState<any | null>(null);

  const handleOpenEditAdmin = (admin: any) => {
    setEditingAdmin(admin);
    setAdminName(admin.name);
    setAdminPhone(admin.phone);
    setAdminPassword('');
    setSelectedGovId(admin.governorateId || '');
    setShowAdminModal(true);
  };

  const handleDeleteAdmin = async (adminId: string, adminName: string) => {
    if (!window.confirm(`هل أنت تأكد من حذف حساب المشرف (${adminName})؟`)) return;
    try {
      await staffAPI.delete(adminId);
      setFeedbackMsg(`تم حذف حساب المشرف (${adminName}) بنجاح`);
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'تعذر حذف حساب المشرف');
    }
  };

  const handleOpenDeleteGovModal = (gov: any) => {
    setTargetGovToDelete(gov);
    setSuperAdminPasswordConfirm('');
    setShowDeleteGovModal(true);
  };

  const handleExportBackupBeforeDelete = async () => {
    if (!targetGovToDelete) return;
    try {
      const { data } = await governoratesAPI.exportBackup(targetGovToDelete.id);
      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(data, null, 2))}`;
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', jsonString);
      downloadAnchor.setAttribute('download', `backup_governorate_${targetGovToDelete.code}_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      alert('تم تحميل النسخة الاحتياطية بنجاح!');
    } catch (err) {
      alert('تعذر تصدير النسخة الاحتياطية، يرجى المحاولة لاحقاً');
    }
  };

  const handleConfirmDeleteGov = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetGovToDelete || !superAdminPasswordConfirm) return;
    setDeletingGov(true);
    try {
      await governoratesAPI.delete(targetGovToDelete.id, superAdminPasswordConfirm);
      setShowDeleteGovModal(false);
      setFeedbackMsg(`تم حذف محافظة (${targetGovToDelete.name}) وتأمين مواردها بنجاح!`);
      setTimeout(() => setFeedbackMsg(null), 5000);
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشلت عملية الحذف، تأكد من صحة كلمة المرور');
    } finally {
      setDeletingGov(false);
    }
  };

  const handleOpenCreateAdmin = (govId?: string) => {
    setAdminName('');
    setAdminPhone('');
    setAdminPassword('');
    setSelectedGovId(govId || (governorates[0]?.id || ''));
    setShowAdminModal(true);
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminName || !adminPhone) return;
    setSaving(true);
    try {
      if (editingAdmin) {
        await staffAPI.update(editingAdmin.id, {
          name: adminName,
          phone: adminPhone,
          ...(adminPassword ? { password: adminPassword } : {}),
          governorateId: selectedGovId || null,
        });
        setFeedbackMsg(`تم تعديل بيانات المشرف (${adminName}) بنجاح!`);
      } else {
        if (!adminPassword) return;
        await staffAPI.create({
          name: adminName,
          phone: adminPhone,
          password: adminPassword,
          governorateId: selectedGovId || null,
          permissions: {
            orders: { read: true, create: true, update: true, delete: true },
            drivers: { read: true, create: true, update: true, delete: true },
            restaurants: { read: true, create: true, update: true, delete: true },
            zones: { read: true, create: true, update: true, delete: true },
            settings: { read: true, create: true, update: true, delete: true },
            support: { read: true, create: true, update: true, delete: true },
            reports: { read: true, create: false, update: false, delete: false },
            subscriptions: { read: true, create: false, update: false, delete: false },
            notifications: { read: true, create: true, update: false, delete: false },
              rechargeAgents: { read: true, create: true, update: true, delete: false },
            wallet: { read: false, create: false, update: true, delete: false },
          },
        });
        setFeedbackMsg('تم إنشاء حساب مدير المحافظة بنجاح!');
      }
      setShowAdminModal(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'حدث خطأ أثناء حفظ حساب المدير');
    } finally {
      setSaving(false);
    }
  };

  const isSuperAdmin = !user?.governorateId;

  if (loading) return <div className="p-6 text-center text-gray-500">جاري تحميل المحافظات...</div>;

  return (
    <div className="page-container governorates-page">
      <style>{`
        .governorates-page { font-family: inherit; color: var(--text-primary); }
        .governorates-page .page-title,
        .governorates-page .governorate-card-header h3,
        .governorates-page .governorate-support-row span:last-child {
          color: var(--text-primary) !important;
        }
        .governorates-page .page-subtitle,
        .governorates-page .governorate-stat span:first-child,
        .governorates-page .governorate-admins p,
        .governorates-page .governorate-admins > span:first-child {
          color: var(--text-secondary) !important;
        }
        .governorates-page .governorate-card {
          background: var(--bg-card) !important;
          border-color: var(--border) !important;
          border-radius: var(--radius-md) !important;
          box-shadow: var(--shadow) !important;
        }
        .governorates-page .governorate-card:hover {
          border-color: var(--primary-light) !important;
          box-shadow: var(--shadow-md) !important;
        }
        .governorates-page .section-heading > div:first-child {
          background: var(--primary-bg) !important;
          color: var(--primary) !important;
          border-radius: var(--radius-xs) !important;
          box-shadow: none;
        }
        .governorates-page .governorate-support-row,
        .governorates-page .governorate-stat,
        .governorates-page .governorate-admins > div {
          background: var(--bg-page) !important;
          border-color: var(--border) !important;
          border-radius: var(--radius-sm) !important;
        }
        .governorates-page .governorates-toolbar .btn,
        .governorates-page .governorate-card .btn {
          border-radius: var(--radius-sm) !important;
        }
        .governorates-page .governorate-landmark {
          position: relative; height: 144px; margin-bottom: 14px;
          overflow: hidden; border-radius: var(--radius-sm);
          background: var(--bg-page); border: 1px solid var(--border);
        }
        .governorates-page .governorate-landmark img {
          width: 100%; height: 100%; object-fit: contain;
        }
        .governorates-page .btn:focus-visible,
        .governorates-page .action-btn:focus-visible {
          outline: 2px solid var(--primary); outline-offset: 3px;
        }
        @media (max-width: 760px) {
          .governorates-page .governorates-actions-header { flex-direction: column; gap: 14px; }
          .governorates-page .governorates-toolbar,
          .governorates-page .governorates-toolbar .btn { width: 100%; }
          .governorates-page .governorates-grid { grid-template-columns: minmax(0, 1fr) !important; }
        }
      `}</style>
      {/* ─── Header ─── */}
      <div className="page-header governorates-actions-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0f172a' }}>
            المركز الرئيسي والتقسيم الجغرافي
          </h1>
          <p className="page-subtitle" style={{ margin: '4px 0 0 0', color: 'var(--text-muted)', fontSize: 13 }}>
            تحديد نطاقات المحافظات، الإشراف الجغرافي، وإنشاء حسابات المدراء المستقلين
          </p>
        </div>

        {isSuperAdmin && (
          <div className="governorates-toolbar" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={() => handleOpenCreateAdmin()}
              className="btn btn-outline"
              style={{ fontSize: 13, fontWeight: 700, border: '1.5px solid #e2e8f0', color: '#0f172a', borderRadius: 10, padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 8, background: '#ffffff' }}
            >
              <UsersIcon size={16} />
              إنشاء حساب مدير محافظة
            </button>
            <button
              onClick={handleOpenCreateGov}
              className="btn btn-primary"
              style={{ fontSize: 13, fontWeight: 700, background: 'var(--primary-gradient)', color: '#ffffff', border: 'none', borderRadius: 10, padding: '10px 20px', display: 'flex', alignItems: 'center', gap: 8, boxShadow: '0 4px 14px rgba(92, 115, 255, 0.25)' }}
            >
              <PlusIcon size={16} />
              إضافة محافظة جديدة
            </button>
          </div>
        )}
      </div>

      {feedbackMsg && (
        <div style={{
          padding: '12px 16px',
          background: '#ecfdf5',
          border: '1px solid #a7f3d0',
          color: '#065f46',
          borderRadius: 8,
          marginBottom: 20,
          fontSize: 14,
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}>
          <CheckCircleIcon size={18} />
          {feedbackMsg}
        </div>
      )}

      <div className="section-heading governorates-section-heading" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <div style={{ width: 32, height: 32, borderRadius: 8, background: '#f1f5f9', color: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <MapPinIcon size={18} />
        </div>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
          المحافظات المدعومة والتقسيم الإقليمي
        </h2>
      </div>

      {/* ─── Grid of Governorates ─── */}
      <div className="governorates-grid" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
        gap: 16,
      }}>
        {governorates.map((gov) => {
          const govAdmins = admins.filter((a) => a.governorateId === gov.id);
          const counts = gov._count || {};
          const landmarkImage = LANDMARK_IMAGE_BY_CODE[gov.code];

          return (
            <div
              key={gov.id}
              className="governorate-card"
              style={{
                background: '#ffffff',
                borderRadius: 16,
                padding: 20,
                border: '1.5px solid #e2e8f0',
                boxShadow: '0 4px 14px rgba(0,0,0,0.03)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div className="governorate-card-header" style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid #f1f5f9',
                  paddingBottom: 14,
                  marginBottom: 14,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                      {gov.name}
                    </h3>
                  </div>

                  {isSuperAdmin && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        className="action-btn"
                        onClick={() => handleOpenEditGov(gov)}
                        title="تعديل المحافظة"
                      >
                        <EditIcon size={15} />
                      </button>
                      <button
                        className="action-btn btn-delete"
                        onClick={() => handleOpenDeleteGovModal(gov)}
                        title="حذف المحافظة"
                      >
                        <TrashIcon size={15} />
                      </button>
                    </div>
                  )}
                </div>

                {landmarkImage && (
                  <div className="governorate-landmark">
                    <img src={`/landmarks/${landmarkImage}`} alt={`معلم محافظة ${gov.name}`} loading="lazy" />
                  </div>
                )}

                {/* رقم الدعم الفني للمحافظة */}
                <div className="governorate-support-row" style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  padding: '8px 14px',
                  borderRadius: 10,
                  marginBottom: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 12,
                }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>دعم المطاعم:</span>
                  <span style={{ fontWeight: 700, color: '#0f172a', fontFamily: 'monospace' }}>
                    {gov.supportPhone || 'غير محدد (الافتراضي)'}
                  </span>
                </div>

                {/* Stats */}
                <div className="governorate-stats-grid" style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr',
                  gap: 8,
                  marginBottom: 14,
                }}>
                  <div className="governorate-stat" style={{ background: '#f8fafc', padding: '10px 10px', borderRadius: 10, textAlign: 'center' }}>
                    <span style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 2 }}>المطاعم</span>
                    <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{counts.restaurants || 0}</span>
                  </div>
                  <div className="governorate-stat" style={{ background: '#f8fafc', padding: '10px 10px', borderRadius: 10, textAlign: 'center' }}>
                    <span style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 2 }}>السائقون</span>
                    <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{counts.drivers || 0}</span>
                  </div>
                  <div className="governorate-stat" style={{ background: '#f8fafc', padding: '10px 10px', borderRadius: 10, textAlign: 'center' }}>
                    <span style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 2 }}>الطلبات</span>
                    <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{counts.orders || 0}</span>
                  </div>
                </div>

                {/* Assigned Admins */}
                <div className="governorate-admins" style={{ marginBottom: 12 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', display: 'block', marginBottom: 6 }}>
                    مدراء المحافظة ({govAdmins.length})
                  </span>
                  {govAdmins.length === 0 ? (
                    <p style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic', margin: 0 }}>
                      لا يوجد مدير معين لهذه المحافظة بعد
                    </p>
                  ) : (
                    govAdmins.map((admin) => (
                      <div
                        key={admin.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 10px',
                          background: '#f8fafc',
                          borderRadius: 8,
                          marginBottom: 4,
                          fontSize: 12,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--primary)' }}></span>
                          <span style={{ fontWeight: 700, color: '#0f172a' }}>{admin.name}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ color: '#64748b', fontFamily: 'monospace' }}>{admin.phone}</span>
                          {isSuperAdmin && (
                            <div style={{ display: 'flex', gap: 2 }}>
                              <button
                                onClick={() => handleOpenEditAdmin(admin)}
                                style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#2563eb', padding: 2 }}
                                title="تعديل بيانات المشرف"
                              >
                                <EditIcon size={13} />
                              </button>
                              <button
                                onClick={() => handleDeleteAdmin(admin.id, admin.name)}
                                style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#ef4444', padding: 2 }}
                                title="حذف حساب المشرف"
                              >
                                <TrashIcon size={13} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {isSuperAdmin && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14, borderTop: '1px solid #f1f5f9', paddingTop: 12 }}>
                  <button
                    onClick={() => {
                      openGovernorateView(gov.id);
                    }}
                    className="btn btn-primary"
                    style={{
                      width: '100%',
                      fontSize: 13,
                      fontWeight: 700,
                      background: 'var(--primary-gradient)',
                      color: '#ffffff',
                      justifyContent: 'center',
                      gap: 8,
                      boxShadow: '0 4px 12px rgba(92, 115, 255, 0.2)',
                      borderRadius: 10,
                      padding: '10px 16px',
                    }}
                  >
                    <GlobeIcon size={16} />
                    فتح منظار محافظة {gov.name}
                  </button>
                  <button
                    onClick={() => handleOpenCreateAdmin(gov.id)}
                    className="btn btn-ghost"
                    style={{
                      width: '100%',
                      fontSize: 12,
                      color: '#64748b',
                      border: '1px dashed #cbd5e1',
                      justifyContent: 'center',
                      borderRadius: 10,
                      padding: '8px 12px',
                    }}
                  >
                    <PlusIcon size={14} />
                    تعيين مدير جديد لهذه المحافظة
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ─── MODALS ─── */}

      {/* Modal إضافة/تعديل محافظة */}
      {showGovModal && (
        <div className="modal-overlay" onClick={() => setShowGovModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ width: 440 }}>
            <div className="modal-title">
              {editingGov ? 'تعديل بيانات المحافظة' : 'إضافة محافظة جديدة'}
            </div>
            <div className="modal-subtitle">أدخل تفاصيل المحافظة وإحداثيات مركزها</div>
            <form onSubmit={handleSaveGov}>
              <div className="form-group">
                <label className="form-label">اختر المحافظة المراد إضافتها أو تفعيلها</label>
                <select
                  className="form-select"
                  style={{ fontSize: 15, fontWeight: 700, padding: '12px 16px' }}
                  value={govName}
                  onChange={(e) => {
                    const selectedName = e.target.value;
                    const preset = IRAQ_GOVERNORATES_PRESETS.find((p) => p.name === selectedName);
                    setGovName(selectedName);
                    if (preset) {
                      setGovCode(preset.code);
                      setGovLat(preset.lat);
                      setGovLng(preset.lng);
                    }
                  }}
                >
                  {IRAQ_GOVERNORATES_PRESETS.map((p) => (
                    <option key={p.code} value={p.name}>
                      {p.name} ({p.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">رقم هاتف / واتساب الدعم الفني للمطاعم في هذه المحافظة</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="مثال: 07700000000 أو 9647700000000"
                  value={govSupportPhone}
                  onChange={(e) => setGovSupportPhone(e.target.value)}
                />
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                  سيظهر هذا الرقم حصرياً للمطاعم التابعة لهذه المحافظة عند النقر على زر الدعم الفني.
                </div>
              </div>

              {/* تفاصيل فنية مكتملة تلقائياً (تظهر كبطاقة تعريفية دون الحاجة لإدخال يدوي) */}
              <div style={{
                background: '#f8fafc',
                padding: '12px 16px',
                borderRadius: 10,
                border: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12,
                color: '#64748b',
                marginBottom: 16,
              }}>
                <div>الرمز الفني: <strong style={{ color: '#1e293b' }}>{govCode}</strong></div>
                <div>مركز الإحداثيات: <strong style={{ color: '#1e293b' }}>{govLat}, {govLng}</strong></div>
              </div>

              <div className="modal-actions" style={{ marginTop: 20 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={saving}>
                  {saving ? 'جاري الحفظ...' : 'حفظ المحافظة'}
                </button>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setShowGovModal(false)}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal إنشاء أو تعديل حساب مدير محافظة */}
      {showAdminModal && (
        <div className="modal-overlay" onClick={() => setShowAdminModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ width: 440 }}>
            <div className="modal-title">
              {editingAdmin ? `تعديل بيانات المشرف: ${editingAdmin.name}` : 'إنشاء حساب مدير محافظة جديد'}
            </div>
            <div className="modal-subtitle">
              سيمتلك هذا الحساب كافة صلاحيات الإدارة ولكن حواسه وعرضه سيتحدد حصرياً بالمحافظة المختارة.
            </div>
            <form onSubmit={handleSaveAdmin}>
              <div className="form-group">
                <label className="form-label">اسم المشرف / المدير</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  placeholder="مثال: أحمد الانباري"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">رقم الهاتف (اسم المستخدم)</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  placeholder="077XXXXXXXX"
                  value={adminPhone}
                  onChange={(e) => setAdminPhone(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  كلمة المرور {editingAdmin && <span style={{ color: '#9ca3af', fontWeight: 400 }}>(اتركها فارغة إذا لم ترد تغييرها)</span>}
                </label>
                <input
                  type="password"
                  className="form-input"
                  required={!editingAdmin}
                  placeholder="••••••••"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">المحافظة المسؤول عليها</label>
                <select
                  className="form-select"
                  value={selectedGovId}
                  onChange={(e) => setSelectedGovId(e.target.value)}
                >
                  {governorates.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="modal-actions" style={{ marginTop: 20 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1, background: '#2563eb' }} disabled={saving}>
                  {saving ? 'جاري الحفظ...' : editingAdmin ? 'تعديل الحساب' : 'إنشاء الحساب'}
                </button>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setShowAdminModal(false)}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Modal تأكيد حذف المحافظة الأمني الحساس ─── */}
      {showDeleteGovModal && targetGovToDelete && (
        <div className="modal-overlay" onClick={() => setShowDeleteGovModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ width: 480, borderTop: '4px solid #ef4444' }}>
            <div className="modal-title" style={{ color: '#b91c1c', display: 'flex', alignItems: 'center', gap: 8 }}>
              <TrashIcon size={20} />
              حذف محافظة ({targetGovToDelete.name}) بالكامل
            </div>
            
            <p style={{ fontSize: 13, color: '#475569', lineHeight: 1.6, margin: '12px 0 16px 0' }}>
              تحذير: أنت على وشك حذف محافظة <strong>{targetGovToDelete.name}</strong> من المنصة. هذا الإجراء سيقوم بتحرير الموارد والتراخيص المربوطة بهذه المحافظة.
            </p>

            {/* كارت تصدير النسخة الاحتياطية */}
            <div style={{
              background: '#fef2f2',
              border: '1px dashed #fca5a5',
              borderRadius: 8,
              padding: 12,
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
              <div>
                <strong style={{ fontSize: 13, color: '#991b1b', display: 'block', marginBottom: 2 }}>
                  أخذ نسخة احتياطية (Recommended)
                </strong>
                <span style={{ fontSize: 11, color: '#7f1d1d' }}>
                  تصدير ملف شامل لكافة مطاعم، سائقي، طلبات، وأحياء المحافظة قبل الحذف
                </span>
              </div>
              <button
                type="button"
                className="btn"
                onClick={handleExportBackupBeforeDelete}
                style={{ background: '#dc2626', color: '#fff', fontSize: 12, padding: '6px 12px', whiteSpace: 'nowrap' }}
              >
                تنزيل Backup
              </button>
            </div>

            <form onSubmit={handleConfirmDeleteGov}>
              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 700, color: '#1e293b' }}>
                  أدخل كلمة مرور السوبر أدمن لتأكيد الحذف:
                </label>
                <input
                  type="password"
                  className="form-input"
                  required
                  placeholder="كلمة مرور الحساب الحالي"
                  value={superAdminPasswordConfirm}
                  onChange={(e) => setSuperAdminPasswordConfirm(e.target.value)}
                  style={{ borderColor: '#fca5a5' }}
                />
              </div>

              <div className="modal-actions" style={{ marginTop: 20 }}>
                <button
                  type="submit"
                  className="btn"
                  style={{ flex: 1, background: '#dc2626', color: '#ffffff', fontWeight: 700 }}
                  disabled={deletingGov || !superAdminPasswordConfirm}
                >
                  {deletingGov ? 'جاري التأكد والحذف...' : 'تأكيد الحذف النهائي'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ flex: 1 }}
                  onClick={() => setShowDeleteGovModal(false)}
                >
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
