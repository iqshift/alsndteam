import React, { useState, useEffect } from 'react';
import { bannersAPI, governoratesAPI, BACKEND_BASE_URL } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { GlobeIcon, PlusIcon, TrashIcon, CheckCircleIcon, UploadIcon, RefreshIcon, ExternalLinkIcon } from '../components/common/Icons';

interface BannerItem {
  id: string;
  title?: string;
  imageUrl: string;
  linkUrl?: string;
  governorateId?: string | null;
  governorateIds?: string[];
  isActive: boolean;
  orderIndex: number;
  createdAt: string;
  governorate?: { id: string; name: string };
  governorates?: Array<{ governorate: { id: string; name: string } }>;
}

export default function BannersPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.isSuperAdmin || (user?.role === 'admin' && user?.governorateId === null);

  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [autoScrollInterval, setAutoScrollInterval] = useState<number>(4);
  const [savingInterval, setSavingInterval] = useState(false);
  const [governorates, setGovernorates] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingBanner, setEditingBanner] = useState<BannerItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formLinkUrl, setFormLinkUrl] = useState('');
  const [formGovernorateIds, setFormGovernorateIds] = useState<string[]>([]);
  const [formOrderIndex, setFormOrderIndex] = useState<number>(0);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fetchBanners = async () => {
    setLoading(true);
    try {
      const res = await bannersAPI.getAll();
      if (res.data) {
        setBanners(res.data.banners || []);
        setAutoScrollInterval(res.data.autoScrollInterval || 4);
      }
    } catch (err) {
      console.error('Error fetching banners:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBanners();
    if (isSuperAdmin) {
      governoratesAPI.getAll().then((res) => {
        if (Array.isArray(res.data)) {
          setGovernorates(res.data);
        }
      }).catch(() => {});
    }
  }, [isSuperAdmin]);

  const handleSaveInterval = async (newVal: number) => {
    setSavingInterval(true);
    try {
      await bannersAPI.updateInterval(newVal);
      setAutoScrollInterval(newVal);
    } catch (err) {
      alert('حدث خطأ أثناء حفظ مدة التنقل');
    } finally {
      setSavingInterval(false);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingBanner(null);
    setFormTitle('');
    setFormImageUrl('');
    setFormLinkUrl('');
    setFormGovernorateIds(user?.governorateId ? [user.governorateId] : []);
    setFormOrderIndex(banners.length);
    setShowModal(true);
  };

  const handleOpenEditModal = (b: BannerItem) => {
    setEditingBanner(b);
    setFormTitle(b.title || '');
    setFormImageUrl(b.imageUrl || '');
    setFormLinkUrl(b.linkUrl || '');
    setFormGovernorateIds(getBannerGovernorateIds(b));
    setFormOrderIndex(b.orderIndex || 0);
    setShowModal(true);
  };

  const getBannerGovernorateIds = (banner: BannerItem) => {
    const relationIds = banner.governorates?.map((item) => item.governorate.id) || [];
    const legacyIds = banner.governorateId ? [banner.governorateId] : [];
    return Array.from(new Set([...relationIds, ...legacyIds]));
  };

  const getBannerGovernorateLabel = (banner: BannerItem) => {
    const relationNames = banner.governorates?.map((item) => item.governorate.name).filter(Boolean) || [];
    const legacyNames = banner.governorate ? [banner.governorate.name] : [];
    const names = Array.from(new Set([...relationNames, ...legacyNames]));

    if (names.length === 0) return 'عام لكل المحافظات';
    if (names.length === 1) return names[0];
    return `${names.slice(0, 2).join('، ')}${names.length > 2 ? ` +${names.length - 2}` : ''}`;
  };

  const toggleGovernorateSelection = (id: string) => {
    setFormGovernorateIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await bannersAPI.uploadImage(formData);
      if (res.data?.imageUrl) {
        setFormImageUrl(res.data.imageUrl);
      }
    } catch (err) {
      alert('فشل رفع الصورة، يرجى التأكد من أن الملف صورة صالحة');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formImageUrl) {
      alert('يرجى رفع صورة للبانر الإعلاني');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: formTitle || undefined,
        imageUrl: formImageUrl,
        linkUrl: formLinkUrl || undefined,
        governorateId: formGovernorateIds.length === 1 ? formGovernorateIds[0] : null,
        governorateIds: formGovernorateIds,
        orderIndex: formOrderIndex,
      };

      if (editingBanner) {
        await bannersAPI.update(editingBanner.id, payload);
      } else {
        await bannersAPI.create(payload);
      }

      setShowModal(false);
      fetchBanners();
    } catch (err) {
      alert('حدث خطأ أثناء حفظ البانر');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (b: BannerItem) => {
    try {
      await bannersAPI.update(b.id, { isActive: !b.isActive });
      setBanners(prev => prev.map(item => item.id === b.id ? { ...item, isActive: !item.isActive } : item));
    } catch (err) {
      alert('فشل تغيير حالة البانر');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('هل أنت تأكد من رغبتك في حذف هذا البانر الإعلاني؟')) return;
    try {
      await bannersAPI.delete(id);
      setBanners(prev => prev.filter(item => item.id !== id));
    } catch (err) {
      alert('حدث خطأ أثناء الحذف');
    }
  };

  return (
    <div style={{ padding: '24px 16px', maxWidth: 1200, margin: '0 auto', fontFamily: 'Cairo, sans-serif' }}>
      
      {/* ─── Page Header ─── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 900, color: 'var(--text)', margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <GlobeIcon size={26} style={{ color: 'var(--primary)' }} />
            <span>البانرات الإعلانية</span>
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
            إدارة الصور الترويجية والإعلانات المتحركة في أعلى شاشة تطبيق المطعم — <strong>المقاس الموصى به لرفع الصور: 800 × 360 بكسل</strong>
          </p>
        </div>

        <button
          className="btn btn-primary"
          onClick={handleOpenCreateModal}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px', fontSize: 14, fontWeight: 700, borderRadius: 12 }}
        >
          <PlusIcon size={18} />
          <span>إضافة بانر جديد</span>
        </button>
      </div>

      {/* ─── Auto Scroll Duration Settings Bar ─── */}
      {isSuperAdmin && <div className="card" style={{ padding: 18, marginBottom: 24, borderRadius: 16, background: 'var(--card-bg)', border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: 'rgba(92,115,255,0.1)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <RefreshIcon size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--text)' }}>مدة التنقل التلقائي بين البانرات</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>تحديد المدة الزمانية بالثواني قبل الانتقال التلقائي للصورة التالية في تطبيق المطعم</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {[3, 4, 5, 6, 8, 10].map(sec => (
              <button
                key={sec}
                disabled={savingInterval}
                onClick={() => handleSaveInterval(sec)}
                style={{
                  padding: '6px 14px',
                  borderRadius: 10,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: autoScrollInterval === sec ? '2px solid var(--primary)' : '1px solid var(--border)',
                  background: autoScrollInterval === sec ? 'var(--primary-bg)' : 'transparent',
                  color: autoScrollInterval === sec ? 'var(--primary)' : 'var(--text)',
                  transition: 'all 0.2s ease',
                }}
              >
                {sec} ثوانٍ
              </button>
            ))}
          </div>
        </div>
      </div>}

      {/* ─── Banners Grid ─── */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 60, color: 'var(--text-muted)' }}>جاري تحميل البانرات...</div>
      ) : banners.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '60px 20px', borderRadius: 16 }}>
          <GlobeIcon size={48} style={{ color: 'var(--text-muted)', marginBottom: 12 }} />
          <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text)', margin: '0 0 6px 0' }}>لا توجد بانرات إعلانية</h3>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>قم بإضافة بانر إعلاني جديد ليظهر في أعلى شاشة تطبيق المطعم</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 20 }}>
          {banners.map((b) => {
            const fullImg = b.imageUrl.startsWith('http') ? b.imageUrl : `${BACKEND_BASE_URL}${b.imageUrl}`;
            return (
              <div
                key={b.id}
                className="card"
                style={{
                  padding: 0,
                  borderRadius: 16,
                  overflow: 'hidden',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  background: 'var(--card-bg)',
                  opacity: b.isActive ? 1 : 0.65,
                  transition: 'all 0.2s ease',
                }}
              >
                {/* Banner Image Preview */}
                <div style={{ position: 'relative', width: '100%', height: 140, background: '#f1f5f9' }}>
                  <img
                    src={fullImg}
                    alt={b.title || 'بانر إعلاني'}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  {/* Governorate Badge */}
                  <span
                    style={{
                      position: 'absolute',
                      top: 10,
                      right: 10,
                      padding: '4px 10px',
                      borderRadius: 20,
                      fontSize: 11,
                      fontWeight: 800,
                      background: 'rgba(0,0,0,0.65)',
                      color: '#ffffff',
                      backdropFilter: 'blur(4px)',
                    }}
                  >
                    {getBannerGovernorateLabel(b)}
                  </span>

                  {/* Active Toggle Badge */}
                  <button
                    onClick={() => handleToggleActive(b)}
                    style={{
                      position: 'absolute',
                      top: 10,
                      left: 10,
                      padding: '4px 10px',
                      borderRadius: 20,
                      fontSize: 11,
                      fontWeight: 800,
                      border: 'none',
                      cursor: 'pointer',
                      background: b.isActive ? '#10b981' : '#94a3b8',
                      color: 'white',
                    }}
                  >
                    {b.isActive ? 'مفعّل' : 'معطّل'}
                  </button>
                </div>

                {/* Content Details */}
                <div style={{ padding: 16, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)', margin: '0 0 6px 0' }}>
                      {b.title || 'بانر ترويجي'}
                    </h3>
                    
                    {b.linkUrl ? (
                      <a
                        href={b.linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          fontSize: 12,
                          color: 'var(--primary)',
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          wordBreak: 'break-all',
                        }}
                      >
                        <ExternalLinkIcon size={13} />
                        <span>{b.linkUrl}</span>
                      </a>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>بدون رابط توجيهي</span>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => handleOpenEditModal(b)}
                      style={{ fontSize: 12, fontWeight: 700 }}
                    >
                      تعديل
                    </button>

                    <button
                      className="btn btn-sm"
                      onClick={() => handleDelete(b.id)}
                      style={{ background: '#fef2f2', color: '#ef4444', border: '1px solid #fca5a5', padding: '5px 10px' }}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── Modal: Create / Edit Banner ─── */}
      {showModal && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div className="modal-content" style={{ background: 'var(--card-bg)', width: '100%', maxWidth: 500, borderRadius: 20, padding: 24, boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <h2 style={{ fontSize: 18, fontWeight: 900, color: 'var(--text)', margin: '0 0 16px 0' }}>
              {editingBanner ? 'تعديل البانر الإعلاني' : 'إضافة بانر إعلاني جديد'}
            </h2>

            <form onSubmit={handleSubmit}>
              {/* Image Upload Area */}
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: 'var(--text)', marginBottom: 6 }}>
                  صورة البانر <span style={{ color: '#ef4444' }}>*</span>
                </label>

                {formImageUrl ? (
                  <div style={{ position: 'relative', width: '100%', height: 130, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)', marginBottom: 8 }}>
                    <img
                      src={formImageUrl.startsWith('http') ? formImageUrl : `${BACKEND_BASE_URL}${formImageUrl}`}
                      alt="معاينة"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <button
                      type="button"
                      onClick={() => setFormImageUrl('')}
                      style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(239,68,68,0.9)', color: 'white', border: 'none', borderRadius: '50%', width: 26, height: 26, cursor: 'pointer', fontWeight: 800 }}
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <label
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      height: 120,
                      border: '2px dashed var(--border)',
                      borderRadius: 12,
                      cursor: 'pointer',
                      background: 'rgba(0,0,0,0.02)',
                    }}
                  >
                    <UploadIcon size={28} style={{ color: 'var(--primary)', marginBottom: 6 }} />
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                      {uploading ? 'جاري رفع الصورة...' : 'انقر لرفع صورة البانر'}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--primary)', marginTop: 4 }}>
                      المقاس الموصى به: 800 × 360 بكسل (أو نسبة 16:7)
                    </span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} style={{ display: 'none' }} />
                  </label>
                )}
              </div>

              {/* Title */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: 'var(--text)', marginBottom: 6 }}>
                  عنوان البانر (اختياري)
                </label>
                <input
                  type="text"
                  className="input"
                  placeholder="مثال: عرض الخصم الذهبي"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', fontSize: 13 }}
                />
              </div>

              {/* Redirect Link */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: 'var(--text)', marginBottom: 6 }}>
                  رابط التوجيه عند الضغط (اختياري)
                </label>
                <input
                  type="url"
                  className="input"
                  placeholder="https://example.com/offer"
                  value={formLinkUrl}
                  onChange={(e) => setFormLinkUrl(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', fontSize: 13, direction: 'ltr' }}
                />
              </div>

              {/* Governorate Selection */}
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: 'var(--text)', marginBottom: 6 }}>
                  نطاق العرض حسب المحافظة
                </label>
                {isSuperAdmin ? (
                  <div>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '10px 12px',
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        marginBottom: 8,
                        cursor: 'pointer',
                        background: formGovernorateIds.length === 0 ? 'var(--primary-bg)' : 'transparent',
                        color: formGovernorateIds.length === 0 ? 'var(--primary)' : 'var(--text)',
                        fontSize: 13,
                        fontWeight: 800,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={formGovernorateIds.length === 0}
                        onChange={() => setFormGovernorateIds([])}
                      />
                      <span>عام لكل المحافظات</span>
                    </label>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
                        gap: 8,
                        maxHeight: 170,
                        overflowY: 'auto',
                        padding: 8,
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                      }}
                    >
                      {governorates.map((g) => {
                        const checked = formGovernorateIds.includes(g.id);
                        return (
                          <label
                            key={g.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 7,
                              padding: '8px 10px',
                              borderRadius: 8,
                              cursor: 'pointer',
                              background: checked ? 'var(--primary-bg)' : 'transparent',
                              color: checked ? 'var(--primary)' : 'var(--text)',
                              fontSize: 12,
                              fontWeight: 800,
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleGovernorateSelection(g.id)}
                            />
                            <span>{g.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(0,0,0,0.03)', fontSize: 13, fontWeight: 700 }}>
                    مخصص لمحافظتك فقط
                  </div>
                )}
              </div>

              {/* Modal Actions */}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowModal(false)}
                  style={{ padding: '10px 18px', fontSize: 13, borderRadius: 10 }}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploading}
                  className="btn btn-primary"
                  style={{ padding: '10px 22px', fontSize: 13, borderRadius: 10, fontWeight: 800 }}
                >
                  {submitting ? 'جاري الحفظ...' : editingBanner ? 'تحديث البانر' : 'إضافة البانر'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
