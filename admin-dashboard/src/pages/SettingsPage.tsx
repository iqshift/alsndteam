import React, { useState, useEffect, useRef } from 'react';
import { settingsAPI, appVersionAPI } from '../services/api';
import { SettingsIcon, KeyIcon, FileTextIcon, EditIcon, EyeIcon, ScaleIcon, UploadIcon, TruckIcon, TrashIcon } from '../components/common/Icons';
import { formatInputPrice, parseInputPrice } from '../utils/formatters';
import { useAuth } from '../hooks/useAuth';

interface OnboardingScreen {
  title: string;
  subtitle: string;
  imageUrl: string;
  bgType?: 'color' | 'image';
  bgColor?: string;
  enabled?: boolean;
}

interface Settings {
  codeLength: number;
  codeChars: string;
  codeSeparator: string;
  codeSeparatorEvery: number;
  platformName: string;
  platformPhone: string;
  maxSearchDuration: number;
  maxSearchRadius: number;
  driverDecisionDuration: number;
  driverDeduction: number;
  restaurantCommission: number;
  adminThemeColor?: string;
  restaurantThemeColor?: string;
  driverThemeColor?: string;
  posThemeColor?: string;
  privacyPolicy?: string;
  termsOfUse?: string;
  businessTypes?: string[];
  onboarding?: OnboardingScreen[];
}

const defaultSettings: Settings = {
  codeLength: 12,
  codeChars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  codeSeparator: '',
  codeSeparatorEvery: 0,
  platformName: 'منصة التوصيل',
  platformPhone: '',
  maxSearchDuration: 20,
  maxSearchRadius: 10,
  driverDecisionDuration: 30,
  driverDeduction: 500,
  restaurantCommission: 500,
  adminThemeColor: '#5C73FF',
  restaurantThemeColor: '#5C73FF',
  driverThemeColor: '#5C73FF',
  posThemeColor: '#5C73FF',
  privacyPolicy: 'سياسة الخصوصية الافتراضية للمنصة...',
  termsOfUse: 'شروط الاستخدام الافتراضية للمنصة...',
  businessTypes: ['مطعم', 'مكتبة', 'بقالة', 'ماركت'],
  onboarding: [
    {
      title: 'أهلاً بك في منصة السند',
      subtitle: 'أسرع شبكة توصيل فوري لربط مطعمك أو متجرك بأسطول من الكباتن المحترفين في بغداد.',
      imageUrl: '',
      bgType: 'color',
      bgColor: '#ffffff',
      enabled: true
    },
    {
      title: 'طلب كابتن بضغطة زر',
      subtitle: 'أدخل بيانات العميل، حدد منطقته وسعر التوصيل، وسيقوم أقرب كابتن متاح بتلبية طلبك فوراً.',
      imageUrl: '',
      bgType: 'color',
      bgColor: '#ffffff',
      enabled: true
    },
    {
      title: 'محفظة ذكية وتتبع مباشر',
      subtitle: 'راقب رصيد محفظتك، واشحن حسابك عبر الأكواد، وتتبع مكان الكابتن على الخريطة في الوقت الفعلي.',
      imageUrl: '',
      bgType: 'color',
      bgColor: '#ffffff',
      enabled: true
    }
  ]
};

const FormattingToolbar = ({ field, onFormat }: { field: 'privacyPolicy' | 'termsOfUse'; onFormat: (field: 'privacyPolicy' | 'termsOfUse', type: string) => void }) => (
  <div style={{ display: 'flex', gap: 6, background: '#f1f5f9', padding: '8px 12px', borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottom: '1px solid #cbd5e1' }}>
    <button
      type="button"
      onClick={() => onFormat(field, 'bold')}
      style={{ padding: '4px 10px', fontSize: 12, fontWeight: 'bold', background: 'white', border: '1px solid #cbd5e1', borderRadius: 4, cursor: 'pointer' }}
      title="نص عريض <b>"
    >
      B
    </button>
    <button
      type="button"
      onClick={() => onFormat(field, 'italic')}
      style={{ padding: '4px 10px', fontSize: 12, fontStyle: 'italic', background: 'white', border: '1px solid #cbd5e1', borderRadius: 4, cursor: 'pointer' }}
      title="نص مائل <i>"
    >
      I
    </button>
    <button
      type="button"
      onClick={() => onFormat(field, 'heading1')}
      style={{ padding: '4px 10px', fontSize: 12, fontWeight: 'bold', background: 'white', border: '1px solid #cbd5e1', borderRadius: 4, cursor: 'pointer' }}
      title="عنوان رئيسي <h1>"
    >
      H1
    </button>
    <button
      type="button"
      onClick={() => onFormat(field, 'heading2')}
      style={{ padding: '4px 10px', fontSize: 12, fontWeight: 'bold', background: 'white', border: '1px solid #cbd5e1', borderRadius: 4, cursor: 'pointer' }}
      title="عنوان فرعي <h2>"
    >
      H2
    </button>
    <button
      type="button"
      onClick={() => onFormat(field, 'para')}
      style={{ padding: '4px 10px', fontSize: 12, background: 'white', border: '1px solid #cbd5e1', borderRadius: 4, cursor: 'pointer' }}
      title="فقرة جديدة <p>"
    >
      P
    </button>
    <button
      type="button"
      onClick={() => onFormat(field, 'list')}
      style={{ padding: '4px 10px', fontSize: 12, background: 'white', border: '1px solid #cbd5e1', borderRadius: 4, cursor: 'pointer' }}
      title="قائمة نقطية <ul>"
    >
      • عنصر قائمة
    </button>
  </div>
);

