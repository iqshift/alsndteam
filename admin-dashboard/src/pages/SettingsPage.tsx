import React, { useState, useEffect, useRef } from 'react';
import { settingsAPI, appVersionAPI, governoratesAPI } from '../services/api';
import { SettingsIcon, KeyIcon, FileTextIcon, EditIcon, EyeIcon, ScaleIcon, UploadIcon, TruckIcon, TrashIcon, StoreIcon, ActivityIcon } from '../components/common/Icons';
import { formatInputPrice, parseInputPrice } from '../utils/formatters';
import { useAuth } from '../hooks/useAuth';
import IqdDenominationPicker, { getIqdBanknoteImage } from '../components/common/IqdDenominationPicker';

interface OnboardingScreen {
  title: string;
  subtitle: string;
  imageUrl: string;
  bgType?: 'color' | 'image';
  bgColor?: string;
  enabled?: boolean;
}

interface Settings {
  requireRestaurantContractImage?: boolean;
  restaurantSubscriptionFee: number;
  restaurantRegistrationFee: number;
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
  driverRegistrationBonusEnabled?: boolean;
  driverRegistrationBonusAmount?: number;
  driverRegistrationBonusDenomination?: number;
  driverRegistrationBonusMessage?: string;
  restaurantCommission: number;
  adminThemeColor?: string;
  restaurantThemeColor?: string;
  driverThemeColor?: string;
  posThemeColor?: string;
  privacyPolicy?: string;
  termsOfUse?: string;
  restaurantTermsOfService?: string;
  restaurantPrivacyPolicy?: string;
  driverTermsOfService?: string;
  driverPrivacyPolicy?: string;
  businessTypes?: string[];
  onboarding?: OnboardingScreen[];
  unsupportedGovDriverTitle?: string;
  unsupportedGovDriverSub?: string;
  unsupportedGovPartnerTitle?: string;
  unsupportedGovPartnerSub?: string;
  landingHeroTitle?: string;
  landingHeroSubtitle?: string;
  landingHeroDescription?: string;
  landingPrimaryCta?: string;
  landingSecondaryCta?: string;
  landingContactPhone?: string;
  landingContactWhatsapp?: string;
  landingContactEmail?: string;
  landingAddress?: string;
  landingRestaurantAppUrl?: string;
  landingDriverAppUrl?: string;
  landingShowDownloadButtons?: boolean;
  landingDownloadTitle?: string;
  landingDownloadSubtitle?: string;
  landingGooglePlayUrl?: string;
  landingAppStoreUrl?: string;
  landingGooglePlayBadgeUrl?: string;
  landingAppStoreBadgeUrl?: string;
  landingFeatureFast?: string;
  landingFeatureTracking?: string;
  landingFeatureSecure?: string;
  landingFeatureCoverage?: string;
}

const defaultSettings: Settings = {
  requireRestaurantContractImage: true,
  restaurantSubscriptionFee: 0,
  restaurantRegistrationFee: 0,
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
  driverRegistrationBonusEnabled: false,
  driverRegistrationBonusAmount: 5000,
  driverRegistrationBonusDenomination: 5000,
  driverRegistrationBonusMessage: 'أهلاً بك في زون دليفري! هذه مكافأة التسجيل الترحيبية في محفظتك',
  restaurantCommission: 500,
  adminThemeColor: '#5C73FF',
  restaurantThemeColor: '#5C73FF',
  driverThemeColor: '#00A8A8',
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
  ],
  unsupportedGovDriverTitle: 'سيتم تفعيل خدمة تيم السند في محافظتك قريباً!',
  unsupportedGovDriverSub: 'حسابك نشط وجاهز. فور إطلاق خدمة التوصيل في منطقتك ستتمكن من استلام الطلبات مباشرة.',
  unsupportedGovPartnerTitle: 'منطقتك غير مدعومة حالياً',
  unsupportedGovPartnerSub: 'أهلاً بك في تيم السند! تم تسجيل طلب متجرك بنجاح. خدمة التوصيل غير متوفرة في محافظتك حالياً وسوف تتوفر قريباً جداً. سيتم تفعيل حسابك والتواصل معك فور انطلاق الخدمة!',
  landingHeroTitle: 'زون دليفري',
  landingHeroSubtitle: 'منصة توصيل تربط أصحاب الأعمال بسائقي التوصيل بسرعة وأمان',
  landingHeroDescription: 'أرسل طلبات متجرك، تابع السائق لحظة بلحظة، وأدر أسعار التوصيل والمحافظات من لوحة واحدة مصممة للعمل اليومي.',
  landingPrimaryCta: 'ابدأ الآن',
  landingSecondaryCta: 'تواصل معنا',
  landingContactPhone: '07700000000',
  landingContactWhatsapp: '9647700000000',
  landingContactEmail: 'support@teamsanad.com',
  landingAddress: 'العراق',
  landingRestaurantAppUrl: '',
  landingDriverAppUrl: '',
  landingShowDownloadButtons: true,
  landingDownloadTitle: 'حمّل التطبيق الآن',
  landingDownloadSubtitle: 'متوفر على Google Play وApp Store',
  landingGooglePlayUrl: '',
  landingAppStoreUrl: '',
  landingGooglePlayBadgeUrl: '/store-badges/Google_Play_Store_badge_EN2.svg',
  landingAppStoreBadgeUrl: '/store-badges/Download_on_the_App_Store_Badge.svg',
  landingFeatureFast: 'توصيل أسرع للطلبات داخل المحافظات المدعومة',
  landingFeatureTracking: 'تتبع مباشر لحالة الطلب والسائق',
  landingFeatureSecure: 'نظام آمن لإدارة الحسابات والمحافظ المالية',
  landingFeatureCoverage: 'إدارة مرنة للمحافظات والمناطق والأسعار',
};

