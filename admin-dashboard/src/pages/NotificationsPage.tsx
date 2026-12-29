import React, { useState, useEffect } from 'react';
import { driversAPI, restaurantsAPI, restaurantZonesAPI, settingsAPI, notificationsAPI, governoratesAPI } from '../services/api';
import { getMediaUrl } from '../utils/formatters';
import { useAuth } from '../hooks/useAuth';

import { BellIcon, SearchIcon, SettingsIcon } from '../components/common/Icons';

export default function NotificationsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'admin' && (user?.isSuperAdmin || user?.governorateId === null);
  const [governorates, setGovernorates] = useState<any[]>([]);
  const [scopeMode, setScopeMode] = useState<'all' | 'selected'>('all');
  const [governorateIds, setGovernorateIds] = useState<string[]>([]);
  useEffect(() => {
    if (isSuperAdmin) governoratesAPI.getAll().then(res => setGovernorates(res.data || [])).catch(() => setErrorMsg('تعذر تحميل المحافظات'));
  }, [isSuperAdmin]);
  const [activeTab, setActiveTab] = useState<'send' | 'templates'>('send');

  useEffect(() => {
    if (!isSuperAdmin && activeTab === 'templates') {
      setActiveTab('send');
    }
  }, [activeTab, isSuperAdmin]);
  
  // ─── Tab 1 States: Send ───
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [target, setTarget] = useState<'drivers' | 'restaurants' | 'zone_restaurants'>('drivers');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState('');
  
  const [drivers, setDrivers] = useState<any[]>([]);
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sending, setSending] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  // ─── Tab 2 States: Templates ───
  const [templates, setTemplates] = useState<Record<string, { title: string; body: string; variables: string[] }>>({});
  const [savingTemplates, setSavingTemplates] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoadingTemplates(true);
      const [driversRes, restRes, zonesRes, templatesRes] = await Promise.all([
        driversAPI.getAll().catch(() => ({ data: [] })),
        restaurantsAPI.getAll().catch(() => ({ data: [] })),
        restaurantZonesAPI.getAll().catch(() => ({ data: [] })),
        notificationsAPI.getTemplates().catch(() => ({ data: {} })),
      ]);

      setDrivers(driversRes.data || []);
      setRestaurants(restRes.data || []);
      setZones(zonesRes.data || []);
      setTemplates(templatesRes.data || {});
    } catch (err) {
      console.error('Failed to load data for notifications page:', err);
    } finally {
      setLoadingTemplates(false);
    }
  };

  const handleSelectAll = (items: any[]) => {
    setSelectedIds(items.map(item => item.id));
  };

  const handleDeselectAll = () => {
    setSelectedIds([]);
  };

  const handleToggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter(x => x !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setErrorMsg('يرجى ملء جميع الحقول المطلوبة (العنوان ونص التنبيه)');
      return;
    }

    if (target === 'zone_restaurants' && !selectedZoneId) {
      setErrorMsg('يرجى تحديد المنطقة المستهدفة للشركاء');
      return;
    }

    if (isSuperAdmin && scopeMode === 'selected' && governorateIds.length === 0) {
      setErrorMsg('يرجى اختيار محافظة واحدة على الأقل');
      return;
    }

    setSending(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      await notificationsAPI.send({
        governorateIds: isSuperAdmin ? (scopeMode === 'all' ? [] : governorateIds) : undefined,
        target,
        title,
        body,
        imageUrl: imageUrl.trim() || undefined,
        ids: (target === 'drivers' || target === 'restaurants') ? selectedIds : undefined,
        zoneId: target === 'zone_restaurants' ? selectedZoneId : undefined,
      });

      setSuccessMsg('تم إرسال الإشعار بنجاح لجميع الجهات المستهدفة');
      setTitle('');
      setBody('');
      setImageUrl('');
      setSelectedIds([]);
      setSelectedZoneId('');
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'فشل إرسال الإشعار، يرجى المحاولة مرة أخرى.');
    } finally {
      setSending(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setUploadingImage(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await notificationsAPI.uploadImage(formData);
      if (res.data?.url) {
        setImageUrl(res.data.url);
        setSuccessMsg('تم رفع صورة الإشعار بنجاح');
      }
    } catch (err: any) {
      setErrorMsg('فشل رفع الصورة، يرجى المحاولة مرة أخرى.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveTemplates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTemplates(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      const updates = Object.keys(templates).reduce((acc, key) => {
        acc[key] = { title: templates[key].title, body: templates[key].body };
        return acc;
      }, {} as any);
      await notificationsAPI.updateTemplates(updates);
      setSuccessMsg('تم حفظ وتحديث قوالب الإشعارات التلقائية بنجاح');
    } catch (err: any) {
      setErrorMsg('فشل حفظ القوالب، يرجى المحاولة لاحقاً.');
    } finally {
      setSavingTemplates(false);
    }
  };

  const handleResetTemplate = async (key: string) => {
    if (!window.confirm('هل أنت متأكد من إعادة هذا القالب إلى النص الافتراضي؟')) return;
    try {
      await notificationsAPI.resetTemplates(key);
      const res = await notificationsAPI.getTemplates();
      setTemplates(res.data || {});
      setSuccessMsg('تم إعادة تعيين القالب للافتراضي بنجاح');
    } catch (err) {
      setErrorMsg('فشل إعادة تعيين القالب.');
    }
  };

  // بيانات افتراضية للمعاينة الحية
  const dummyVars: Record<string, string | number> = {
    orderNumber: '12409',
    address: 'المنصور، شارع 14 رمضان',
    price: '3,000',
    driverName: 'عمر الفاروق',
    balance: '1,500',
    amount: '10,000',
    newBalance: '11,500',
  };

  const templateLabels: Record<string, string> = {
    newOrderBroadcast: 'إرسال طلب جديد للسائقين (بث)',
    orderAssigned: 'قبول الطلب وتعيين الكابتن (تنبيه المطعم)',
    orderArrivedRestaurant: 'وصول الكابتن للمطعم (تنبيه المطعم)',
    orderPickedUp: 'استلام الكابتن للطلب وبدء التوصيل (تنبيه المطعم)',
    orderDelivered: 'تم توصيل الطلب بنجاح (تنبيه المطعم)',
    orderCancelled: 'إلغاء الطلب (تنبيه المطعم)',
    noDriversAvailable: '⏳ عدم توفر كابتن للتوصيل (تنبيه المطعم)',
    lowWalletBalance: 'رصيد المحفظة منخفض (تنبيه السائق)',
    walletRecharged: 'تم شحن المحفظة بنجاح (تنبيه السائق)',
  };

  const renderLivePreview = (titleTpl: string, bodyTpl: string) => {
    const interpolate = (tpl: string) => {
      return tpl.replace(/\{\{(\w+)\}\}/g, (_, key) =>
        dummyVars[key] !== undefined ? String(dummyVars[key]) : `{{${key}}}`
      );
    };
    return {
      title: interpolate(titleTpl),
      body: interpolate(bodyTpl),
    };
  };

  // Filter items based on query
  const withinScope = (item: any) => !isSuperAdmin || scopeMode === 'all' || governorateIds.includes(item.governorateId);
  const filteredDrivers = drivers.filter(withinScope).filter(d => 
    d.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    d.phone.includes(searchQuery)
  );

  const filteredRestaurants = restaurants.filter(withinScope).filter(r => 
    r.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    r.phone.includes(searchQuery)
  );

  return (
    <div style={{ paddingBottom: 40 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#0f172a' }}>مركز إدارة الإشعارات</h2>
          <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: 14 }}>بث رسائل وتنبيهات فورية وإدارة نصوص الإشعارات التلقائية للنظام</p>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 12, borderBottom: '2px solid #e2e8f0', marginBottom: 24 }}>
        <button
          onClick={() => { setActiveTab('send'); setSuccessMsg(''); setErrorMsg(''); }}
          style={{
            padding: '12px 20px',
            fontSize: 14,
            fontWeight: 'bold',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'send' ? '3px solid var(--primary)' : '3px solid transparent',
            color: activeTab === 'send' ? 'var(--primary)' : '#64748b',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <BellIcon size={18} />
          <span>إرسال إشعار مباشر</span>
        </button>
        {isSuperAdmin && (
          <button
            onClick={() => { setActiveTab('templates'); setSuccessMsg(''); setErrorMsg(''); }}
            style={{
              padding: '12px 20px',
              fontSize: 14,
              fontWeight: 'bold',
              border: 'none',
              background: 'none',
              borderBottom: activeTab === 'templates' ? '3px solid var(--primary)' : '3px solid transparent',
              color: activeTab === 'templates' ? 'var(--primary)' : '#64748b',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <SettingsIcon size={18} />
            <span>قوالب الإشعارات التلقائية</span>
          </button>
        )}
      </div>

      {successMsg && (
        <div style={{ padding: 12, borderRadius: 8, backgroundColor: '#e6f4ea', color: '#137333', fontWeight: 'bold', fontSize: 14, marginBottom: 20 }}>
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div style={{ padding: 12, borderRadius: 8, backgroundColor: '#fdf2f2', color: '#c53030', fontWeight: 'bold', fontSize: 14, marginBottom: 20 }}>
          {errorMsg}
        </div>
      )}

      {activeTab === 'send' ? (
        <form onSubmit={handleSendNotification} className="card" style={{ padding: 24, borderRadius: 16 }}>
          <div style={{ marginBottom: 20 }}>
            {isSuperAdmin ? <>
              <label>نطاق إرسال الإشعار</label>
              <select className="form-input" value={scopeMode} onChange={e => {
                setScopeMode(e.target.value as 'all' | 'selected'); setSelectedIds([]); setSelectedZoneId('');
              }}>
                <option value="all">كل المحافظات</option>
                <option value="selected">محافظات محددة</option>
              </select>
              {scopeMode === 'selected' && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 12 }}>
                {governorates.map(gov => <label key={gov.id}>
                  <input type="checkbox" checked={governorateIds.includes(gov.id)} onChange={e => {
                    setGovernorateIds(ids => e.target.checked ? [...ids, gov.id] : ids.filter(id => id !== gov.id));
                    setSelectedIds([]); setSelectedZoneId('');
                  }} /> {gov.name}
                </label>)}
              </div>}
              <p>الإرسال يشمل الجمهور المختار ضمن هذا النطاق. اختيار حسابات أو منطقة يضيّق نطاق المستلمين.</p>
            </> : <p>سيُرسل الإشعار إلى المستخدمين المستهدفين في محافظتك فقط.</p>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
            <div>
              <label style={{ fontSize: 13, fontWeight: 'bold', color: 'var(--text-primary)', display: 'block', marginBottom: 6 }}>عنوان الإشعار</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: تحديث أمني هام للسائقين"
                required
                className="form-input"
                style={{ backgroundColor: 'white', color: 'var(--text-primary)' }}
              />
            </div>
            <div>
              <label style={{ fontSize: 13, fontWeight: 'bold', color: 'var(--text-primary)', display: 'block', marginBottom: 6 }}>الجمهور المستهدف</label>
              <select
                value={target}
                onChange={(e) => { setTarget(e.target.value as any); setSelectedIds([]); }}
                className="form-input"
                style={{ backgroundColor: 'white', color: 'var(--text-primary)' }}
              >
                <option value="drivers">السائقين (تحديد مخصص أو الكل)</option>
                <option value="restaurants">الشركاء (تحديد مخصص أو الكل)</option>
                <option value="zone_restaurants">الشركاء في منطقة جغرافية معينة</option>
              </select>
            </div>
          </div>

          <div style={{ marginBottom: 20 }}>
            <label style={{ fontSize: 13, fontWeight: 'bold', color: 'var(--text-primary)', display: 'block', marginBottom: 6 }}>نص الإشعار</label>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="اكتب تفاصيل التنبيه التي ستظهر على الهواتف..."
              required
              className="form-input"
              style={{ resize: 'none', backgroundColor: 'white', color: 'var(--text-primary)' }}
            />
          </div>

          <div style={{ marginBottom: 20 }}>
            <label style={{ fontSize: 13, fontWeight: 'bold', color: 'var(--text-primary)', display: 'block', marginBottom: 6 }}>
              صورة الإشعار <span style={{ color: '#94a3b8', fontWeight: 'normal' }}>(اختياري)</span>
            </label>
            <div style={{ display: 'flex', gap: 15, alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <input
                  type="file"
                  id="notification-image-upload"
                  accept="image/*"
                  onChange={handleImageUpload}
                  style={{ display: 'none' }}
                  disabled={uploadingImage}
                />
                <label
                  htmlFor="notification-image-upload"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 16px',
                    backgroundColor: '#f1f5f9',
                    color: '#475569',
                    borderRadius: 8,
                    cursor: uploadingImage ? 'not-allowed' : 'pointer',
                    fontWeight: 'bold',
                    fontSize: 13,
                    border: '1px dashed #cbd5e1',
                    transition: 'all 0.2s',
                  }}
                >
                  {uploadingImage ? 'جاري الرفع...' : 'اختر صورة لرفعها'}
                </label>
              </div>

              {imageUrl && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img
                    src={getMediaUrl(imageUrl)}
                    alt="معاينة"
                    style={{ width: 60, height: 60, borderRadius: 8, objectFit: 'cover', border: '2px solid #e2e8f0' }}
                  />
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    style={{
                      padding: '4px 8px',
                      fontSize: 11,
                      backgroundColor: '#fee2e2',
                      color: '#ef4444',
                      border: 'none',
                      borderRadius: 6,
                      cursor: 'pointer',
                      fontWeight: 'bold',
                    }}
                  >
                    حذف الصورة
                  </button>
                </div>
              )}
            </div>
            <p style={{ fontSize: 12, color: '#94a3b8', margin: '6px 0 0 0' }}>سيتم رفع الملف مباشرة إلى السيرفر لعرضه كصورة إشعار منبثقة على الهواتف</p>
          </div>

          {target === 'zone_restaurants' && (
            <div style={{ marginBottom: 20, maxWidth: 350 }}>
              <label style={{ fontSize: 13, fontWeight: 'bold', color: 'var(--text-primary)', display: 'block', marginBottom: 6 }}>اختر منطقة الشركاء</label>
              <select
                value={selectedZoneId}
                onChange={(e) => setSelectedZoneId(e.target.value)}
                className="form-input"
                style={{ backgroundColor: 'white', color: 'var(--text-primary)' }}
              >
                <option value="">-- اختر المنطقة --</option>
                {zones.filter(withinScope).map(z => (
                  <option key={z.id} value={z.id}>{z.name}</option>
                ))}
              </select>
            </div>
          )}

          {(target === 'drivers' || target === 'restaurants') && (
            <div style={{ marginBottom: 20, border: '1px solid #e2e8f0', borderRadius: 12, padding: 16, backgroundColor: '#f8fafc' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
                <div>
                  <strong style={{ fontSize: 14, color: '#334155' }}>
                    قائمة {target === 'drivers' ? 'السائقين' : 'الشركاء'} المتاحة ({selectedIds.length} محدد من أصل {target === 'drivers' ? drivers.length : restaurants.length})
                  </strong>
                  <p style={{ margin: '2px 0 0 0', fontSize: 11, color: '#64748b' }}>إذا لم تقم بتحديد أي مستلم، سيتم إرسال الإشعار للجميع تلقائياً</p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ fontSize: 12, padding: '4px 10px', backgroundColor: '#e2e8f0', border: 'none', color: '#334155' }}
                    onClick={() => handleSelectAll(target === 'drivers' ? filteredDrivers : filteredRestaurants)}
                  >
                    تحديد الكل بالبحث
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ fontSize: 12, padding: '4px 10px', backgroundColor: '#f1f5f9', border: 'none', color: '#64748b' }}
                    onClick={handleDeselectAll}
                  >
                    إلغاء التحديد
                  </button>
                </div>
              </div>

              {/* Search input inside list */}
              <div style={{ position: 'relative', marginBottom: 12 }}>
                <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}>
                  <SearchIcon />
                </span>
                <input
                  type="text"
                  placeholder={`ابحث عن ${target === 'drivers' ? 'سائق' : 'شريك'} بالاسم أو رقم الهاتف...`}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="form-input"
                  style={{ padding: '8px 36px 8px 12px', fontSize: 13, backgroundColor: 'white', color: 'var(--text-primary)' }}
                />
              </div>

              {/* Checkbox grid list */}
              <div style={{ maxHeight: 250, overflowY: 'auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, paddingRight: 4 }}>
                {target === 'drivers' ? (
                  filteredDrivers.map(d => (
                    <label
                      key={d.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: 10,
                        backgroundColor: selectedIds.includes(d.id) ? '#eff6ff' : 'white',
                        border: selectedIds.includes(d.id) ? '1px solid #3b82f6' : '1px solid #e2e8f0',
                        borderRadius: 8,
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(d.id)}
                        onChange={() => handleToggleSelect(d.id)}
                        style={{ cursor: 'pointer', width: 16, height: 16 }}
                      />
                      {d.photo ? (
                        <img src={getMediaUrl(d.photo)} alt="" style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover' }} />
                      ) : (
                        <div style={{ width: 28, height: 28, borderRadius: '50%', backgroundColor: 'var(--primary-bg)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 'bold' }}>
                          {d.name.charAt(0)}
                        </div>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 'bold', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.name}</div>
                        <div style={{ fontSize: 11, color: '#64748b', direction: 'ltr', textAlign: 'right' }}>{d.phone}</div>
                      </div>
                    </label>
                  ))
                ) : (
                  filteredRestaurants.map(r => (
                    <label
                      key={r.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: 10,
                        backgroundColor: selectedIds.includes(r.id) ? '#eff6ff' : 'white',
                        border: selectedIds.includes(r.id) ? '1px solid #3b82f6' : '1px solid #e2e8f0',
                        borderRadius: 8,
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(r.id)}
                        onChange={() => handleToggleSelect(r.id)}
                        style={{ cursor: 'pointer', width: 16, height: 16 }}
                      />
                      {r.imageUrl ? (
                        <img src={getMediaUrl(r.imageUrl)} alt="" style={{ width: 28, height: 28, borderRadius: 6, objectFit: 'cover' }} />
                      ) : (
                        <div style={{ width: 28, height: 28, borderRadius: 6, backgroundColor: 'var(--primary-bg)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 'bold' }}>
                          {r.name.charAt(0)}
                        </div>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 'bold', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</div>
                        <div style={{ fontSize: 11, color: '#64748b', direction: 'ltr', textAlign: 'right' }}>{r.phone}</div>
                      </div>
                    </label>
                  ))
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={sending}
            style={{ width: '100%', padding: '12px', fontSize: 14, fontWeight: 'bold', borderRadius: 8 }}
          >
            {sending ? 'جاري بث الإشعارات...' : 'إرسال وبث التنبيه الآن'}
          </button>
        </form>
      ) : isSuperAdmin ? (
        <form onSubmit={handleSaveTemplates} style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {loadingTemplates ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>جاري تحميل القوالب التلقائية...</div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 20 }}>
                {Object.keys(templates).map((key) => {
                  const tpl = templates[key];
                  const preview = renderLivePreview(tpl.title, tpl.body);
                  return (
                    <div
                      key={key}
                      className="card animate-fade-in"
                      style={{
                        padding: 20,
                        borderRadius: 14,
                        border: '1px solid #e2e8f0',
                        backgroundColor: 'white',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          borderBottom: '1px solid #f1f5f9',
                          paddingBottom: 12,
                          marginBottom: 16,
                        }}
                      >
                        <h4 style={{ margin: 0, fontSize: 15, fontWeight: 'bold', color: '#1e293b' }}>
                          {templateLabels[key] || key}
                        </h4>
                        <button
                          type="button"
                          onClick={() => handleResetTemplate(key)}
                          className="btn btn-sm"
                          style={{
                            fontSize: 11,
                            backgroundColor: '#f1f5f9',
                            color: '#64748b',
                            border: 'none',
                            padding: '4px 10px',
                            cursor: 'pointer',
                          }}
                        >
                          استعادة الافتراضي
                        </button>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                        {/* تحرير الحقول */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                          <div>
                            <label style={{ fontSize: 12, fontWeight: 'bold', color: '#475569', display: 'block', marginBottom: 4 }}>
                              عنوان الإشعار
                            </label>
                            <input
                              type="text"
                              value={tpl.title}
                              onChange={(e) => {
                                const newTpl = { ...tpl, title: e.target.value };
                                setTemplates({ ...templates, [key]: newTpl });
                              }}
                              className="form-input"
                              style={{ backgroundColor: '#f8fafc', color: 'var(--text-primary)' }}
                            />
                          </div>

                          <div>
                            <label style={{ fontSize: 12, fontWeight: 'bold', color: '#475569', display: 'block', marginBottom: 4 }}>
                              نص الإشعار
                            </label>
                            <textarea
                              rows={3}
                              value={tpl.body}
                              onChange={(e) => {
                                const newTpl = { ...tpl, body: e.target.value };
                                setTemplates({ ...templates, [key]: newTpl });
                              }}
                              className="form-input"
                              style={{ backgroundColor: '#f8fafc', color: 'var(--text-primary)', resize: 'none' }}
                            />
                          </div>

                          {/* المتغيرات المتاحة */}
                          <div>
                            <span style={{ fontSize: 11, fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: 6 }}>
                              المتغيرات المتاحة (انقر للنسخ):
                            </span>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {tpl.variables?.map((v) => (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(`{{${v}}}`);
                                    alert(`تم نسخ {{${v}}} للذاكرة، يمكنك لصقها الآن!`);
                                  }}
                                  style={{
                                    fontSize: 11,
                                    padding: '3px 8px',
                                    borderRadius: 6,
                                    border: '1px solid #dbeafe',
                                    backgroundColor: '#eff6ff',
                                    color: '#1e40af',
                                    cursor: 'pointer',
                                    fontWeight: 'bold',
                                  }}
                                >
                                  {`{{${v}}}`}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* معاينة الهاتف الحية */}
                        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                          <div style={{ fontSize: 11, fontWeight: 'bold', color: '#94a3b8', marginBottom: 6 }}>
                            معاينة حية على الهاتف (مثال تجريبي):
                          </div>
                          <div
                            style={{
                              backgroundColor: '#1e293b',
                              color: 'white',
                              borderRadius: 12,
                              padding: 14,
                              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                              position: 'relative',
                            }}
                          >
                            <div style={{ display: 'flex', justifySelf: 'space-between', width: '100%', marginBottom: 6 }}>
                              <span style={{ fontSize: 10, color: '#94a3b8' }}>تيم السند للتوصيل</span>
                              <span style={{ fontSize: 10, color: '#94a3b8', marginRight: 'auto' }}>الآن</span>
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 4, color: '#f8fafc' }}>
                              {preview.title || '(بدون عنوان)'}
                            </div>
                            <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.4 }}>
                              {preview.body || '(بدون نص)'}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={savingTemplates}
                style={{
                  padding: '14px',
                  fontSize: 14,
                  fontWeight: 'bold',
                  borderRadius: 10,
                  boxShadow: '0 4px 12px rgba(209, 35, 99, 0.2)',
                  marginTop: 10,
                  cursor: 'pointer',
                }}
              >
                {savingTemplates ? 'جاري حفظ التغييرات...' : 'حفظ وتحديث القوالب التلقائية بنجاح'}
              </button>
            </>
          )}
        </form>
      ) : null}
    </div>
  );
}