export default function SettingsPage() {
  const { user } = useAuth();
  const canUpdate = user?.role === 'admin' || user?.permissions?.settings?.update === true;

  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState('');
  const [activeTab, setActiveTab] = useState<'general' | 'codes' | 'privacy' | 'businessTypes' | 'onboarding'>('general');
  const [privacyPreview, setPrivacyPreview] = useState<boolean>(false);
  const [termsPreview, setTermsPreview] = useState<boolean>(false);
  const [uploadingImageIdx, setUploadingImageIdx] = useState<number | null>(null);
  const [previewScreenIdx, setPreviewScreenIdx] = useState<number | null>(null);

  const handleImageUpload = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImageIdx(idx);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await settingsAPI.uploadImage(formData);
      if (res.data && res.data.url) {
        const newOnboarding = [...(settings.onboarding || [])];
        while (newOnboarding.length <= idx) {
          newOnboarding.push({ title: '', subtitle: '', imageUrl: '', bgType: 'color', bgColor: '#ffffff' });
        }
        newOnboarding[idx] = { ...newOnboarding[idx], imageUrl: res.data.url };
        setSettings({ ...settings, onboarding: newOnboarding });
      }
    } catch (err: any) {
      alert('فشل رفع الصورة: ' + (err.response?.data?.message || err.message));
    } finally {
      setUploadingImageIdx(null);
    }
  };

  const insertFormatting = (field: 'privacyPolicy' | 'termsOfUse', type: string) => {
    const textarea = document.getElementById(field) as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selected = text.substring(start, end);

    let replacement = '';
    switch (type) {
      case 'bold':
        replacement = `<b>${selected || 'نص عريض'}</b>`;
        break;
      case 'italic':
        replacement = `<i>${selected || 'نص مائل'}</i>`;
        break;
      case 'heading1':
        replacement = `<h1>${selected || 'عنوان رئيسي'}</h1>`;
        break;
      case 'heading2':
        replacement = `<h2>${selected || 'عنوان فرعي'}</h2>`;
        break;
      case 'list':
        replacement = `\n<ul>\n  <li>${selected || 'عنصر قائمة'}</li>\n</ul>`;
        break;
      case 'para':
        replacement = `<p>${selected || 'فقرة جديدة'}</p>`;
        break;
      default:
        replacement = selected;
    }

    const newValue = text.substring(0, start) + replacement + text.substring(end);
    setSettings({ ...settings, [field]: newValue });

    // Refocus and select
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + replacement.length, start + replacement.length);
    }, 50);
  };

  useEffect(() => { loadSettings(); }, []);

  useEffect(() => {
    const chars = settings.codeChars || 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const len = settings.codeLength || 12;
    const sep = settings.codeSeparator || '';
    const every = settings.codeSeparatorEvery || 4;
    let code = '';
    for (let i = 0; i < len; i++) {
      if (sep && every > 0 && i > 0 && i % every === 0) code += sep;
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPreview(code);
  }, [settings.codeLength, settings.codeChars, settings.codeSeparator, settings.codeSeparatorEvery]);

  const loadSettings = async () => {
    try {
      const { data } = await settingsAPI.get();
      if (data) {
        setSettings({ ...defaultSettings, ...data });
        if (data.adminThemeColor) {
          document.documentElement.style.setProperty('--primary', data.adminThemeColor);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const generatePreview = () => {
    const chars = settings.codeChars || 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const len = settings.codeLength || 12;
    const sep = settings.codeSeparator || '';
    const every = settings.codeSeparatorEvery || 4;
    let code = '';
    for (let i = 0; i < len; i++) {
      if (sep && every > 0 && i > 0 && i % every === 0) code += sep;
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPreview(code);
  };

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await settingsAPI.update(settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل الحفظ');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 60, color: '#9ca3af' }}>جاري التحميل...</div>;
  }

  return (
    <div>
      <div className="page-header">
        <h1>إعدادات المنصة</h1>
      </div>

      {/* Tabs Menu */}
      <div style={{ display: 'flex', gap: 12, borderBottom: '2px solid #e2e8f0', marginBottom: 24, paddingBottom: 1 }}>
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          style={{
            padding: '10px 20px',
            fontSize: 14,
            fontWeight: 'bold',
            color: activeTab === 'general' ? 'var(--primary)' : '#64748b',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'general' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
            cursor: 'pointer',
            marginBottom: '-2px',
            transition: 'all 0.2s',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <SettingsIcon size={18} />
          الإعدادات العامة والعمولات
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('codes')}
          style={{
            padding: '10px 20px',
            fontSize: 14,
            fontWeight: 'bold',
            color: activeTab === 'codes' ? 'var(--primary)' : '#64748b',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'codes' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
            cursor: 'pointer',
            marginBottom: '-2px',
            transition: 'all 0.2s',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <KeyIcon size={18} />
          إعدادات الأكواد وبث الطلبات
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('privacy')}
          style={{
            padding: '10px 20px',
            fontSize: 14,
            fontWeight: 'bold',
            color: activeTab === 'privacy' ? 'var(--primary)' : '#64748b',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'privacy' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
            cursor: 'pointer',
            marginBottom: '-2px',
            transition: 'all 0.2s',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <FileTextIcon size={18} />
          سياسة الخصوصية والشروط
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('businessTypes')}
          style={{
            padding: '10px 20px',
            fontSize: 14,
            fontWeight: 'bold',
            color: activeTab === 'businessTypes' ? 'var(--primary)' : '#64748b',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'businessTypes' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
            cursor: 'pointer',
            marginBottom: '-2px',
            transition: 'all 0.2s',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <SettingsIcon size={18} />
          أنواع العمل
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('onboarding')}
          style={{
            padding: '10px 20px',
            fontSize: 14,
            fontWeight: 'bold',
            color: activeTab === 'onboarding' ? 'var(--primary)' : '#64748b',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'onboarding' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
            cursor: 'pointer',
            marginBottom: '-2px',
            transition: 'all 0.2s',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <EditIcon size={18} />
          شاشات الترحيب (Onboarding)
        </button>
      </div>

      {activeTab === 'general' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, alignItems: 'start' }}>
          {/* General Settings */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">الإعدادات العامة</span>
            </div>
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label">اسم المنصة</label>
              <input
                className="form-input"
                value={settings.platformName}
                onChange={e => setSettings({ ...settings, platformName: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">هاتف المنصة</label>
              <input
                className="form-input"
                type="tel"
                value={settings.platformPhone}
                onChange={e => setSettings({ ...settings, platformPhone: e.target.value })}
                placeholder="07xxxxxxxxx"
              />
            </div>
          </div>

          {/* Color Settings */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">ألوان المظهر للهوية البصرية</span>
            </div>

            {/* Admin Theme Color */}
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ fontWeight: 600 }}>لون لوحة التحكم (الأدمن)</label>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  className="form-input"
                  type="text"
                  value={settings.adminThemeColor || '#5C73FF'}
                  onChange={e => {
                    const color = e.target.value;
                    setSettings({ ...settings, adminThemeColor: color });
                    document.documentElement.style.setProperty('--primary', color);
                  }}
                  style={{ flex: 1 }}
                  placeholder="#5C73FF"
                />
                <input
                  type="color"
                  value={settings.adminThemeColor || '#5C73FF'}
                  onChange={e => {
                    const color = e.target.value;
                    setSettings({ ...settings, adminThemeColor: color });
                    document.documentElement.style.setProperty('--primary', color);
                  }}
                  style={{
                    width: 48,
                    height: 40,
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    cursor: 'pointer',
                    padding: 0,
                    background: 'none'
                  }}
                />
              </div>
            </div>

            {/* Restaurant Theme Color */}
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ fontWeight: 600 }}>لون تطبيق المطعم</label>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  className="form-input"
                  type="text"
                  value={settings.restaurantThemeColor || '#5C73FF'}
                  onChange={e => setSettings({ ...settings, restaurantThemeColor: e.target.value })}
                  style={{ flex: 1 }}
                  placeholder="#5C73FF"
                />
                <input
                  type="color"
                  value={settings.restaurantThemeColor || '#5C73FF'}
                  onChange={e => setSettings({ ...settings, restaurantThemeColor: e.target.value })}
                  style={{
                    width: 48,
                    height: 40,
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    cursor: 'pointer',
                    padding: 0,
                    background: 'none'
                  }}
                />
              </div>
            </div>

            {/* Driver Theme Color */}
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ fontWeight: 600 }}>لون تطبيق كابتن التوصيل</label>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  className="form-input"
                  type="text"
                  value={settings.driverThemeColor || '#5C73FF'}
                  onChange={e => setSettings({ ...settings, driverThemeColor: e.target.value })}
                  style={{ flex: 1 }}
                  placeholder="#5C73FF"
                />
                <input
                  type="color"
                  value={settings.driverThemeColor || '#5C73FF'}
                  onChange={e => setSettings({ ...settings, driverThemeColor: e.target.value })}
                  style={{
                    width: 48,
                    height: 40,
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    cursor: 'pointer',
                    padding: 0,
                    background: 'none'
                  }}
                />
              </div>
            </div>

            {/* POS Theme Color */}
            <div className="form-group">
              <label className="form-label" style={{ fontWeight: 600 }}>لون تطبيق نقاط البيع POS</label>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  className="form-input"
                  type="text"
                  value={settings.posThemeColor || '#5C73FF'}
                  onChange={e => setSettings({ ...settings, posThemeColor: e.target.value })}
                  style={{ flex: 1 }}
                  placeholder="#5C73FF"
                />
                <input
                  type="color"
                  value={settings.posThemeColor || '#5C73FF'}
                  onChange={e => setSettings({ ...settings, posThemeColor: e.target.value })}
                  style={{
                    width: 48,
                    height: 40,
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    cursor: 'pointer',
                    padding: 0,
                    background: 'none'
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'codes' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, alignItems: 'start' }}>
          {/* Dispatch Settings */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">إعدادات بث الطلبات والبحث</span>
            </div>
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label">أقصى مدة للبحث عن سائق (بالدقائق)</label>
              <input
                className="form-input"
                type="number"
                min="1"
                max="120"
                value={settings.maxSearchDuration}
                onChange={e => setSettings({ ...settings, maxSearchDuration: parseInt(e.target.value) || 20 })}
              />
              <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>بعد انتهاء هذه المدة، يتم إلغاء الطلب تلقائياً لعدم توفر سائقين.</p>
            </div>
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label">أقصى نطاق للبحث عن سائق (كيلومتر)</label>
              <input
                className="form-input"
                type="number"
                min="1"
                max="100"
                value={settings.maxSearchRadius}
                onChange={e => setSettings({ ...settings, maxSearchRadius: parseInt(e.target.value) || 10 })}
              />
              <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>يتوسع نطاق البحث تدريجياً مع كل دورة بث إلى أن يصل لهذا الحد الأقصى.</p>
            </div>
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label">مهلة قرار السائق للطلب الجديد (بالثواني)</label>
              <input
                className="form-input"
                type="number"
                min="5"
                max="300"
                value={settings.driverDecisionDuration}
                onChange={e => setSettings({ ...settings, driverDecisionDuration: parseInt(e.target.value) || 30 })}
              />
              <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>المهلة الزمنية المتاحة للسائق لقبول أو تخطي الطلب قبل أن تختفي البطاقة تلقائياً.</p>
            </div>
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label">قيمة استقطاع السائق الافتراضية للطلب (د.ع)</label>
              <input
                className="form-input"
                type="text"
                value={formatInputPrice(settings.driverDeduction)}
                onChange={e => {
                  setSettings({ ...settings, driverDeduction: parseInputPrice(e.target.value) });
                }}
              />
              <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>القيمة الافتراضية التي تُخصم تلقائياً من محفظة السائق عند إتمام كل طلب.</p>
            </div>
            <div className="form-group">
              <label className="form-label">قيمة عمولة المطعم الافتراضية للطلب (د.ع)</label>
              <input
                className="form-input"
                type="text"
                value={formatInputPrice(settings.restaurantCommission)}
                onChange={e => {
                  setSettings({ ...settings, restaurantCommission: parseInputPrice(e.target.value) });
                }}
              />
              <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>القيمة الافتراضية التي يتم خصمها من حساب المطعم للطلب (والتي يخصمها السائق عند استلام الطعام نقداً من المطعم).</p>
            </div>
          </div>

          {/* Code Settings */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">إعدادات كود الشحن</span>
            </div>

            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label">طول الكود (عدد الأحرف)</label>
              <input
                className="form-input"
                type="number"
                min="4"
                max="32"
                value={settings.codeLength}
                onChange={e => setSettings({ ...settings, codeLength: parseInt(e.target.value) || 12 })}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label">نوع كود الشحن</label>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${settings.codeChars === '0123456789' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setSettings({ ...settings, codeChars: '0123456789', codeSeparator: '', codeSeparatorEvery: 0 })}
                  style={{ flex: 1, height: 38 }}
                >
                  أرقام فقط
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${settings.codeChars !== '0123456789' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setSettings({ ...settings, codeChars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', codeSeparator: '', codeSeparatorEvery: 0 })}
                  style={{ flex: 1, height: 38 }}
                >
                  أحرف وأرقام
                </button>
              </div>
            </div>

            {/* Preview */}
            <div style={{ marginTop: 16, padding: 16, background: '#f9fafb', borderRadius: 10, border: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 6 }}>معاينة الكود:</div>
              <div style={{ fontFamily: 'monospace', fontSize: 20, fontWeight: 700, color: '#1f2937', letterSpacing: 1.5, direction: 'ltr', textAlign: 'center' }}>
                {preview}
              </div>
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 8, width: '100%', justifyContent: 'center' }} onClick={generatePreview}>
                🔄 توليد معاينة جديدة
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'privacy' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start' }}>
          {/* Privacy Policy Editor */}
          <div className="card">
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 12, marginBottom: 16 }}>
              <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <FileTextIcon size={18} />
                <span>سياسة الخصوصية</span>
              </span>
              <button
                type="button"
                className={`btn btn-sm ${privacyPreview ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setPrivacyPreview(!privacyPreview)}
                style={{ fontSize: 12, fontWeight: 'bold' }}
              >
                {privacyPreview ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <EditIcon size={12} />
                    <span>تعديل النص</span>
                  </span>
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <EyeIcon size={12} />
                    <span>معاينة التنسيق</span>
                  </span>
                )}
              </button>
            </div>

            {privacyPreview ? (
              <div
                style={{
                  padding: '16px 20px',
                  borderRadius: 12,
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  minHeight: 300,
                  overflowY: 'auto',
                  fontSize: 14,
                  lineHeight: '1.6',
                  color: '#1e293b'
                }}
                dangerouslySetInnerHTML={{ __html: settings.privacyPolicy || '<i>لا يوجد محتوى لعرضه</i>' }}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <FormattingToolbar field="privacyPolicy" onFormat={insertFormatting} />
                <textarea
                  id="privacyPolicy"
                  className="form-input"
                  value={settings.privacyPolicy || ''}
                  onChange={e => setSettings({ ...settings, privacyPolicy: e.target.value })}
                  rows={12}
                  placeholder="اكتب سياسة الخصوصية هنا..."
                  style={{
                    fontFamily: 'Cairo',
                    fontSize: 13,
                    resize: 'vertical',
                    minHeight: 250,
                    width: '100%',
                    padding: '12px 14px',
                    borderBottomLeftRadius: 8,
                    borderBottomRightRadius: 8,
                    borderTopLeftRadius: 0,
                    borderTopRightRadius: 0,
                    border: '1px solid #cbd5e1',
                    borderTop: 'none',
                    backgroundColor: '#f8fafc',
                    color: '#1e293b',
                    lineHeight: '1.6'
                  }}
                />
              </div>
            )}
          </div>

          {/* Terms of Use Editor */}
          <div className="card">
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 12, marginBottom: 16 }}>
              <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <ScaleIcon size={18} />
                <span>شروط وأحكام الاستخدام</span>
              </span>
              <button
                type="button"
                className={`btn btn-sm ${termsPreview ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setTermsPreview(!termsPreview)}
                style={{ fontSize: 12, fontWeight: 'bold' }}
              >
                {termsPreview ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <EditIcon size={12} />
                    <span>تعديل النص</span>
                  </span>
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <EyeIcon size={12} />
                    <span>معاينة التنسيق</span>
                  </span>
                )}
              </button>
            </div>

            {termsPreview ? (
              <div
                style={{
                  padding: '16px 20px',
                  borderRadius: 12,
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  minHeight: 300,
                  overflowY: 'auto',
                  fontSize: 14,
                  lineHeight: '1.6',
                  color: '#1e293b'
                }}
                dangerouslySetInnerHTML={{ __html: settings.termsOfUse || '<i>لا يوجد محتوى لعرضه</i>' }}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <FormattingToolbar field="termsOfUse" onFormat={insertFormatting} />
                <textarea
                  id="termsOfUse"
                  className="form-input"
                  value={settings.termsOfUse || ''}
                  onChange={e => setSettings({ ...settings, termsOfUse: e.target.value })}
                  rows={12}
                  placeholder="اكتب شروط الاستخدام هنا..."
                  style={{
                    fontFamily: 'Cairo',
                    fontSize: 13,
                    resize: 'vertical',
                    minHeight: 250,
                    width: '100%',
                    padding: '12px 14px',
                    borderBottomLeftRadius: 8,
                    borderBottomRightRadius: 8,
                    borderTopLeftRadius: 0,
                    borderTopRightRadius: 0,
                    border: '1px solid #cbd5e1',
                    borderTop: 'none',
                    backgroundColor: '#f8fafc',
                    color: '#1e293b',
                    lineHeight: '1.6'
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'businessTypes' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start' }}>
          <div className="card">
            <div className="card-header">
              <span className="card-title">أنواع العمل المتاحة لتسجيل المطاعم</span>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
              <input
                className="form-input"
                placeholder="أدخل نوع عمل جديد (مثال: صيدلية)"
                id="newBusinessTypeInput"
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    const input = e.currentTarget;
                    const val = input.value.trim();
                    if (val) {
                      const currentList = settings.businessTypes || [];
                      if (!currentList.includes(val)) {
                        setSettings({ ...settings, businessTypes: [...currentList, val] });
                      }
                      input.value = '';
                    }
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const input = document.getElementById('newBusinessTypeInput') as HTMLInputElement;
                  const val = input?.value.trim();
                  if (val) {
                    const currentList = settings.businessTypes || [];
                    if (!currentList.includes(val)) {
                      setSettings({ ...settings, businessTypes: [...currentList, val] });
                    }
                    input.value = '';
                  }
                }}
              >
                إضافة
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(settings.businessTypes || []).map((type, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 10,
                  }}
                >
                  <span style={{ fontWeight: 'bold', color: '#1e293b' }}>{type}</span>
                  {canUpdate && (
                    <button
                      type="button"
                      onClick={() => {
                        const updated = (settings.businessTypes || []).filter(t => t !== type);
                        setSettings({ ...settings, businessTypes: updated });
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#ef4444',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      title="حذف"
                    >
                      <TrashIcon size={16} />
                    </button>
                  )}
                </div>
              ))}
              {(settings.businessTypes || []).length === 0 && (
                <div style={{ textAlign: 'center', color: '#94a3b8', padding: 20 }}>
                  لا توجد أنواع عمل مضافة. سيتم استخدام الأنواع الافتراضية.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'onboarding' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div className="card" style={{ padding: 24, borderRadius: 12, border: '1px solid #e2e8f0' }}>
            <div className="card-header" style={{ marginBottom: 16 }}>
              <span className="card-title" style={{ fontSize: 16, fontWeight: 900, color: '#1e293b' }}>إدارة شاشات الترحيب والتعريف (Onboarding Screens) لتطبيق المطعم</span>
            </div>

            <p style={{ fontSize: 13, color: '#64748b', marginBottom: 20 }}>
              تظهر هذه الشاشات للمطعم عند فتح التطبيق لأول مرة لشرح مميزات المنصة وتوجيهه. يمكنك تعديل العناوين والنصوص والصور لكل شاشة من الشاشات الثلاث.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20 }}>
              {[0, 1, 2].map((idx) => {
                const screen = (settings.onboarding || [])[idx] || { title: '', subtitle: '', imageUrl: '' };
                return (
                  <div
                    key={idx}
                    style={{
                      padding: 20,
                      background: '#f8fafc',
                      border: '1.5px solid #e2e8f0',
                      borderRadius: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 16
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: 10, marginBottom: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{
                          width: 26, height: 26, borderRadius: '50%', background: '#d12363', color: '#fff',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 'bold'
                        }}>
                          {idx + 1}
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 900, color: '#1e293b' }}>الشاشة الترحيبية {idx + 1}</span>
                      </div>

                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                        <span style={{ fontSize: 11, fontWeight: 800, color: screen.enabled !== false ? '#059669' : '#64748b' }}>
                          {screen.enabled !== false ? 'مفعلة' : 'مغلقة'}
                        </span>
                        <input
                          type="checkbox"
                          checked={screen.enabled !== false}
                          onChange={(e) => {
                            const newOnboarding = [...(settings.onboarding || [])];
                            while (newOnboarding.length <= idx) {
                              newOnboarding.push({ title: '', subtitle: '', imageUrl: '', bgType: 'color', bgColor: '#ffffff', enabled: true });
                            }
                            newOnboarding[idx] = { ...newOnboarding[idx], enabled: e.target.checked };
                            setSettings({ ...settings, onboarding: newOnboarding });
                          }}
                          style={{
                            width: 32, height: 18, WebkitAppearance: 'none', appearance: 'none',
                            background: screen.enabled !== false ? '#d12363' : '#cbd5e1',
                            borderRadius: 9, position: 'relative', outline: 'none', cursor: 'pointer',
                            transition: 'background 0.3s'
                          }}
                          className={`onboarding-toggle-${idx}`}
                        />
                        <style>{`
                          .onboarding-toggle-${idx}::before {
                            content: '';
                            position: absolute;
                            top: 2px;
                            left: ${screen.enabled !== false ? '16px' : '2px'};
                            width: 14px;
                            height: 14px;
                            border-radius: 50%;
                            background: white;
                            transition: left 0.3s;
                          }
                        `}</style>
                      </label>
                    </div>

                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: 12, fontWeight: 800, color: '#475569', marginBottom: 6, display: 'block' }}>العنوان الرئيسي</label>
                      <input
                        className="form-input"
                        value={screen.title}
                        onChange={(e) => {
                          const newOnboarding = [...(settings.onboarding || [])];
                          while (newOnboarding.length <= idx) {
                            newOnboarding.push({ title: '', subtitle: '', imageUrl: '' });
                          }
                          newOnboarding[idx] = { ...newOnboarding[idx], title: e.target.value };
                          setSettings({ ...settings, onboarding: newOnboarding });
                        }}
                        placeholder="أدخل عنواناً جذاباً"
                        style={{ width: '100%', borderRadius: 8, padding: '10px 12px', fontSize: 13 }}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: 12, fontWeight: 800, color: '#475569', marginBottom: 6, display: 'block' }}>العنوان الفرعي (الوصف)</label>
                      <textarea
                        className="form-input"
                        value={screen.subtitle}
                        rows={3}
                        onChange={(e) => {
                          const newOnboarding = [...(settings.onboarding || [])];
                          while (newOnboarding.length <= idx) {
                            newOnboarding.push({ title: '', subtitle: '', imageUrl: '' });
                          }
                          newOnboarding[idx] = { ...newOnboarding[idx], subtitle: e.target.value };
                          setSettings({ ...settings, onboarding: newOnboarding });
                        }}
                        placeholder="اكتب وصفاً موجزاً لشرح الميزة"
                        style={{ width: '100%', borderRadius: 8, padding: '10px 12px', fontSize: 12, resize: 'none' }}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: 12 }}>
                      <label className="form-label" style={{ fontSize: 12, fontWeight: 800, color: '#475569', marginBottom: 6, display: 'block' }}>نوع الخلفية</label>
                      <div style={{ display: 'flex', gap: 16, marginBottom: 8 }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#1e293b', cursor: 'pointer' }}>
                          <input
                            type="radio"
                            name={`bgType-${idx}`}
                            checked={screen.bgType !== 'image'}
                            onChange={() => {
                              const newOnboarding = [...(settings.onboarding || [])];
                              newOnboarding[idx] = { ...newOnboarding[idx], bgType: 'color' };
                              setSettings({ ...settings, onboarding: newOnboarding });
                            }}
                            style={{ accentColor: '#d12363' }}
                          />
                          كود لون (الافتراضي أبيض)
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#1e293b', cursor: 'pointer' }}>
                          <input
                            type="radio"
                            name={`bgType-${idx}`}
                            checked={screen.bgType === 'image'}
                            onChange={() => {
                              const newOnboarding = [...(settings.onboarding || [])];
                              newOnboarding[idx] = { ...newOnboarding[idx], bgType: 'image' };
                              setSettings({ ...settings, onboarding: newOnboarding });
                            }}
                            style={{ accentColor: '#d12363' }}
                          />
                          صورة في الخلفية
                        </label>
                      </div>
                    </div>

                    {screen.bgType !== 'image' ? (
                      <div className="form-group" style={{ marginBottom: 12 }}>
                        <label className="form-label" style={{ fontSize: 12, fontWeight: 800, color: '#475569', marginBottom: 6, display: 'block' }}>لون الخلفية</label>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <input
                            type="color"
                            value={screen.bgColor || '#ffffff'}
                            onChange={(e) => {
                              const newOnboarding = [...(settings.onboarding || [])];
                              newOnboarding[idx] = { ...newOnboarding[idx], bgColor: e.target.value };
                              setSettings({ ...settings, onboarding: newOnboarding });
                            }}
                            style={{ width: 40, height: 40, border: '1px solid #cbd5e1', borderRadius: 8, cursor: 'pointer', padding: 0, background: 'none' }}
                          />
                          <input
                            className="form-input"
                            value={screen.bgColor || '#ffffff'}
                            onChange={(e) => {
                              const newOnboarding = [...(settings.onboarding || [])];
                              newOnboarding[idx] = { ...newOnboarding[idx], bgColor: e.target.value };
                              setSettings({ ...settings, onboarding: newOnboarding });
                            }}
                            placeholder="#ffffff"
                            style={{ flex: 1, borderRadius: 8, padding: '10px 12px', fontSize: 13, direction: 'ltr' }}
                          />
                        </div>
                      </div>
                    ) : null}

                    <div className="form-group" style={{ marginBottom: 12 }}>
                      <label className="form-label" style={{ fontSize: 12, fontWeight: 800, color: '#475569', marginBottom: 6, display: 'block' }}>رفع أو اختيار صورة</label>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <input
                            type="file"
                            id={`file-onboarding-${idx}`}
                            accept="image/*"
                            onChange={(e) => handleImageUpload(idx, e)}
                            style={{ display: 'none' }}
                          />
                          <label
                            htmlFor={`file-onboarding-${idx}`}
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px',
                              background: '#d12363', color: '#fff', borderRadius: 8, fontSize: 12, fontWeight: 800,
                              cursor: 'pointer', transition: 'opacity 0.2s'
                            }}
                          >
                            <UploadIcon size={14} />
                            {uploadingImageIdx === idx ? 'جاري الرفع...' : 'رفع صورة'}
                          </label>
                          <input
                            className="form-input"
                            value={screen.imageUrl || ''}
                            onChange={(e) => {
                              const newOnboarding = [...(settings.onboarding || [])];
                              newOnboarding[idx] = { ...newOnboarding[idx], imageUrl: e.target.value };
                              setSettings({ ...settings, onboarding: newOnboarding });
                            }}
                            placeholder="رابط الصورة المرفوعة"
                            style={{ flex: 1, borderRadius: 8, padding: '8px 12px', fontSize: 12, direction: 'ltr' }}
                          />
                        </div>
                        {screen.imageUrl && (
                          <div style={{ position: 'relative', marginTop: 6, width: '100%', height: 120, borderRadius: 8, overflow: 'hidden', border: '1px solid #e2e8f0' }}>
                            <img
                              src={screen.imageUrl.startsWith('/') ? `https://teamsanad.com${screen.imageUrl}` : screen.imageUrl}
                              alt={`Onboarding ${idx + 1}`}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const newOnboarding = [...(settings.onboarding || [])];
                                newOnboarding[idx] = { ...newOnboarding[idx], imageUrl: '' };
                                setSettings({ ...settings, onboarding: newOnboarding });
                              }}
                              style={{
                                position: 'absolute', top: 6, right: 6, background: 'rgba(239, 68, 68, 0.9)', color: '#fff',
                                border: 'none', borderRadius: '50%', width: 22, height: 22, display: 'flex', alignItems: 'center',
                                justifyContent: 'center', cursor: 'pointer', fontSize: 10
                              }}
                              title="حذف الصورة"
                            >
                              X
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewScreenIdx(idx)}
                      style={{
                        marginTop: 10,
                        padding: '10px 14px',
                        background: '#f1f5f9',
                        border: '1px solid #cbd5e1',
                        borderRadius: 8,
                        color: '#475569',
                        fontSize: 12,
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        transition: 'all 0.2s'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = '#e2e8f0';
                        e.currentTarget.style.color = '#0f172a';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = '#f1f5f9';
                        e.currentTarget.style.color = '#475569';
                      }}
                    >
                      <EyeIcon size={14} />
                      معاينة شكل الشاشة على الهاتف
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Save Button */}
      {canUpdate ? (
        <div style={{ marginTop: 24, display: 'flex', justifyContent: 'flex-start', gap: 12 }}>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving} style={{ minWidth: 160, justifyContent: 'center' }}>
            {saving ? 'جاري الحفظ...' : '💾 حفظ الإعدادات'}
          </button>
          {saved && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#059669', fontWeight: 600, fontSize: 14 }}>
              ✅ تم الحفظ بنجاح
            </span>
          )}
        </div>
      ) : (
        <div style={{ marginTop: 24, color: '#e11d48', fontWeight: 700, fontSize: 13.5 }}>
          ⚠️ وضع العرض فقط: لا تملك صلاحية لتعديل أو حفظ الإعدادات.
        </div>
      )}

      {/* ─── Onboarding Phone Preview Modal ─── */}
      {previewScreenIdx !== null && (() => {
        const screen = (settings.onboarding || [])[previewScreenIdx] || { title: '', subtitle: '', imageUrl: '', bgType: 'color', bgColor: '#ffffff' };

        // محاكاة حساب الإضاءة للألوان
        const hex = (screen.bgColor || '#ffffff').replace('#', '');
        let isDark = false;
        if (screen.bgType === 'image') {
          isDark = true;
        } else {
          const r = parseInt(hex.substring(0, 2), 16) || 255;
          const g = parseInt(hex.substring(2, 4), 16) || 255;
          const b = parseInt(hex.substring(4, 6), 16) || 255;
          const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          isDark = luminance < 0.5;
        }

        const textColor = isDark ? '#ffffff' : '#1e293b';
        const subtitleColor = isDark ? 'rgba(255, 255, 255, 0.85)' : '#64748b';
        const activeDotColor = isDark ? '#ffffff' : (settings.restaurantThemeColor || '#d12363');
        const inactiveDotColor = isDark ? 'rgba(255, 255, 255, 0.3)' : '#e2e8f0';
        const buttonBgColor = isDark ? '#ffffff' : (settings.restaurantThemeColor || '#d12363');
        const buttonTextColor = isDark ? (settings.restaurantThemeColor || '#d12363') : '#ffffff';

        return (
          <div
            style={{
              position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
              background: 'rgba(15, 23, 42, 0.75)', display: 'flex', alignItems: 'center',
              justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(4px)'
            }}
            onClick={() => setPreviewScreenIdx(null)}
          >
            <div
              style={{
                background: '#ffffff', padding: 24, borderRadius: 20, maxWidth: 400,
                width: '90%', display: 'flex', flexDirection: 'column', alignItems: 'center',
                boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                position: 'relative'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header inside Modal */}
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', borderBottom: '1px solid #e2e8f0', paddingBottom: 12, marginBottom: 16 }}>
                <span style={{ fontWeight: 950, color: '#0f172a', fontSize: 14 }}>معاينة الشاشة الترحيبية {previewScreenIdx + 1}</span>
                <button
                  type="button"
                  onClick={() => setPreviewScreenIdx(null)}
                  style={{ background: 'none', border: 'none', fontSize: 18, color: '#94a3b8', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  ✕
                </button>
              </div>

              {/* Phone Frame Mockup */}
              <div
                style={{
                  width: 300, height: 530, borderRadius: 36, border: '10px solid #1e293b',
                  background: '#ffffff', position: 'relative', overflow: 'hidden',
                  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', display: 'flex', flexDirection: 'column'
                }}
              >
                {/* Speaker Notch */}
                <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 110, height: 18, background: '#1e293b', borderBottomLeftRadius: 12, zIndex: 50 }}></div>

                {/* Status Bar Mockup */}
                <div style={{
                  height: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '0 20px', fontSize: 10, fontWeight: 'bold', color: isDark ? 'rgba(255, 255, 255, 0.8)' : '#64748b',
                  zIndex: 20, marginTop: 4
                }}>
                  <span>10:42 AM</span>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <span>📶</span>
                    <span>🔋 85%</span>
                  </div>
                </div>

                {/* Inner Content Area */}
                <div
                  style={{
                    flex: 1, position: 'relative', display: 'flex', flexDirection: 'column',
                    justifyContent: 'space-between', padding: '16px 20px 24px 20px',
                    background: screen.bgType === 'image' && screen.imageUrl
                      ? `url(${screen.imageUrl.startsWith('/') ? `https://teamsanad.com${screen.imageUrl}` : screen.imageUrl})`
                      : screen.bgColor || '#ffffff',
                    backgroundSize: 'cover', backgroundPosition: 'center', transition: 'all 0.3s'
                  }}
                >
                  {/* Shadow overlay if image background */}
                  {screen.bgType === 'image' && screen.imageUrl && (
                    <div style={{
                      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                      background: 'linear-gradient(to bottom, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0.5) 40%, rgba(0,0,0,0.85) 100%)',
                      zIndex: 1
                    }}></div>
                  )}

                  {/* Top Bar inside Phone (Skip Button) */}
                  <div style={{ display: 'flex', justifyContent: 'flex-start', zIndex: 10 }}>
                    <span style={{ fontSize: 11, fontWeight: 'bold', color: isDark ? 'rgba(255, 255, 255, 0.8)' : '#64748b', cursor: 'pointer' }}>تخطي</span>
                  </div>

                  {/* Main Body (Illustration + Titles) */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, zIndex: 10, textAlign: 'center' }}>
                    {screen.bgType !== 'image' && (
                      <div
                        style={{
                          width: 140, height: 140, borderRadius: 20,
                          background: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(209,35,99,0.06)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24
                        }}
                      >
                        {screen.imageUrl ? (
                          <img
                            src={screen.imageUrl.startsWith('/') ? `https://teamsanad.com${screen.imageUrl}` : screen.imageUrl}
                            alt="Mock Illustration"
                            style={{ width: '80%', height: '80%', objectFit: 'contain', borderRadius: 10 }}
                          />
                        ) : (
                          <span style={{ fontSize: 40 }}>🚀</span>
                        )}
                      </div>
                    )}

                    <h3 style={{ fontSize: 15, fontWeight: 900, color: textColor, margin: '0 0 8px 0', lineHeight: 1.4 }}>
                      {screen.title || 'العنوان الرئيسي للشاشة'}
                    </h3>

                    <p style={{ fontSize: 11, color: subtitleColor, margin: 0, lineHeight: 1.5, padding: '0 10px' }}>
                      {screen.subtitle || 'الوصف الفرعي الذي يشرح الميزة بالتفصيل للمطعم.'}
                    </p>
                  </div>

                  {/* Bottom Bar inside Phone (Dots + Next Button) */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 10, marginTop: 10 }}>
                    {/* Dots mockup */}
                    <div style={{ display: 'flex', gap: 4 }}>
                      {[0, 1, 2].map((i) => (
                        <div
                          key={i}
                          style={{
                            height: 6,
                            width: i === previewScreenIdx ? 16 : 6,
                            borderRadius: 3,
                            background: i === previewScreenIdx ? activeDotColor : inactiveDotColor,
                            transition: 'all 0.2s'
                          }}
                        ></div>
                      ))}
                    </div>

                    {/* Next Button mockup */}
                    <div
                      style={{
                        padding: '6px 16px', background: buttonBgColor, color: buttonTextColor,
                        borderRadius: 8, fontSize: 10, fontWeight: 'bold', display: 'flex', alignItems: 'center'
                      }}
                    >
                      {previewScreenIdx === 2 ? 'ابدأ الآن' : 'التالي'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ─── كارت إدارة التحديث الإجباري لتطبيق السائق ─── */}
      <AppVersionCard />
    </div>
  );
}

// ─── مكون إدارة تحديث تطبيق السائق ───
function AppVersionCard() {
  const [versionData, setVersionData] = useState<any>({
    currentVersion: '1.0.1',
    minRequiredVersion: '1.0.1',
    downloadUrl: 'https://teamsanad.com/download/driver/driver.apk',
    updateMessage: 'يرجى تحديث تطبيق السائق للاستمرار في العمل',
    forceUpdate: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadDone, setUploadDone] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<any[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchFiles = async () => {
    setLoadingFiles(true);
    try {
      const res = await appVersionAPI.listFiles('driver');
      setUploadedFiles(res.data);
    } catch (_) { }
    setLoadingFiles(false);
  };

  useEffect(() => {
    appVersionAPI.get('driver')
      .then(res => setVersionData(res.data))
      .catch(() => { })
      .finally(() => setLoading(false));
    fetchFiles();
  }, []);

  const handleSave = async () => {
    setSaving(true); setSaved(false);
    try {
      await appVersionAPI.update('driver', versionData);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e: any) {
      alert('فشل الحفظ: ' + (e?.response?.data?.message || e.message));
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith('.apk')) {
      setUploadError('يُسمح فقط بملفات APK'); return;
    }
    setUploadProgress(0); setUploadDone(false); setUploadError('');
    const formData = new FormData();
    formData.append('apk', file);
    try {
      await appVersionAPI.uploadApk('driver', formData, (pct) => setUploadProgress(pct));
      setUploadDone(true);
      setUploadProgress(null);
      fetchFiles(); // تحديث القائمة بعد الرفع
    } catch (err: any) {
      setUploadError('فشل رفع الملف: ' + (err?.response?.data?.message || err.message));
      setUploadProgress(null);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDeleteFile = async (filename: string) => {
    if (!window.confirm(`هل أنت متأكد من رغبتك في حذف الملف "${filename}" نهائياً من السيرفر؟`)) return;
    try {
      await appVersionAPI.deleteFile('driver', filename);
      fetchFiles(); // تحديث القائمة بعد الحذف
    } catch (err: any) {
      alert('فشل حذف الملف: ' + (err?.response?.data?.message || err.message));
    }
  };

  // مساعد لتحويل حجم الملف إلى مقروء
  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="card" style={{ marginTop: 28, borderRadius: 14, overflow: 'hidden', border: '1px solid #e2e8f0' }}>
      {/* Header */}
      <div style={{ padding: '16px 20px', background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)', display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 36, height: 36, borderRadius: 8, background: 'rgba(209,35,99,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d12363' }}>
          <TruckIcon size={20} />
        </div>
        <div>
          <div style={{ fontSize: 15, fontWeight: 900, color: '#f8fafc' }}>إدارة تحديث تطبيق السائق</div>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>التحكم في الإصدارات والتحديث الإجباري عبر السيرفر مباشرة</div>
        </div>
      </div>

      <div style={{ padding: 20 }}>
        {loading ? (
          <div style={{ textAlign: 'center', color: '#64748b', padding: 20 }}>جاري التحميل...</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {/* Current Version */}
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#64748b', display: 'block', marginBottom: 6 }}>النسخة الحالية (currentVersion)</label>
              <input
                className="form-input"
                value={versionData.currentVersion || ''}
                onChange={e => setVersionData({ ...versionData, currentVersion: e.target.value })}
                placeholder="مثال: 1.0.2"
                style={{ borderRadius: 8, fontSize: 14 }}
              />
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>يجب أن تتطابق مع رقم النسخة في constants.dart</div>
            </div>

            {/* Min Required Version */}
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#64748b', display: 'block', marginBottom: 6 }}>أقل نسخة مسموحة (minRequiredVersion)</label>
              <input
                className="form-input"
                value={versionData.minRequiredVersion || ''}
                onChange={e => setVersionData({ ...versionData, minRequiredVersion: e.target.value })}
                placeholder="مثال: 1.0.2"
                style={{ borderRadius: 8, fontSize: 14 }}
              />
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>التطبيقات الأقدم من هذه النسخة ستُجبر على التحديث</div>
            </div>

            {/* Download URL */}
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#64748b', display: 'block', marginBottom: 6 }}>رابط تحميل APK</label>
              <input
                className="form-input"
                value={versionData.downloadUrl || ''}
                onChange={e => setVersionData({ ...versionData, downloadUrl: e.target.value })}
                style={{ borderRadius: 8, fontSize: 13, direction: 'ltr' }}
              />
            </div>

            {/* Update Message */}
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#64748b', display: 'block', marginBottom: 6 }}>رسالة التحديث (تظهر للسائق)</label>
              <input
                className="form-input"
                value={versionData.updateMessage || ''}
                onChange={e => setVersionData({ ...versionData, updateMessage: e.target.value })}
                placeholder="يرجى تحديث التطبيق للاستمرار في العمل"
                style={{ borderRadius: 8, fontSize: 14 }}
              />
            </div>

            {/* Force Update Toggle */}
            <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: '#fdf2f8', borderRadius: 10, border: '1px solid #fecdd3' }}>
              <input
                type="checkbox"
                id="forceUpdate"
                checked={versionData.forceUpdate || false}
                onChange={e => setVersionData({ ...versionData, forceUpdate: e.target.checked })}
                style={{ width: 18, height: 18, cursor: 'pointer', accentColor: '#d12363' }}
              />
              <label htmlFor="forceUpdate" style={{ fontSize: 13, fontWeight: 800, color: '#d12363', cursor: 'pointer' }}>
                تفعيل التحديث الإجباري — السائق لا يستطيع تجاوز نافذة التحديث
              </label>
            </div>
          </div>
        )}

        {/* APK Upload Section */}
        <div style={{ marginTop: 20, padding: 16, background: '#f8fafc', borderRadius: 10, border: '2px dashed #cbd5e1' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <UploadIcon size={20} style={{ color: '#d12363' }} />
            <span style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>رفع ملف APK الجديد مباشرة للسيرفر</span>
          </div>
          <p style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
            بعد رفع الملف سيكون متاحاً على الرابط: <code style={{ background: '#e2e8f0', padding: '2px 6px', borderRadius: 4, fontSize: 11 }}>https://teamsanad.com/download/driver/driver.apk</code>
          </p>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              onChange={handleUpload}
              style={{ display: 'none' }}
              id="apk-upload-input"
            />
            <label
              htmlFor="apk-upload-input"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 20px',
                background: '#d12363', color: '#fff', borderRadius: 8, fontSize: 13, fontWeight: 800,
                cursor: uploadProgress !== null ? 'not-allowed' : 'pointer', opacity: uploadProgress !== null ? 0.6 : 1,
              }}
            >
              <UploadIcon size={16} />
              {uploadProgress !== null ? `جاري الرفع... ${uploadProgress}%` : 'اختر ملف APK للرفع'}
            </label>

            {uploadProgress !== null && (
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ height: 8, borderRadius: 4, background: '#e2e8f0', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${uploadProgress}%`, background: '#d12363', borderRadius: 4, transition: 'width 0.3s' }} />
                </div>
              </div>
            )}
            {uploadDone && <span style={{ color: '#059669', fontWeight: 800, fontSize: 13 }}>✅ تم رفع الملف بنجاح!</span>}
            {uploadError && <span style={{ color: '#ef4444', fontWeight: 700, fontSize: 12 }}>{uploadError}</span>}
          </div>
        </div>

        {/* ─── قسم عرض وحذف ملفات الـ APK المخزنة على السيرفر ─── */}
        <div style={{ marginTop: 24 }}>
          <h4 style={{ fontSize: 13, fontWeight: 900, color: '#1e293b', marginBottom: 12 }}>📁 ملفات الـ APK المرفوعة حالياً على السيرفر</h4>
          {loadingFiles ? (
            <div style={{ fontSize: 12, color: '#64748b' }}>جاري تحميل قائمة الملفات...</div>
          ) : uploadedFiles.length === 0 ? (
            <div style={{ padding: '14px', background: '#f1f5f9', borderRadius: 8, fontSize: 12, color: '#64748b', textAlign: 'center' }}>
              لا توجد ملفات APK مرفوعة حالياً.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {uploadedFiles.map((file: any) => (
                <div
                  key={file.filename}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: '#fff',
                    borderRadius: 10,
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.02)'
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <a
                      href={`https://teamsanad.com/download/driver/${file.filename}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: 13, fontWeight: 700, color: '#d12363', textDecoration: 'none' }}
                    >
                      {file.filename}
                    </a>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                      الحجم: {formatBytes(file.size)} | تاريخ الرفع: {new Date(file.uploadedAt).toLocaleString('ar-EG')}
                    </span>
                  </div>
                  <button
                    onClick={() => handleDeleteFile(file.filename)}
                    style={{
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: 'none',
                      color: '#ef4444',
                      padding: 8,
                      borderRadius: 8,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'background 0.2s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.2)'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.1)'}
                    title="حذف الملف"
                  >
                    <TrashIcon size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Save Button */}
        <div style={{ marginTop: 24, display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            className="btn"
            onClick={handleSave}
            disabled={saving || loading}
            style={{ background: '#d12363', color: '#fff', border: 'none', padding: '10px 24px', borderRadius: 8, fontWeight: 800, fontSize: 13 }}
          >
            {saving ? 'جاري الحفظ...' : '💾 حفظ إعدادات النسخة'}
          </button>
          {saved && <span style={{ color: '#059669', fontWeight: 800, fontSize: 13 }}>✅ تم الحفظ بنجاح</span>}
        </div>
      </div>
    </div>
  );
}