const FormattingToolbar = ({ field, onFormat, disabled }: { field: string; onFormat: (field: string, type: string) => void; disabled?: boolean }) => (
  <div style={{ display: 'flex', gap: 6, background: '#f1f5f9', padding: '8px 12px', borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottom: '1px solid #cbd5e1', opacity: disabled ? 0.6 : 1, pointerEvents: disabled ? 'none' : 'auto' }}>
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
  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.role === 'superadmin' || (user?.role === 'admin' && (!user?.governorateId || user?.governorateId === null)));
  const isGovAdmin = Boolean(user?.governorateId && !isSuperAdmin);

  const canUpdate = user?.role === 'admin' || user?.permissions?.settings?.update === true;

  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [contractSettingSaving, setContractSettingSaving] = useState(false);
  const [restaurantFeesSaving, setRestaurantFeesSaving] = useState(false);
  const [restaurantFeesSaved, setRestaurantFeesSaved] = useState(false);

  // Governorate Admin Custom State
  const [govData, setGovData] = useState<any>(null);
  const [govSupportPhone, setGovSupportPhone] = useState('');
  const [govMaxSearchDuration, setGovMaxSearchDuration] = useState<number>(20);
  const [govMaxSearchRadius, setGovMaxSearchRadius] = useState<number>(10);
  const [govDriverDecisionDuration, setGovDriverDecisionDuration] = useState<number>(30);
  const [govDriverDeduction, setGovDriverDeduction] = useState<string>('500');
  const [govRestaurantCommission, setGovRestaurantCommission] = useState<string>('500');
  const [govSaving, setGovSaving] = useState(false);
  const [govSaved, setGovSaved] = useState(false);

  const [preview, setPreview] = useState('');
  const [activeTab, setActiveTab] = useState<'general' | 'landing' | 'codes' | 'privacy' | 'businessTypes' | 'onboarding'>('general');
  const [policyAppTab, setPolicyAppTab] = useState<'restaurant' | 'driver'>('restaurant');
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

  const insertFormatting = (field: string, type: string) => {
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

  const loadSettings = async () => {
    try {
      if (isGovAdmin && user?.governorateId) {
        const { data } = await governoratesAPI.getOne(user.governorateId);
        setGovData(data);
        setGovSupportPhone(data.supportPhone || '');
        setGovMaxSearchDuration(data.maxSearchDuration ?? 20);
        setGovMaxSearchRadius(data.maxSearchRadius ?? 10);
        setGovDriverDecisionDuration(data.driverDecisionDuration ?? 30);
        setGovDriverDeduction(formatInputPrice(data.driverDeduction ?? 500));
        setGovRestaurantCommission(formatInputPrice(data.restaurantCommission ?? 500));
      } else {
        const { data } = await settingsAPI.get();
        if (data) {
          setSettings({ ...defaultSettings, ...data });
          if (data.adminThemeColor) {
            document.documentElement.style.setProperty('--primary', data.adminThemeColor);
          }
        }
      }
    } catch (err) {
      console.error('Error loading settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveGovSettings = async () => {
    if (!user?.governorateId) return;
    setGovSaving(true);
    setGovSaved(false);
    try {
      await governoratesAPI.update(user.governorateId, {
        supportPhone: govSupportPhone,
        maxSearchDuration: Number(govMaxSearchDuration),
        maxSearchRadius: Number(govMaxSearchRadius),
        driverDecisionDuration: Number(govDriverDecisionDuration),
        driverDeduction: parseInputPrice(govDriverDeduction),
        restaurantCommission: parseInputPrice(govRestaurantCommission),
      });
      setGovSaved(true);
      setTimeout(() => setGovSaved(false), 3000);
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل حفظ إعدادات المحافظة');
    } finally {
      setGovSaving(false);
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

  const handleContractRequirementChange = async (required: boolean) => {
    setContractSettingSaving(true);
    try {
      await settingsAPI.updateContractImageRequirement(required);
      setSettings(current => ({ ...current, requireRestaurantContractImage: required }));
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل حفظ إعداد صورة العقد');
    } finally {
      setContractSettingSaving(false);
    }
  };

  const handleRestaurantFeesSave = async () => {
    setRestaurantFeesSaving(true);
    setRestaurantFeesSaved(false);
    try {
      await settingsAPI.updateRestaurantFees(settings.restaurantSubscriptionFee, settings.restaurantRegistrationFee);
      setRestaurantFeesSaved(true);
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل حفظ رسوم المطاعم');
    } finally {
      setRestaurantFeesSaving(false);
    }
  };

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 60, color: '#9ca3af' }}>جاري التحميل...</div>;
  }

  if (isGovAdmin) {
    return (
      <div>
        <div className="page-header" style={{ marginBottom: 24, textAlign: 'right', direction: 'rtl' }}>
          <h1 style={{ textAlign: 'right' }}>إعدادات المحافظة ({govData?.name || 'محافظتي'})</h1>
          <p style={{ color: '#64748b', fontSize: 13, marginTop: 4, textAlign: 'right', direction: 'rtl' }}>
            إعدادات مخصصة لمحافظتك فقط، يمكنك تعديل أوقات البث، نطاق البحث، العمولات، ورقم واتساب الدعم الفني لمحافظتك.
          </p>
        </div>

        {govSaved && (
          <div style={{
            background: '#ecfdf5',
            color: '#065f46',
            padding: '12px 18px',
            borderRadius: 12,
            marginBottom: 20,
            fontWeight: 'bold',
            border: '1px solid #a7f3d0',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}>
            تم حفظ إعدادات محافظة {govData?.name || ''} بنجاح!
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, maxWidth: 1000, alignItems: 'start' }}>
          {/* Card 1: الدعم الفني ومعلومات المحافظة */}
          <div className="card">
            <div className="card-header" style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: 12, marginBottom: 16 }}>
              <span className="card-title" style={{ fontSize: 16, fontWeight: 700, color: '#1e293b' }}>
                الدعم الفني ومعلومات المحافظة
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
              <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 2 }}>اسم المحافظة:</span>
                <strong style={{ fontSize: 14, color: '#1e293b' }}>{govData?.name || '-'}</strong>
              </div>
              <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 2 }}>رمز المحافظة:</span>
                <strong style={{ fontSize: 14, color: '#1e293b', fontFamily: 'monospace' }}>{govData?.code || '-'}</strong>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', marginBottom: 6 }}>
                رقم هاتف / واتساب الدعم الفني للمطاعم
              </label>
              <input
                type="text"
                className="form-input"
                style={{ fontSize: 14, padding: '10px 14px', fontWeight: 600 }}
                placeholder="مثال: 07700000000 أو 9647700000000"
                value={govSupportPhone}
                onChange={(e) => setGovSupportPhone(e.target.value)}
              />
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, lineHeight: 1.5 }}>
                يظهر هذا الرقم حصرياً لمطاعم {govData?.name || 'محافظتك'} عند النقر على زر "تواصل مع الدعم الفني" في التطبيق.
              </div>
            </div>
          </div>

          {/* Card 2: قواعد البث والعمولات الخاصة بالمحافظة */}
          <div className="card">
            <div className="card-header" style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: 12, marginBottom: 16 }}>
              <span className="card-title" style={{ fontSize: 16, fontWeight: 700, color: '#1e293b' }}>
                قواعد البحث بالبث والعمولات
              </span>
            </div>

            <div className="form-group" style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', marginBottom: 4 }}>
                أقصى مدة للبحث عن سائق (بالدقائق)
              </label>
              <input
                type="number"
                className="form-input"
                value={govMaxSearchDuration}
                onChange={(e) => setGovMaxSearchDuration(Number(e.target.value))}
              />
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                بعد انتهاء هذه المدة، يتم إلغاء الطلب تلقائياً لعدم توفر سائقين في المحافظة.
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', marginBottom: 4 }}>
                أقصى نطاق للبحث عن سائق (كيلومتر)
              </label>
              <input
                type="number"
                className="form-input"
                value={govMaxSearchRadius}
                onChange={(e) => setGovMaxSearchRadius(Number(e.target.value))}
              />
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                يتوسع نطاق البحث تدريجياً مع كل دورة بث إلى أن يصل لهذا الحد الأقصى.
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', marginBottom: 4 }}>
                مهلة قرار السائق للطلب الجديد (بالثواني)
              </label>
              <input
                type="number"
                className="form-input"
                value={govDriverDecisionDuration}
                onChange={(e) => setGovDriverDecisionDuration(Number(e.target.value))}
              />
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                المهلة الزمنية المتاحة للسائق لقبول أو تخطي الطلب قبل أن تختفي البطاقة تلقائياً.
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', marginBottom: 4 }}>
                قيمة استقطاع السائق الافتراضية للطلب (د.ع)
              </label>
              <input
                type="text"
                className="form-input"
                value={govDriverDeduction}
                onChange={(e) => setGovDriverDeduction(formatInputPrice(e.target.value))}
              />
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                القيمة الافتراضية التي تُخصم تلقائياً من محفظة السائق عند إتمام كل طلب في محافظتك.
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', marginBottom: 4 }}>
                قيمة عمولة المطعم الافتراضية للطلب (د.ع)
              </label>
              <input
                type="text"
                className="form-input"
                value={govRestaurantCommission}
                onChange={(e) => setGovRestaurantCommission(formatInputPrice(e.target.value))}
              />
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                القيمة الافتراضية التي يتم خصمها من حساب المطعم للطلب (والتي يخصمها السائق عند استلام الطعام نقداً).
              </div>
            </div>
          </div>
        </div>

        <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-start', maxWidth: 1000 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSaveGovSettings}
            disabled={govSaving}
            style={{ padding: '12px 32px', fontSize: 15, fontWeight: 700 }}
          >
            {govSaving ? 'جاري الحفظ...' : 'حفظ كافة إعدادات المحافظة'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1>إعدادات المنصة</h1>
      </div>

      {/* Tabs Menu */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, borderBottom: '2px solid #e2e8f0', marginBottom: 24, paddingBottom: 1 }}>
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
          onClick={() => setActiveTab('landing')}
          style={{
            padding: '10px 20px',
            fontSize: 14,
            fontWeight: 'bold',
            color: activeTab === 'landing' ? 'var(--primary)' : '#64748b',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'landing' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
            cursor: 'pointer',
            marginBottom: '-2px',
            transition: 'all 0.2s',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <EditIcon size={18} />
          صفحة الموقع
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

      {activeTab === 'landing' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 20, alignItems: 'start' }}>
          <div className="card">
            <div className="card-header">
              <span className="card-title">محتوى صفحة /home</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div className="form-group">
                <label className="form-label">عنوان الصفحة الرئيسي</label>
                <input
                  className="form-input"
                  value={settings.landingHeroTitle || ''}
                  onChange={e => setSettings({ ...settings, landingHeroTitle: e.target.value })}
                  placeholder="زون دليفري"
                />
              </div>
              <div className="form-group">
                <label className="form-label">العنوان الفرعي</label>
                <input
                  className="form-input"
                  value={settings.landingHeroSubtitle || ''}
                  onChange={e => setSettings({ ...settings, landingHeroSubtitle: e.target.value })}
                  placeholder="منصة توصيل تربط أصحاب الأعمال بسائقي التوصيل"
                />
              </div>
            </div>

            <div className="form-group" style={{ marginTop: 14 }}>
              <label className="form-label">وصف الصفحة</label>
              <textarea
                className="form-input"
                rows={4}
                value={settings.landingHeroDescription || ''}
                onChange={e => setSettings({ ...settings, landingHeroDescription: e.target.value })}
                style={{ resize: 'vertical', lineHeight: 1.8 }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 14 }}>
              <div className="form-group">
                <label className="form-label">نص الزر الرئيسي</label>
                <input
                  className="form-input"
                  value={settings.landingPrimaryCta || ''}
                  onChange={e => setSettings({ ...settings, landingPrimaryCta: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">نص الزر الثانوي</label>
                <input
                  className="form-input"
                  value={settings.landingSecondaryCta || ''}
                  onChange={e => setSettings({ ...settings, landingSecondaryCta: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <span className="card-title">بيانات التواصل والروابط</span>
            </div>

            <div className="form-group" style={{ marginBottom: 12 }}>
              <label className="form-label">رقم الهاتف الظاهر</label>
              <input
                className="form-input"
                value={settings.landingContactPhone || ''}
                onChange={e => setSettings({ ...settings, landingContactPhone: e.target.value })}
                placeholder="07700000000"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 12 }}>
              <label className="form-label">رقم واتساب للزر الرئيسي</label>
              <input
                className="form-input"
                value={settings.landingContactWhatsapp || ''}
                onChange={e => setSettings({ ...settings, landingContactWhatsapp: e.target.value })}
                placeholder="9647700000000"
                dir="ltr"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 12 }}>
              <label className="form-label">البريد الإلكتروني</label>
              <input
                className="form-input"
                value={settings.landingContactEmail || ''}
                onChange={e => setSettings({ ...settings, landingContactEmail: e.target.value })}
                placeholder="support@example.com"
                dir="ltr"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 12 }}>
              <label className="form-label">العنوان / نطاق الخدمة</label>
              <input
                className="form-input"
                value={settings.landingAddress || ''}
                onChange={e => setSettings({ ...settings, landingAddress: e.target.value })}
                placeholder="العراق"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 12 }}>
              <label className="form-label">رابط تطبيق الشركاء</label>
              <input
                className="form-input"
                value={settings.landingRestaurantAppUrl || ''}
                onChange={e => setSettings({ ...settings, landingRestaurantAppUrl: e.target.value })}
                placeholder="https://play.google.com/..."
                dir="ltr"
              />
            </div>
            <div className="form-group">
              <label className="form-label">رابط تطبيق السائق</label>
              <input
                className="form-input"
                value={settings.landingDriverAppUrl || ''}
                onChange={e => setSettings({ ...settings, landingDriverAppUrl: e.target.value })}
                placeholder="https://play.google.com/..."
                dir="ltr"
              />
            </div>
          </div>

          <div className="card" style={{ gridColumn: '1 / -1' }}>
            <div className="card-header">
              <span className="card-title">أزرار تحميل التطبيق من المتاجر</span>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: 12,
                borderRadius: 10,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                cursor: 'pointer',
                marginBottom: 14,
                fontWeight: 800,
                color: '#1e293b'
              }}
            >
              <input
                type="checkbox"
                checked={settings.landingShowDownloadButtons !== false}
                onChange={e => setSettings({ ...settings, landingShowDownloadButtons: e.target.checked })}
                style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
              />
              إظهار أزرار التحميل في صفحة /home عند توفر رابط متجر واحد على الأقل
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div className="form-group">
                <label className="form-label">عنوان قسم التحميل</label>
                <input
                  className="form-input"
                  value={settings.landingDownloadTitle || ''}
                  onChange={e => setSettings({ ...settings, landingDownloadTitle: e.target.value })}
                  placeholder="حمّل التطبيق الآن"
                />
              </div>
              <div className="form-group">
                <label className="form-label">وصف قصير تحت العنوان</label>
                <input
                  className="form-input"
                  value={settings.landingDownloadSubtitle || ''}
                  onChange={e => setSettings({ ...settings, landingDownloadSubtitle: e.target.value })}
                  placeholder="متوفر على Google Play وApp Store"
                />
              </div>
              <div className="form-group">
                <label className="form-label">رابط Google Play</label>
                <input
                  className="form-input"
                  value={settings.landingGooglePlayUrl || ''}
                  onChange={e => setSettings({ ...settings, landingGooglePlayUrl: e.target.value })}
                  placeholder="https://play.google.com/store/apps/details?id=..."
                  dir="ltr"
                />
              </div>
              <div className="form-group">
                <label className="form-label">رابط App Store</label>
                <input
                  className="form-input"
                  value={settings.landingAppStoreUrl || ''}
                  onChange={e => setSettings({ ...settings, landingAppStoreUrl: e.target.value })}
                  placeholder="https://apps.apple.com/app/..."
                  dir="ltr"
                />
              </div>
              <div className="form-group">
                <label className="form-label">صورة شارة Google Play</label>
                <input
                  className="form-input"
                  value={settings.landingGooglePlayBadgeUrl || ''}
                  onChange={e => setSettings({ ...settings, landingGooglePlayBadgeUrl: e.target.value })}
                  placeholder="/store-badges/Google_Play_Store_badge_EN2.svg"
                  dir="ltr"
                />
              </div>
              <div className="form-group">
                <label className="form-label">صورة شارة App Store</label>
                <input
                  className="form-input"
                  value={settings.landingAppStoreBadgeUrl || ''}
                  onChange={e => setSettings({ ...settings, landingAppStoreBadgeUrl: e.target.value })}
                  placeholder="/store-badges/Download_on_the_App_Store_Badge.svg"
                  dir="ltr"
                />
              </div>
            </div>

            <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: '#f0fdfa', color: '#0f766e', fontSize: 12, fontWeight: 800, lineHeight: 1.7 }}>
              إذا تُرك رابط متجر فارغًا لن يظهر زر ذلك المتجر، حتى تبقى الصفحة بدون روابط غير جاهزة.
            </div>
          </div>

          <div className="card" style={{ gridColumn: '1 / -1' }}>
            <div className="card-header">
              <span className="card-title">نصوص المميزات في الصفحة</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
              {[
                ['landingFeatureFast', 'ميزة السرعة'],
                ['landingFeatureTracking', 'ميزة التتبع'],
                ['landingFeatureSecure', 'ميزة الأمان'],
                ['landingFeatureCoverage', 'ميزة التوسع والمحافظات'],
              ].map(([field, label]) => (
                <div className="form-group" key={field}>
                  <label className="form-label">{label}</label>
                  <textarea
                    className="form-input"
                    rows={3}
                    value={(settings as any)[field] || ''}
                    onChange={e => setSettings({ ...settings, [field]: e.target.value })}
                    style={{ resize: 'vertical', lineHeight: 1.8 }}
                  />
                </div>
              ))}
            </div>
            <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: '#f8fafc', color: '#64748b', fontSize: 12, fontWeight: 700, lineHeight: 1.7 }}>
              هذه الحقول تظهر مباشرة في صفحة الموقع العامة /home، ويمكن تحديثها في أي وقت بدون تعديل الكود.
            </div>
          </div>
        </div>
      )}

      {activeTab === 'general' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, alignItems: 'start' }}>
          {isSuperAdmin && (
            <div className="card" style={{ gridColumn: 'span 2' }}>
              <div className="card-header"><span className="card-title">الموافقة على المطاعم</span></div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, cursor: contractSettingSaving ? 'wait' : 'pointer' }}>
                <input
                  type="checkbox"
                  checked={settings.requireRestaurantContractImage !== false}
                  onChange={e => handleContractRequirementChange(e.target.checked)}
                  disabled={contractSettingSaving}
                />
                <span>
                  <strong style={{ display: 'block' }}>طلب صورة العقد عند موافقة الأدمن على مطعم</strong>
                  <small style={{ color: '#64748b' }}>عند الإيقاف، يستطيع الأدمن تفعيل المطعم دون صورة للعقد في خطتي الاشتراك والعمولة. يُحفظ هذا الخيار فور تغييره.</small>
                </span>
              </label>
            </div>
          )}
          {isSuperAdmin && (
            <div className="card" style={{ gridColumn: 'span 2' }}>
              <div className="card-header"><span className="card-title">رسوم تفعيل المطاعم</span></div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16, padding: 16 }}>
                <div className="form-group">
                  <label className="form-label">قيمة الاشتراك الشهري (د.ع)</label>
                  <input className="form-input" type="text" inputMode="numeric"
                    value={formatInputPrice(settings.restaurantSubscriptionFee)}
                    onChange={e => setSettings(current => ({ ...current, restaurantSubscriptionFee: parseInputPrice(e.target.value) }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">رسوم الخدمة / التسجيل لمرة واحدة (د.ع)</label>
                  <input className="form-input" type="text" inputMode="numeric"
                    value={formatInputPrice(settings.restaurantRegistrationFee)}
                    onChange={e => setSettings(current => ({ ...current, restaurantRegistrationFee: parseInputPrice(e.target.value) }))} />
                </div>
              </div>
              <div style={{ padding: '0 16px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
                <button type="button" className="btn btn-primary" onClick={handleRestaurantFeesSave} disabled={restaurantFeesSaving}>
                  {restaurantFeesSaving ? 'جارٍ الحفظ...' : 'حفظ رسوم المطاعم'}
                </button>
                {restaurantFeesSaved && <span style={{ color: '#059669', fontWeight: 700 }}>تم الحفظ</span>}
              </div>
            </div>
          )}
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
                  value={settings.driverThemeColor || '#00A8A8'}
                  onChange={e => setSettings({ ...settings, driverThemeColor: e.target.value })}
                  style={{ flex: 1 }}
                  placeholder="#00A8A8"
                />
                <input
                  type="color"
                  value={settings.driverThemeColor || '#00A8A8'}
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

          {/* Unsupported Governorates Customized Messages */}
          <div className="card" style={{ gridColumn: 'span 2' }}>
            <div className="card-header">
              <span className="card-title">تخصيص رسائل وتنبيهات المحافظات غير المدعومة</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              {/* Driver Message */}
              <div style={{ background: '#f8fafc', padding: 16, borderRadius: 12, border: '1px solid #e2e8f0' }}>
                <h4 style={{ margin: '0 0 12px 0', color: '#1e293b', fontSize: 14, fontWeight: 700 }}>
                  رسالة السائق (عند فتح التطبيق في محافظة قيد التجهيز)
                </h4>
                <div className="form-group" style={{ marginBottom: 12 }}>
                  <label className="form-label">العنوان الرئيسي</label>
                  <input
                    className="form-input"
                    type="text"
                    value={settings.unsupportedGovDriverTitle || ''}
                    onChange={e => setSettings({ ...settings, unsupportedGovDriverTitle: e.target.value })}
                    placeholder="سيتم تفعيل خدمة تيم السند في محافظتك قريباً!"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">الوصف والرسالة التوضيحية</label>
                  <textarea
                    className="form-input"
                    rows={3}
                    value={settings.unsupportedGovDriverSub || ''}
                    onChange={e => setSettings({ ...settings, unsupportedGovDriverSub: e.target.value })}
                    placeholder="حسابك نشط وجاهز. فور إطلاق خدمة التوصيل في منطقتك ستتمكن من استلام الطلبات مباشرة."
                  />
                </div>
              </div>

              {/* Restaurant / Partner Message */}
              <div style={{ background: '#f8fafc', padding: 16, borderRadius: 12, border: '1px solid #e2e8f0' }}>
                <h4 style={{ margin: '0 0 12px 0', color: '#1e293b', fontSize: 14, fontWeight: 700 }}>
                  رسالة المطعم والتاجر (عند التسجيل في محافظة غير مدعومة)
                </h4>
                <div className="form-group" style={{ marginBottom: 12 }}>
                  <label className="form-label">العنوان الرئيسي</label>
                  <input
                    className="form-input"
                    type="text"
                    value={settings.unsupportedGovPartnerTitle || ''}
                    onChange={e => setSettings({ ...settings, unsupportedGovPartnerTitle: e.target.value })}
                    placeholder="منطقتك غير مدعومة حالياً"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">الوصف والرسالة التوضيحية</label>
                  <textarea
                    className="form-input"
                    rows={3}
                    value={settings.unsupportedGovPartnerSub || ''}
                    onChange={e => setSettings({ ...settings, unsupportedGovPartnerSub: e.target.value })}
                    placeholder="أهلاً بك في تيم السند! تم تسجيل طلب متجرك بنجاح. خدمة التوصيل غير متوفرة في محافظتك حالياً..."
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ─── إعدادات السائقين: مكافأة التسجيل الترحيبية بصور فئات الدينار العراقي ─── */}
          <div className="card" style={{ gridColumn: 'span 2' }}>
            <div className="card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <TruckIcon size={18} />
                  <span>قسم السائقين — مكافأة التسجيل الترحيبية</span>
                </span>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                  عند تفعيل هذا الخيار، يُضاف مبلغ المكافأة تلقائياً إلى محفظة كل سائق جديد فور تسجيله وتظهر له صورة فئة العملة في تطبيقه.
                </p>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontWeight: 800, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={Boolean(settings.driverRegistrationBonusEnabled)}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      driverRegistrationBonusEnabled: e.target.checked,
                    })
                  }
                  style={{ width: 18, height: 18, accentColor: 'var(--primary)', cursor: 'pointer' }}
                />
                <span style={{ color: settings.driverRegistrationBonusEnabled ? '#059669' : 'var(--text-secondary)' }}>
                  {settings.driverRegistrationBonusEnabled ? 'مفعّلة' : 'معطّلة'}
                </span>
              </label>
            </div>

            <div style={{ opacity: settings.driverRegistrationBonusEnabled ? 1 : 0.65, transition: 'opacity 0.2s' }}>
              <IqdDenominationPicker
                title="اختر فئة الدينار العراقي لمكافأة تسجيل السائق"
                selectedAmount={Number(settings.driverRegistrationBonusAmount || 0)}
                onSelect={(val) =>
                  setSettings({
                    ...settings,
                    driverRegistrationBonusAmount: val,
                    driverRegistrationBonusDenomination: val,
                  })
                }
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr 0.9fr', gap: 14, alignItems: 'end' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">مبلغ مكافأة التسجيل (د.ع)</label>
                  <input
                    className="form-input"
                    type="text"
                    value={formatInputPrice(settings.driverRegistrationBonusAmount || 0)}
                    onChange={(e) => {
                      const num = parseInputPrice(e.target.value);
                      setSettings({
                        ...settings,
                        driverRegistrationBonusAmount: num,
                        driverRegistrationBonusDenomination: [250, 500, 1000, 5000, 10000, 25000, 50000].includes(num)
                          ? num
                          : settings.driverRegistrationBonusDenomination,
                      });
                    }}
                    placeholder="5,000"
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">رسالة الترحيب الظاهرة للسائق</label>
                  <input
                    className="form-input"
                    type="text"
                    value={settings.driverRegistrationBonusMessage || ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        driverRegistrationBonusMessage: e.target.value,
                      })
                    }
                    placeholder="أهلاً بك في زون دليفري! هذه مكافأة التسجيل الترحيبية في محفظتك"
                  />
                </div>
                <div
                  style={{
                    borderRadius: 12,
                    border: '1px dashed var(--border)',
                    padding: 8,
                    textAlign: 'center',
                    background: 'var(--bg-page)',
                  }}
                >
                  {getIqdBanknoteImage(settings.driverRegistrationBonusDenomination || settings.driverRegistrationBonusAmount) ? (
                    <img
                      src={getIqdBanknoteImage(settings.driverRegistrationBonusDenomination || settings.driverRegistrationBonusAmount)!}
                      alt="فئة المكافأة"
                      style={{ width: '100%', maxHeight: 54, objectFit: 'contain', borderRadius: 6 }}
                    />
                  ) : (
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>معاينة العملة</span>
                  )}
                </div>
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
                توليد معاينة جديدة
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'privacy' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* تنبيه الصلاحية للسوبر أدمن */}
          {!isSuperAdmin && (
            <div style={{ padding: '12px 18px', background: '#FFFBEB', color: '#B45309', border: '1px solid #FDE68A', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 'bold' }}>
              <span> تنبيه أمني:</span>
              <span>تعديل شروط الاستخدام وسياسة الخصوصية مقتصر حصرياً على صلاحيات السوبر أدمن (SuperAdmin). البيانات معروضة للقراءة فقط.</span>
            </div>
          )}

          {/* شريط اختيار التطبيق (المطعم vs السائق) */}
          <div style={{ display: 'flex', gap: 12, borderBottom: '2px solid #E2E8F0', paddingBottom: 12 }}>
            <button
              type="button"
              onClick={() => setPolicyAppTab('restaurant')}
              style={{
                padding: '10px 20px',
                borderRadius: 10,
                border: 'none',
                fontWeight: 'bold',
                fontSize: 14,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: policyAppTab === 'restaurant' ? '#00A8A8' : '#F1F5F9',
                color: policyAppTab === 'restaurant' ? '#FFFFFF' : '#475569',
                transition: 'all 0.2s ease'
              }}
            >
              <StoreIcon size={18} />
              <span>شروط وسياسة تطبيق المطعم والشركاء</span>
            </button>

            <button
              type="button"
              onClick={() => setPolicyAppTab('driver')}
              style={{
                padding: '10px 20px',
                borderRadius: 10,
                border: 'none',
                fontWeight: 'bold',
                fontSize: 14,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: policyAppTab === 'driver' ? '#D81B60' : '#F1F5F9',
                color: policyAppTab === 'driver' ? '#FFFFFF' : '#475569',
                transition: 'all 0.2s ease'
              }}
            >
              <TruckIcon size={18} />
              <span>شروط وسياسة تطبيق الكباتن والسائقين</span>
            </button>
          </div>

          {/* محرر المحتوى المزدوج (الخصوصية + الشروط) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start' }}>
            {/* 1. محرر سياسة الخصوصية */}
            <div className="card">
              <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 12, marginBottom: 16 }}>
                <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FileTextIcon size={18} />
                  <span>سياسة الخصوصية ({policyAppTab === 'restaurant' ? 'تطبيق المطعم' : 'تطبيق السائق'})</span>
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
                  dangerouslySetInnerHTML={{
                    __html: (policyAppTab === 'restaurant' ? settings.restaurantPrivacyPolicy : settings.driverPrivacyPolicy) || '<i>لا يوجد محتوى لعرضه</i>'
                  }}
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <FormattingToolbar
                    field={policyAppTab === 'restaurant' ? 'restaurantPrivacyPolicy' : 'driverPrivacyPolicy'}
                    onFormat={insertFormatting}
                    disabled={!isSuperAdmin}
                  />
                  <textarea
                    id={policyAppTab === 'restaurant' ? 'restaurantPrivacyPolicy' : 'driverPrivacyPolicy'}
                    className="form-input"
                    disabled={!isSuperAdmin}
                    value={(policyAppTab === 'restaurant' ? settings.restaurantPrivacyPolicy : settings.driverPrivacyPolicy) || ''}
                    onChange={e => {
                      if (!isSuperAdmin) return;
                      const field = policyAppTab === 'restaurant' ? 'restaurantPrivacyPolicy' : 'driverPrivacyPolicy';
                      setSettings({ ...settings, [field]: e.target.value });
                    }}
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
                      backgroundColor: isSuperAdmin ? '#f8fafc' : '#f1f5f9',
                      color: '#1e293b',
                      lineHeight: '1.6',
                      cursor: isSuperAdmin ? 'text' : 'not-allowed'
                    }}
                  />
                </div>
              )}
            </div>

            {/* 2. محرر شروط وأحكام الاستخدام */}
            <div className="card">
              <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 12, marginBottom: 16 }}>
                <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <ScaleIcon size={18} />
                  <span>شروط وأحكام الاستخدام ({policyAppTab === 'restaurant' ? 'تطبيق المطعم' : 'تطبيق السائق'})</span>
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
                  dangerouslySetInnerHTML={{
                    __html: (policyAppTab === 'restaurant' ? settings.restaurantTermsOfService : settings.driverTermsOfService) || '<i>لا يوجد محتوى لعرضه</i>'
                  }}
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <FormattingToolbar
                    field={policyAppTab === 'restaurant' ? 'restaurantTermsOfService' : 'driverTermsOfService'}
                    onFormat={insertFormatting}
                    disabled={!isSuperAdmin}
                  />
                  <textarea
                    id={policyAppTab === 'restaurant' ? 'restaurantTermsOfService' : 'driverTermsOfService'}
                    className="form-input"
                    disabled={!isSuperAdmin}
                    value={(policyAppTab === 'restaurant' ? settings.restaurantTermsOfService : settings.driverTermsOfService) || ''}
                    onChange={e => {
                      if (!isSuperAdmin) return;
                      const field = policyAppTab === 'restaurant' ? 'restaurantTermsOfService' : 'driverTermsOfService';
                      setSettings({ ...settings, [field]: e.target.value });
                    }}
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
                      backgroundColor: isSuperAdmin ? '#f8fafc' : '#f1f5f9',
                      color: '#1e293b',
                      lineHeight: '1.6',
                      cursor: isSuperAdmin ? 'text' : 'not-allowed'
                    }}
                  />
                </div>
              )}
            </div>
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
            {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
          </button>
          {saved && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#059669', fontWeight: 600, fontSize: 14 }}>
              تم الحفظ بنجاح
            </span>
          )}
        </div>
      ) : (
        <div style={{ marginTop: 24, color: '#e11d48', fontWeight: 700, fontSize: 13.5 }}>
          وضع العرض فقط: لا تملك صلاحية لتعديل أو حفظ الإعدادات.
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
                  اغلاق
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
                    <span>شبكة</span>
                    <span>85%</span>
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
                          <ActivityIcon size={40} />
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
            {uploadDone && <span style={{ color: '#059669', fontWeight: 800, fontSize: 13 }}>تم رفع الملف بنجاح!</span>}
            {uploadError && <span style={{ color: '#ef4444', fontWeight: 700, fontSize: 12 }}>{uploadError}</span>}
          </div>
        </div>

        {/* ─── قسم عرض وحذف ملفات الـ APK المخزنة على السيرفر ─── */}
        <div style={{ marginTop: 24 }}>
          <h4 style={{ fontSize: 13, fontWeight: 900, color: '#1e293b', marginBottom: 12 }}>ملفات الـ APK المرفوعة حالياً على السيرفر</h4>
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
            {saving ? 'جاري الحفظ...' : 'حفظ إعدادات النسخة'}
          </button>
          {saved && <span style={{ color: '#059669', fontWeight: 800, fontSize: 13 }}>تم الحفظ بنجاح</span>}
        </div>
      </div>
    </div>
  );
}
