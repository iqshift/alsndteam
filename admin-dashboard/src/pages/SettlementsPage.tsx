import React, { useState, useEffect, useMemo } from 'react';
import { settlementsAPI, restaurantsAPI, governoratesAPI } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import {
  DollarSignIcon,
  WalletIcon,
  StoreIcon,
  UsersIcon,
  PrinterIcon,
  FileTextIcon,
  SearchIcon,
  ClipboardIcon,
  ChevronDownIcon,
  GlobeIcon,
  InfoIcon,
  XCircleIcon,
} from '../components/common/Icons';

interface CycleBreakdown {
  cardSalesVolume: number;
  manualRechargeVolume: number;
  restaurantFeesVolume: number;
  totalVolume: number;
  carriedDebt?: number;
}

interface SupervisorData {
  supervisorId: string;
  supervisorName: string;
  supervisorPhone: string;
  governorateId: string;
  governorateName: string;
  collectedCash: number;
  lastSettledAt: string | null;
  breakdown: CycleBreakdown;
}

interface SettlementLog {
  id: string;
  settlementNumber: string;
  governorateId: string;
  governorate: { name: string };
  admin: { name: string; phone: string };
  superAdmin: { name: string };
  amountDue: number;
  amountPaid: number;
  debtCarriedForward: number;
  cardSalesVolume: number;
  manualRechargeVolume: number;
  restaurantFeesVolume: number;
  notes: string | null;
  createdAt: string;
}

interface GovernorateOption {
  id: string;
  name: string;
  isActive?: boolean;
}

export default function SettlementsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.isSuperAdmin || !user?.governorateId;

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'balances' | 'archive'>('balances');
  
  // بيانات السوبر أدمن
  const [supervisors, setSupervisors] = useState<SupervisorData[]>([]);
  const [governorates, setGovernorates] = useState<GovernorateOption[]>([]);
  const [selectedGovernorateId, setSelectedGovernorateId] = useState('');
  
  // بيانات المشرف الخاص
  const [myBalance, setMyBalance] = useState<any>(null);

  // أرشيف التسويات
  const [history, setHistory] = useState<SettlementLog[]>([]);
  
  // قائمة المطاعم للتحصيل
  const [restaurants, setRestaurants] = useState<any[]>([]);

  // محركات البحث والفلترة
  const [searchQuery, setSearchQuery] = useState('');
  
  // النوافذ المنبثقة (Modals)
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [showCollectModal, setShowCollectModal] = useState(false);
  
  // بيانات النماذج
  const [selectedSupervisor, setSelectedSupervisor] = useState<SupervisorData | null>(null);
  const [amountPaid, setAmountPaid] = useState('');
  const [settleNotes, setSettleNotes] = useState('');
  
  const [selectedRestaurantId, setSelectedRestaurantId] = useState('');
  const [collectAmount, setCollectAmount] = useState('');
  const [collectNotes, setCollectNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadPageData();
  }, []);

  const loadPageData = async () => {
    setLoading(true);
    try {
      if (isSuperAdmin) {
        // السوبر أدمن يجلب قائمة المشرفين وتاريخ التسويات للجميع
        const [supRes, histRes, govRes] = await Promise.all([
          settlementsAPI.getSupervisors(),
          settlementsAPI.getHistory(),
          governoratesAPI.getAll(),
        ]);
        setSupervisors(supRes.data || []);
        setHistory(histRes.data || []);
        setGovernorates((govRes.data || []).filter((g: GovernorateOption) => g.isActive !== false));
      } else {
        // المشرف يجلب حسابه الخاص وتاريخ تسوياته الخاصة
        const [myRes, histRes, restRes] = await Promise.all([
          settlementsAPI.getMyBalance(),
          settlementsAPI.getHistory(),
          restaurantsAPI.getAll() // جلب المطاعم لتسجيل التحصيلات بمحافظته
        ]);
        setMyBalance(myRes.data || null);
        setHistory(histRes.data || []);
        // فلترة المطاعم لتكون تابعة لمحافظة المشرف فقط
        const filteredRests = (restRes.data || []).filter((r: any) => r.governorateId === user?.governorateId);
        setRestaurants(filteredRests);
      }
    } catch (err) {
      console.error('Error loading settlements data:', err);
    }
    setLoading(false);
  };

  const activeGovernorateIds = useMemo(
    () => new Set(governorates.map((g) => g.id)),
    [governorates],
  );

  const governorateFilteredSupervisors = useMemo(() => {
    if (!isSuperAdmin) return supervisors;
    if (selectedGovernorateId) {
      return supervisors.filter((s) => s.governorateId === selectedGovernorateId);
    }
    if (activeGovernorateIds.size === 0) return supervisors;
    return supervisors.filter((s) => activeGovernorateIds.has(s.governorateId));
  }, [activeGovernorateIds, isSuperAdmin, selectedGovernorateId, supervisors]);

  const governorateFilteredHistory = useMemo(() => {
    if (!isSuperAdmin) return history;
    if (selectedGovernorateId) {
      return history.filter((item) => item.governorateId === selectedGovernorateId);
    }
    if (activeGovernorateIds.size === 0) return history;
    return history.filter((item) => activeGovernorateIds.has(item.governorateId));
  }, [activeGovernorateIds, history, isSuperAdmin, selectedGovernorateId]);

  const selectedGovernorateName = useMemo(() => {
    if (!selectedGovernorateId) return 'كل المحافظات المفعلة';
    return governorates.find((g) => g.id === selectedGovernorateId)?.name || 'محافظة محددة';
  }, [governorates, selectedGovernorateId]);

  // ─── كروت إحصائيات الدورة المالية والتسويات ───
  const stats = useMemo(() => {
    if (isSuperAdmin) {
      const outstandingSupervisors = governorateFilteredSupervisors.filter((s) => Number(s.collectedCash) > 0);
      const totalDue = outstandingSupervisors.reduce((acc, curr) => acc + Number(curr.collectedCash), 0);
      const totalPaid = governorateFilteredHistory.reduce((acc, curr) => acc + Number(curr.amountPaid), 0);
      const activeSups = outstandingSupervisors.length;
      const lastSettlement = governorateFilteredHistory[0] ? `${Number(governorateFilteredHistory[0].amountPaid).toLocaleString()} د.ع (${governorateFilteredHistory[0].admin?.name})` : 'لا يوجد';
      
      return { totalDue, totalPaid, activeSups, lastSettlement };
    } else {
      const totalDue = myBalance ? myBalance.collectedCash : 0;
      const totalPaid = history.reduce((acc, curr) => acc + Number(curr.amountPaid), 0);
      const activeSups = 1;
      const lastSettlement = history[0] ? `${Number(history[0].amountPaid).toLocaleString()} د.ع` : 'لا يوجد';
      
      return { totalDue, totalPaid, activeSups, lastSettlement };
    }
  }, [governorateFilteredSupervisors, governorateFilteredHistory, history, myBalance, isSuperAdmin]);

  const outstandingSupervisors = useMemo(
    () => governorateFilteredSupervisors.filter((s) => Number(s.collectedCash) > 0),
    [governorateFilteredSupervisors],
  );

  // ─── تصفية المشرفين للبحث ───
  const filteredSupervisors = useMemo(() => {
    if (!searchQuery.trim()) return outstandingSupervisors;
    const q = searchQuery.toLowerCase();
    return outstandingSupervisors.filter(
      s =>
        s.supervisorName.toLowerCase().includes(q) ||
        s.governorateName.toLowerCase().includes(q) ||
        s.supervisorPhone.includes(q)
    );
  }, [outstandingSupervisors, searchQuery]);

  // ─── معالجة إجراء تسوية ومحاسبة ───
  const handleOpenSettle = (sup: SupervisorData) => {
    setSelectedSupervisor(sup);
    setAmountPaid(sup.collectedCash.toString());
    setSettleNotes('');
    setShowSettleModal(true);
  };

  const handleConfirmSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupervisor) return;
    
    const paid = Number(amountPaid);
    if (isNaN(paid) || paid < 0) {
      alert('الرجاء إدخال مبلغ دفع صالح');
      return;
    }
    if (paid > selectedSupervisor.collectedCash) {
      alert('المبلغ المدفوع لا يمكن أن يتجاوز الكاش الإجمالي بذمة المشرف');
      return;
    }

    setSubmitting(true);
    try {
      await settlementsAPI.settle({
        adminId: selectedSupervisor.supervisorId,
        amountPaid: paid,
        notes: settleNotes
      });
      alert('تمت عملية التسوية وتصفير/ترحيل حساب المشرف بنجاح');
      setShowSettleModal(false);
      await loadPageData();
      setActiveTab('archive');
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشلت عملية التسوية المادية');
    }
    setSubmitting(false);
  };

  // ─── معالجة تسجيل تحصيل كاش من مطعم ───
  const handleConfirmCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRestaurantId) {
      alert('الرجاء اختيار المطعم أولاً');
      return;
    }
    const amt = Number(collectAmount);
    if (isNaN(amt) || amt <= 0) {
      alert('الرجاء إدخال مبلغ تحصيل مالي صالح');
      return;
    }

    setSubmitting(true);
    try {
      await settlementsAPI.collectRestaurantCash({
        restaurantId: selectedRestaurantId,
        amount: amt,
        notes: collectNotes
      });
      alert('تم تسجيل عملية تحصيل الكاش من المطعم بنجاح وتراكمها بذمتك');
      setShowCollectModal(false);
      setSelectedRestaurantId('');
      setCollectAmount('');
      setCollectNotes('');
      loadPageData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل تسجيل كاش المطعم');
    }
    setSubmitting(false);
  };

  // ─── طباعة وتصدير كشف حساب PDF ───
  const handlePrintSettlement = (settlement: SettlementLog) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const htmlContent = `
      <html>
        <head>
          <title>كشف تسوية مالية رسمية - تيم السند</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;800&display=swap');
            body {
              font-family: 'Cairo', sans-serif;
              direction: rtl;
              padding: 40px;
              color: #1e293b;
              background-color: #ffffff;
            }
            .header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 3px solid #d12363;
              padding-bottom: 20px;
              margin-bottom: 30px;
            }
            .header h1 {
              margin: 0;
              font-size: 26px;
              color: #d12363;
              font-weight: 800;
            }
            .header-meta {
              text-align: left;
              font-size: 13px;
              color: #64748b;
            }
            .info-grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 20px;
              margin-bottom: 30px;
              background: #f8fafc;
              padding: 20px;
              border-radius: 12px;
              border: 1px solid #e2e8f0;
            }
            .info-item {
              font-size: 14px;
              line-height: 1.8;
            }
            .info-item strong {
              color: #0f172a;
            }
            .section-title {
              font-size: 18px;
              font-weight: 700;
              margin: 30px 0 15px 0;
              color: #0f172a;
              border-bottom: 1px solid #cbd5e1;
              padding-bottom: 8px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 30px;
            }
            th, td {
              border: 1px solid #e2e8f0;
              padding: 12px;
              text-align: right;
              font-size: 13px;
            }
            th {
              background-color: #f1f5f9;
              color: #0f172a;
              font-weight: 700;
            }
            .highlight-row {
              background-color: #fffbeb;
              font-weight: bold;
            }
            .total-row {
              background-color: #fdf2f8;
              font-weight: bold;
              color: #d12363;
              font-size: 15px;
            }
            .footer-notes {
              font-size: 13px;
              color: #64748b;
              margin-top: 40px;
              padding: 15px;
              background: #f8fafc;
              border-radius: 8px;
              border-right: 4px solid #cbd5e1;
            }
            .signature-section {
              margin-top: 60px;
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 100px;
              text-align: center;
            }
            .signature-box {
              border-top: 1px dashed #94a3b8;
              padding-top: 15px;
              font-size: 14px;
              font-weight: 700;
            }
            @media print {
              body { padding: 0; }
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <h1>تيم السند للتوصيل</h1>
              <div style="font-size: 14px; color: #64748b; margin-top: 5px;">بغداد، العراق</div>
            </div>
            <div class="header-meta">
              <div>رقم الكشف: <strong>${settlement.settlementNumber}</strong></div>
              <div>تاريخ الإصدار: ${new Date(settlement.createdAt).toLocaleDateString('ar-IQ')}</div>
              <div>تاريخ الطباعة: ${new Date().toLocaleDateString('ar-IQ')}</div>
            </div>
          </div>

          <div class="section-title">بيانات الأطراف المعنية</div>
          <div class="info-grid">
            <div class="info-item">
              <div><strong>مشرف المحافظة:</strong> ${settlement.admin?.name}</div>
              <div><strong>رقم الهاتف:</strong> ${settlement.admin?.phone}</div>
              <div><strong>المحافظة المسؤول عنها:</strong> ${settlement.governorate?.name}</div>
            </div>
            <div class="info-item">
              <div><strong>المستلم (Super Admin):</strong> ${settlement.superAdmin?.name}</div>
              <div><strong>طريقة التسوية:</strong> نقدي (تصفية حساب جاري)</div>
              <div><strong>حالة الكشف:</strong> مغلق ومؤرشف بالكامل</div>
            </div>
          </div>

          <div class="section-title">تفاصيل الحساب المالي الجاري للدورة</div>
          <table>
            <thead>
              <tr>
                <th>بند المحاسبة والتسوية المالي</th>
                <th>تفاصيل ومصدر الدخل النقدي</th>
                <th>المبلغ (د.ع)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>مبيعات كروت الشحن المستخدمة</td>
                <td>قيمة كروت الشحن التي تم استخدامها فعلياً فقط، ولا تشمل الكروت المتاحة أو غير المباعة</td>
                <td>${Number(settlement.cardSalesVolume).toLocaleString()} د.ع</td>
              </tr>
              <tr>
                <td>مكافآت السائقين</td>
                <td>مكافآت ممنوحة للسائقين، معلومة تشغيلية فقط ولا تدخل ضمن أرباح المنصة أو مبلغ التسوية</td>
                <td>${Number(settlement.manualRechargeVolume).toLocaleString()} د.ع</td>
              </tr>
              <tr>
                <td>رسوم تفعيل واشتراكات المطاعم</td>
                <td>رسوم التفعيل والاشتراكات النقدية المسجلة للمطاعم داخل المحافظة</td>
                <td>${Number(settlement.restaurantFeesVolume).toLocaleString()} د.ع</td>
              </tr>
              <tr class="highlight-row">
                <td>المبلغ الإجمالي المطلـوب بذمة المشرف</td>
                <td>مجموع عهدة المشرف المالية التراكمية لهذه الدورة</td>
                <td>${Number(settlement.amountDue).toLocaleString()} د.ع</td>
              </tr>
              <tr class="total-row">
                <td>المبلغ المسـدد والمقبوض فعلياً</td>
                <td>الكاش النقدي الذي استلمه المدير العام من المشرف</td>
                <td>${Number(settlement.amountPaid).toLocaleString()} د.ع</td>
              </tr>
              <tr class="highlight-row" style="color: #b45309; background: #fffbeb;">
                <td>الدين المتبقـي والمرحل</td>
                <td>المبلغ المالي المتبقي بذمة المشرف للدورة الجارية التالية</td>
                <td>${Number(settlement.debtCarriedForward).toLocaleString()} د.ع</td>
              </tr>
            </tbody>
          </table>

          ${settlement.notes ? `
            <div class="section-title">ملاحظات إضافية</div>
            <div class="footer-notes">${settlement.notes}</div>
          ` : ''}

          <div class="signature-section">
            <div class="signature-box">توقيع مشرف المحافظة (${settlement.admin?.name})</div>
            <div class="signature-box">توقيع المستلم / المدير العام (${settlement.superAdmin?.name})</div>
          </div>

          <div class="no-print" style="margin-top: 50px; text-align: center;">
            <button onclick="window.print()" style="padding: 12px 30px; font-family: 'Cairo'; background: #d12363; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; box-shadow: 0 4px 10px rgba(209,35,99,0.3);">طباعة المستند / حفظ PDF</button>
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  if (loading) {
    return <div className="settlements-loading" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '80vh', fontSize: 16, color: '#64748b', fontFamily: 'Cairo' }}>جاري تحميل البيانات المالية...</div>;
  }

  return (
    <div className="settlements-page" style={{ padding: 24, direction: 'rtl', fontFamily: 'Cairo' }}>
      <style>{`
        .settlements-page {
          --settle-ink: #0f172a;
          --settle-muted: #64748b;
          --settle-line: rgba(148, 163, 184, 0.22);
          --settle-soft: rgba(248, 250, 252, 0.84);
          --settle-brand: var(--primary);
          --settle-brand-dark: color-mix(in srgb, var(--primary) 82%, #0f172a);
          --settle-brand-light: color-mix(in srgb, var(--primary) 72%, #ffffff);
          --settle-brand-bg: color-mix(in srgb, var(--primary) 10%, transparent);
          --settle-brand-gradient: linear-gradient(135deg, color-mix(in srgb, var(--primary) 72%, #ffffff) 0%, var(--primary) 100%);
          --settle-shadow: var(--shadow);
          color: var(--settle-ink);
        }

        .settlements-page * {
          letter-spacing: 0 !important;
        }

        .settlements-header {
          align-items: center !important;
          gap: 16px !important;
          margin-bottom: 22px !important;
        }

        .settlements-header h1 {
          font-size: 24px !important;
          line-height: 1.25 !important;
        }

        .settlements-title-icon,
        .settlements-stat-icon,
        .settlements-modal-icon {
          border-radius: 8px !important;
          background: var(--settle-brand-bg) !important;
          color: var(--settle-brand-dark) !important;
          border: 1px solid color-mix(in srgb, var(--settle-brand) 22%, transparent);
        }

        .settlements-primary-action,
        .settlements-action-button,
        .settlements-submit-button {
          min-height: 38px !important;
          border-radius: 8px !important;
          background: var(--settle-brand-gradient) !important;
          color: #ffffff !important;
          box-shadow: 0 8px 20px color-mix(in srgb, var(--settle-brand) 25%, transparent) !important;
          border: 0 !important;
        }

        .settlements-primary-action:hover,
        .settlements-action-button:hover,
        .settlements-submit-button:hover {
          transform: translateY(-1px);
        }

        .settlements-action-button:disabled {
          background: #eef2f7 !important;
          color: #94a3b8 !important;
          box-shadow: none !important;
          transform: none !important;
        }

        .settlements-scope-card,
        .settlements-stat-card,
        .settlements-panel,
        .settlements-side-card,
        .settlements-modal-card {
          border-radius: 8px !important;
          border: 1px solid var(--settle-line) !important;
          background: linear-gradient(180deg, rgba(255,255,255,0.96), rgba(255,255,255,0.82)) !important;
          box-shadow: var(--settle-shadow) !important;
          backdrop-filter: blur(18px);
        }

        .settlements-scope-wrap {
          justify-content: flex-start !important;
        }

        .settlements-scope-card {
          width: min(100%, 320px) !important;
          padding: 0 !important;
          border: 0 !important;
          background: transparent !important;
          box-shadow: none !important;
          backdrop-filter: none !important;
        }

        .settlements-scope-select,
        .settlements-search-input,
        .settlements-page .form-input,
        .settlements-page select {
          border-radius: 8px !important;
          border: 1px solid color-mix(in srgb, var(--settle-brand) 28%, transparent) !important;
          background: rgba(255,255,255,0.92) !important;
          color: var(--settle-ink) !important;
          box-shadow: inset 0 1px 0 rgba(255,255,255,0.75) !important;
        }

        .settlements-stats-grid {
          grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
          gap: 24px !important;
          margin-bottom: 32px !important;
        }

        .settlements-stat-card {
          position: relative;
          overflow: hidden;
          height: 168px !important;
          min-height: 168px !important;
          padding: 24px !important;
          justify-content: space-between !important;
          align-items: flex-start !important;
          flex-direction: column !important;
          gap: 18px !important;
          background: #ffffff !important;
          border: 0 !important;
          border-radius: var(--radius) !important;
          transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease !important;
        }

        .settlements-stat-card:hover {
          transform: translateY(-2px);
          border-color: color-mix(in srgb, var(--settle-brand) 24%, transparent) !important;
          box-shadow: var(--shadow-md) !important;
        }

        .settlements-stat-card .settlements-stat-icon {
          width: 48px !important;
          height: 48px !important;
          border-radius: var(--radius-sm) !important;
          background: var(--settle-brand-bg) !important;
          color: var(--settle-brand) !important;
          border: 1px solid color-mix(in srgb, var(--settle-brand) 20%, transparent);
          box-shadow: inset 0 1px 0 rgba(255,255,255,0.95);
        }

        .settlements-stat-card > div:last-child {
          min-width: 0;
          width: 100%;
          display: flex;
          flex-direction: column;
          gap: 4px;
          align-items: flex-start;
        }

        .settlements-stat-card--primary {
          background: var(--settle-brand-gradient) !important;
          border: 0 !important;
          box-shadow: 0 16px 36px color-mix(in srgb, var(--settle-brand) 24%, transparent) !important;
        }

        .settlements-stat-card--primary .settlements-stat-icon {
          background: rgba(255,255,255,0.16) !important;
          color: #ffffff !important;
          border-color: rgba(255,255,255,0.26) !important;
          box-shadow: inset 0 1px 0 rgba(255,255,255,0.22) !important;
        }

        .settlements-stat-card--primary .settlements-stat-label {
          color: rgba(255,255,255,0.78) !important;
        }

        .settlements-stat-card--primary .settlements-stat-value {
          color: #ffffff !important;
        }

        .settlements-stat-label {
          color: var(--text-secondary) !important;
          font-size: 13px !important;
          font-weight: 750 !important;
          line-height: 1.45 !important;
          min-height: auto;
          display: flex;
          align-items: center;
        }

        .settlements-stat-value {
          color: var(--text-primary) !important;
          font-size: 28px !important;
          font-weight: 900 !important;
          line-height: 1.18 !important;
          margin-top: 0 !important;
        }

        .settlements-stat-value--compact {
          font-size: 19px !important;
          max-width: 100% !important;
          white-space: normal !important;
          overflow: visible !important;
          text-overflow: clip !important;
        }

        .settlements-tabs {
          border: 0 !important;
          gap: 8px !important;
          background: rgba(255,255,255,0.68);
          border-radius: 8px;
          padding: 6px;
          width: fit-content;
          box-shadow: inset 0 0 0 1px var(--settle-line);
        }

        .settlements-tab {
          border: 0 !important;
          border-radius: 8px !important;
          padding: 10px 16px !important;
          color: var(--settle-muted) !important;
        }

        .settlements-tab[data-active="true"] {
          background: var(--settle-ink) !important;
          color: #ffffff !important;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.16);
        }

        .settlements-panel {
          overflow: hidden !important;
        }

        .settlements-panel-header {
          background: rgba(255,255,255,0.68) !important;
          padding: 18px 20px !important;
        }

        .settlements-table th {
          background: #f8fafc !important;
          color: #526179 !important;
          font-weight: 800 !important;
          white-space: nowrap;
        }

        .settlements-table td {
          vertical-align: middle;
        }

        .settlement-row:hover {
          background: color-mix(in srgb, var(--settle-brand) 4%, transparent);
        }

        .settlements-governorate-pill {
          background: var(--settle-brand-bg) !important;
          color: var(--settle-brand) !important;
          border: 1px solid color-mix(in srgb, var(--settle-brand) 14%, transparent);
        }

        .settlements-empty-state {
          min-height: 210px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 10px;
          color: var(--settle-muted);
          text-align: center;
        }

        .settlements-empty-state svg {
          color: #94a3b8;
        }

        .settlements-empty-state strong {
          color: var(--settle-ink);
          font-size: 16px;
          font-weight: 850;
        }

        .settlements-secondary-button {
          min-height: 36px !important;
          border-radius: 8px !important;
          border: 1px solid var(--settle-line) !important;
          background: #ffffff !important;
          color: var(--settle-ink) !important;
        }

        .settlements-detail-item {
          border-radius: 8px !important;
          background: rgba(248,250,252,0.74) !important;
          border: 1px solid var(--settle-line) !important;
        }

        .settlements-total-due {
          border-radius: 8px !important;
          background: var(--settle-brand-bg) !important;
          border: 1px solid color-mix(in srgb, var(--settle-brand) 20%, transparent) !important;
        }

        .settlements-total-due * {
          color: var(--settle-brand-dark) !important;
        }

        @media (max-width: 920px) {
          .settlements-header {
            flex-direction: column !important;
          }

          .settlements-page {
            padding: 16px !important;
          }

          .settlements-supervisor-grid {
            grid-template-columns: 1fr !important;
          }

          .settlements-tabs {
            width: 100%;
          }

          .settlements-tab {
            flex: 1;
          }

          .settlements-stats-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }
        }

        @media (max-width: 620px) {
          .settlements-stats-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
      {/* ─── Header ─── */}
      <div className="settlements-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 10 }}>
            تسوية عهد وأرباح المشرفين
          </h1>
          <p style={{ margin: '6px 0 0 0', color: '#64748b', fontSize: 13.5 }}>
            {isSuperAdmin
              ? 'مراقبة الكاش المتراكم بذمة مشرفي المحافظات، وإجراء كشوفات التسوية المادية وتصفير حسابتهم.'
              : 'متابعة عهدتك المالية الجارية، والاطلاع على أرشيف دفعاتك وتسوياتك السابقة المعمدة.'}
          </p>
        </div>

        {!isSuperAdmin && (
          <button
            className="settlements-primary-action"
            onClick={() => setShowCollectModal(true)}
            style={{
              padding: '10px 18px',
              background: 'var(--primary-gradient)',
              color: 'white',
              border: 'none',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: '0 4px 12px rgba(209,35,99,0.2)',
            }}
          >
            <StoreIcon size={18} />
            تسجيل كاش محصل من مطعم
          </button>
        )}

        {isSuperAdmin && (
          <div
            className="settlements-scope-card"
            style={{
              width: 360,
              background: '#ffffff',
              border: '1px solid var(--border)',
              borderRadius: 16,
              padding: 14,
              boxShadow: '0 14px 28px rgba(15, 23, 42, 0.04)',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 12, fontWeight: 800, color: 'var(--text-primary)' }}>
              <GlobeIcon size={17} style={{ color: 'var(--primary)' }} />
              نطاق العرض
            </label>
            <div style={{ position: 'relative' }}>
              <select
                className="settlements-scope-select"
                value={selectedGovernorateId}
                onChange={(e) => setSelectedGovernorateId(e.target.value)}
                style={{
                  width: '100%',
                  height: 40,
                  borderRadius: 12,
                  border: '1px solid var(--border)',
                  background: '#f8fefe',
                  color: '#0f172a',
                  fontFamily: 'Cairo',
                  fontSize: 13,
                  fontWeight: 800,
                  padding: '0 14px 0 38px',
                  outline: 'none',
                  appearance: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value="">كل المحافظات المفعلة</option>
                {governorates.map((gov) => (
                  <option key={gov.id} value={gov.id}>{gov.name}</option>
                ))}
              </select>
              <ChevronDownIcon
                size={18}
                style={{ position: 'absolute', left: 12, top: 12, color: 'var(--primary)', pointerEvents: 'none' }}
              />
            </div>
          </div>
        )}
      </div>

      {/* ─── Cards Grid ─── */}
      <div className="settlements-stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20, marginBottom: 28 }}>
        <div className="settlements-stat-card settlements-stat-card--primary" style={{ background: '#ffffff', padding: 20, borderRadius: 16, border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="settlements-stat-icon" style={{ width: 48, height: 48, borderRadius: 'var(--radius-sm)', background: 'var(--primary-bg)', display: 'flex', alignItems: 'center', color: 'var(--primary)', flexShrink: 0, justifyContent: 'center' }}>
            <DollarSignIcon size={24} />
          </div>
          <div>
            <div className="settlements-stat-value" style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>{stats.totalDue.toLocaleString()} د.ع</div>
            <div className="settlements-stat-label" style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>إجمالي الكاش المستحق بذمة المشرف</div>
          </div>
        </div>

        <div className="settlements-stat-card" style={{ background: '#ffffff', padding: 20, borderRadius: 16, border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="settlements-stat-icon" style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(16,185,129,0.08)', display: 'flex', alignItems: 'center', color: '#10b981', flexShrink: 0, justifyContent: 'center' }}>
            <WalletIcon size={24} />
          </div>
          <div>
            <div className="settlements-stat-value" style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>{stats.totalPaid.toLocaleString()} د.ع</div>
            <div className="settlements-stat-label" style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>إجمالي التسويات المدفوعة تاريخياً</div>
          </div>
        </div>

        <div className="settlements-stat-card" style={{ background: '#ffffff', padding: 20, borderRadius: 16, border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="settlements-stat-icon" style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(59,130,246,0.08)', display: 'flex', alignItems: 'center', color: '#3b82f6', flexShrink: 0, justifyContent: 'center' }}>
            <UsersIcon size={24} />
          </div>
          <div>
            <div className="settlements-stat-value" style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {isSuperAdmin ? `${stats.activeSups} ذمة مفتوحة` : (stats.totalDue > 0 ? 'بذمتك مستحقات' : 'حسابك مصفّر')}
            </div>
            <div className="settlements-stat-label" style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>{isSuperAdmin ? 'عدد المشرفين الماليين' : 'حالة العهدة الجارية'}</div>
          </div>
        </div>

        <div className="settlements-stat-card" style={{ background: '#ffffff', padding: 20, borderRadius: 16, border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="settlements-stat-icon" style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(245,158,11,0.08)', display: 'flex', alignItems: 'center', color: '#f59e0b', flexShrink: 0, justifyContent: 'center' }}>
            <ClipboardIcon size={24} />
          </div>
          <div>
            <div className="settlements-stat-value settlements-stat-value--compact" style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginTop: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 180 }} title={stats.lastSettlement}>
              {stats.lastSettlement}
            </div>
            <div className="settlements-stat-label" style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>آخر تسوية مادية معمدة</div>
          </div>
        </div>
      </div>

      {/* ─── Navigation Tabs ─── */}
      <div className="settlements-tabs" style={{ display: 'flex', borderBottom: '2px solid #e2e8f0', gap: 24, marginBottom: 20 }}>
        <button
          className="settlements-tab"
          data-active={activeTab === 'balances'}
          onClick={() => setActiveTab('balances')}
          style={{
            padding: '12px 4px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'balances' ? '3px solid var(--primary)' : '3px solid transparent',
            color: activeTab === 'balances' ? 'var(--primary)' : '#64748b',
            fontWeight: activeTab === 'balances' ? 800 : 600,
            fontSize: 14,
            cursor: 'pointer',
            transition: 'all 0.15s',
          }}
        >
          {isSuperAdmin ? 'كشف ذمم حسابات المشرفين' : 'الحساب الجاري وتفاصيل عهدتي'}
        </button>
        <button
          className="settlements-tab"
          data-active={activeTab === 'archive'}
          onClick={() => setActiveTab('archive')}
          style={{
            padding: '12px 4px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'archive' ? '3px solid var(--primary)' : '3px solid transparent',
            color: activeTab === 'archive' ? 'var(--primary)' : '#64748b',
            fontWeight: activeTab === 'archive' ? 800 : 600,
            fontSize: 14,
            cursor: 'pointer',
            transition: 'all 0.15s',
          }}
        >
          {isSuperAdmin ? 'أرشيف كشوفات التسويات' : 'أرشيف مدفوعاتي وتسوياتي السابقة'}
        </button>
      </div>

      {/* ─── TAB Content ─── */}
      {activeTab === 'balances' ? (
        <>
          {isSuperAdmin ? (
            /* ============ عرض السوبر أدمن: قائمة المشرفين ============ */
            <div className="settlements-panel" style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
              <div className="settlements-panel-header" style={{ padding: 16, borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a' }}>حسابات الكاش بذمة المشرفين حالياً</h3>
                <div style={{ position: 'relative', width: 280 }}>
                  <input
                    className="settlements-search-input"
                    type="text"
                    placeholder="البحث باسم المشرف أو المحافظة..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px 8px 36px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: 12.5,
                      fontFamily: 'Cairo',
                      outline: 'none',
                    }}
                  />
                  <span style={{ position: 'absolute', left: 10, top: 9, color: '#94a3b8' }}><SearchIcon size={16} /></span>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="settlements-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>اسم المشرف</th>
                      <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>المحافظة</th>
                      <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>رقم الهاتف</th>
                      <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>إجمالي عهدة الكاش الجارية</th>
                      <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>تفاصيل العمليات الجارية</th>
                      <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>آخر تسوية</th>
                      <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569', textAlign: 'center' }}>الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSupervisors.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: 0, textAlign: 'center', color: '#94a3b8', fontSize: 13.5 }}>
                          <div className="settlements-empty-state">
                            <FileTextIcon size={34} />
                            <strong>
                              {searchQuery.trim()
                                ? 'لا توجد ذمم مفتوحة تطابق البحث الحالي'
                                : `لا توجد ذمم مالية مفتوحة في ${selectedGovernorateName}`}
                            </strong>
                            <span>
                              التسويات المكتملة محفوظة في الأرشيف، والحساب الحالي يعرض الدين المتبقي فقط.
                            </span>
                            {governorateFilteredHistory.length > 0 && (
                              <button
                                type="button"
                                className="settlements-secondary-button"
                                onClick={() => setActiveTab('archive')}
                                style={{
                                  padding: '8px 16px',
                                  fontFamily: 'Cairo',
                                  fontSize: 12.5,
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                }}
                              >
                                عرض أرشيف التسويات
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredSupervisors.map((s) => (
                        <tr key={s.supervisorId} className="settlement-row" style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s' }}>
                          <td style={{ padding: '14px 16px', fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>{s.supervisorName}</td>
                          <td style={{ padding: '14px 16px', fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>
                            <span className="settlements-governorate-pill" style={{ padding: '4px 10px', background: 'var(--primary-bg)', color: 'var(--primary)', borderRadius: 8, fontSize: 12 }}>{s.governorateName}</span>
                          </td>
                          <td style={{ padding: '14px 16px', fontSize: 13, color: '#475569' }}>{s.supervisorPhone}</td>
                          <td style={{ padding: '14px 16px', fontSize: 14, fontWeight: 800, color: 'var(--primary)' }}>{s.collectedCash.toLocaleString()} د.ع</td>
                          <td style={{ padding: '14px 16px', fontSize: 12.5, color: '#64748b', lineHeight: 1.6 }}>
                            <div>كروت مستخدمة/مباعة: <strong>{s.breakdown.cardSalesVolume.toLocaleString()} د.ع</strong></div>
                            <div>مكافآت غير محتسبة: <strong>{s.breakdown.manualRechargeVolume.toLocaleString()} د.ع</strong></div>
                            <div>رسوم تفعيل واشتراكات: <strong>{s.breakdown.restaurantFeesVolume.toLocaleString()} د.ع</strong></div>
                            {!!s.breakdown.carriedDebt && (
                              <div>دين مرحل: <strong>{s.breakdown.carriedDebt.toLocaleString()} د.ع</strong></div>
                            )}
                          </td>
                          <td style={{ padding: '14px 16px', fontSize: 12.5, color: '#64748b' }}>
                            {s.lastSettledAt ? new Date(s.lastSettledAt).toLocaleDateString('ar-IQ') : 'لم تُحسب سابقاً'}
                          </td>
                          <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                            <button
                              className="settlements-action-button"
                              onClick={() => handleOpenSettle(s)}
                              disabled={s.collectedCash === 0}
                              style={{
                                padding: '6px 14px',
                                background: s.collectedCash === 0 ? '#f1f5f9' : 'var(--primary-gradient)',
                                color: s.collectedCash === 0 ? '#94a3b8' : 'white',
                                border: 'none',
                                borderRadius: 6,
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: s.collectedCash === 0 ? 'not-allowed' : 'pointer',
                                transition: 'all 0.15s',
                              }}
                            >
                              إجراء تسوية ومحاسبة
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* ============ عرض المشرف: تفاصيل حسابه الخاص ============ */
            Number(myBalance?.collectedCash || 0) <= 0 ? (
              <div className="settlements-panel settlements-empty-state" style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 32 }}>
                <FileTextIcon size={38} />
                <strong>حسابك الحالي مصفّر</strong>
                <span>لا توجد عهدة مالية مفتوحة الآن. كل التسويات السابقة محفوظة في الأرشيف.</span>
                {history.length > 0 && (
                  <button
                    type="button"
                    className="settlements-secondary-button"
                    onClick={() => setActiveTab('archive')}
                    style={{ padding: '8px 16px', fontFamily: 'Cairo', fontSize: 12.5, fontWeight: 800, cursor: 'pointer' }}
                  >
                    عرض أرشيف تسوياتي
                  </button>
                )}
              </div>
            ) : (
            <div className="settlements-supervisor-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 24 }}>
              {/* تفاصيل العمليات الجارية */}
              <div className="settlements-panel" style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24 }}>
                <h3 style={{ margin: '0 0 20px 0', fontSize: 16, fontWeight: 800, color: '#0f172a' }}>تفاصيل العمليات النقدية المتراكمة بالدورة الحالية</h3>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="settlements-detail-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#334155' }}>مبيعات كروت الشحن المستخدمة</h4>
                      <p style={{ margin: '4px 0 0 0', fontSize: 12, color: '#64748b' }}>إجمالي قيمة الأكواد التي تم استخدامها فعلياً فقط، بدون احتساب الكروت المتاحة أو غير المباعة</p>
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{myBalance?.breakdown.cardSalesVolume.toLocaleString()} د.ع</div>
                  </div>

                  <div className="settlements-detail-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#334155' }}>مكافآت السائقين</h4>
                      <p style={{ margin: '4px 0 0 0', fontSize: 12, color: '#64748b' }}>مكافآت ممنوحة للسائقين، ولا تدخل ضمن أرباح المنصة أو مبلغ التسوية</p>
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{myBalance?.breakdown.manualRechargeVolume.toLocaleString()} د.ع</div>
                  </div>

                  <div className="settlements-detail-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#334155' }}>رسوم تفعيل واشتراكات المطاعم</h4>
                      <p style={{ margin: '4px 0 0 0', fontSize: 12, color: '#64748b' }}>رسوم التفعيل والاشتراكات المسجلة للمطاعم</p>
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{myBalance?.breakdown.restaurantFeesVolume.toLocaleString()} د.ع</div>
                  </div>

                  <div className="settlements-total-due" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px', background: '#fffbeb', borderRadius: 12, border: '1px solid #fde68a', marginTop: 12 }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#b45309' }}>مجموع العهدة المالية المطلوبة بذمتك حالياً</h4>
                      <p style={{ margin: '4px 0 0 0', fontSize: 12, color: '#b45309', opacity: 0.8 }}>هذا المبلغ يمثل إجمالي الكاش الواجب تسليمه للمدير العام للتصفير</p>
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: '#b45309' }}>{myBalance?.collectedCash.toLocaleString()} د.ع</div>
                  </div>
                </div>
              </div>

              {/* بطاقة الحساب والمعلومات الجانبية */}
              <div className="settlements-side-card" style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 20, height: 'fit-content' }}>
                <h4 style={{ margin: '0 0 16px 0', fontSize: 14, fontWeight: 800, color: '#0f172a' }}>معلومات عهدة المشرف</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13, color: '#475569' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>المحافظة المسؤول عنها:</span>
                    <strong style={{ color: '#0f172a' }}>{myBalance?.governorateName}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>تاريخ آخر تسوية:</span>
                    <strong style={{ color: '#0f172a' }}>
                      {myBalance?.lastSettledAt ? new Date(myBalance.lastSettledAt).toLocaleDateString('ar-IQ') : 'لا يوجد'}
                    </strong>
                  </div>
                  <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12, marginTop: 4, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#eab308' }}>
                      <InfoIcon size={16} />
                      <strong style={{ fontSize: 12.5 }}>إرشاد مالي هام:</strong>
                    </div>
                    <p style={{ margin: 0, fontSize: 11.5, color: '#64748b', lineHeight: 1.5 }}>
                      الرجاء مراجعة تفاصيل الكروت المستخدمة والشحنات بدقة وتطابقها مع الكاش المتواجد معك قبل تسليمه للسوبر أدمن. يتم تصفير هذه العهدة فور تسديدك للمبلغ وإطلاق كشف تسوية جديد.
                    </p>
                  </div>
                </div>
              </div>
            </div>
            )
          )}
        </>
      ) : (
        /* ============ أرشيف كشوفات التسويات المكتملة (عرض السوبر أدمن والمشرف) ============ */
        <div className="settlements-panel" style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
          <div className="settlements-panel-header" style={{ padding: 16, borderBottom: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a' }}>سجلات المحاسبة وتصفية الحسابات السابقة</h3>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="settlements-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>رقم الكشف</th>
                  <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>التاريخ</th>
                  {isSuperAdmin && <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>المشرف</th>}
                  <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>المحافظة</th>
                  <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>الكاش المطلوب</th>
                  <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>المسدد فعلياً</th>
                  <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>الدين المرحل</th>
                  <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>المستلم</th>
                  <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569' }}>الملاحظات</th>
                  <th style={{ padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#475569', textAlign: 'center' }}>الطباعة</th>
                </tr>
              </thead>
              <tbody>
                {governorateFilteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 10 : 9} style={{ padding: 0, textAlign: 'center', color: '#94a3b8', fontSize: 13.5 }}>
                      <div className="settlements-empty-state">
                        <FileTextIcon size={34} />
                        <strong>لا توجد كشوفات مؤرشفة بعد</strong>
                        <span>عند اعتماد أي تسوية ستظهر هنا مع رقم الكشف والتاريخ والمبالغ.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  governorateFilteredHistory.map((h) => (
                    <tr key={h.id} className="settlement-row" style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s' }}>
                      <td style={{ padding: '14px 16px', fontSize: 13, fontWeight: 800, color: '#0f172a' }}>{h.settlementNumber}</td>
                      <td style={{ padding: '14px 16px', fontSize: 13, color: '#475569' }}>{new Date(h.createdAt).toLocaleDateString('ar-IQ')}</td>
                      {isSuperAdmin && <td style={{ padding: '14px 16px', fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>{h.admin?.name}</td>}
                      <td style={{ padding: '14px 16px', fontSize: 13, color: '#475569' }}>{h.governorate?.name}</td>
                      <td style={{ padding: '14px 16px', fontSize: 13.5, fontWeight: 600, color: '#475569' }}>{Number(h.amountDue).toLocaleString()} د.ع</td>
                      <td style={{ padding: '14px 16px', fontSize: 13.5, fontWeight: 700, color: '#10b981' }}>{Number(h.amountPaid).toLocaleString()} د.ع</td>
                      <td style={{ padding: '14px 16px', fontSize: 13.5, fontWeight: 600, color: '#b45309' }}>{Number(h.debtCarriedForward).toLocaleString()} د.ع</td>
                      <td style={{ padding: '14px 16px', fontSize: 13, color: '#475569' }}>{h.superAdmin?.name}</td>
                      <td style={{ padding: '14px 16px', fontSize: 12.5, color: '#64748b', maxWidth: 160, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={h.notes || ''}>
                        {h.notes || '—'}
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                        <button
                          className="settlements-secondary-button"
                          onClick={() => handlePrintSettlement(h)}
                          style={{
                            padding: '6px 12px',
                            background: '#f8fafc',
                            color: '#0f172a',
                            border: '1px solid #cbd5e1',
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            transition: 'all 0.15s',
                          }}
                          onMouseEnter={e => (e.currentTarget.style.background = '#f1f5f9')}
                          onMouseLeave={e => (e.currentTarget.style.background = '#f8fafc')}
                        >
                          <PrinterIcon size={14} />
                          تنزيل / طباعة
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============ MODAL: إجراء تسوية (للسوبر أدمن) ============ */}
      {showSettleModal && selectedSupervisor && (
        <div style={{ position: 'fixed', top: 0, right: 0, bottom: 0, left: 0, background: 'rgba(15,23,42,0.4)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
          <form className="settlements-modal-card" onSubmit={handleConfirmSettle} style={{ background: '#ffffff', width: '100%', maxWidth: 500, borderRadius: 20, boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
            <div className="settlements-panel-header" style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="settlements-modal-icon" style={{ width: 32, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  <ClipboardIcon size={18} style={{ color: 'var(--primary)' }} />
                </span>
                إجراء تسوية مالية مع المشرف
              </h3>
              <button type="button" onClick={() => setShowSettleModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', display: 'flex', alignItems: 'center' }} aria-label="إغلاق">
                <XCircleIcon size={22} />
              </button>
            </div>
            
            <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>المشرف والمحافظة</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
                  {selectedSupervisor.supervisorName} ({selectedSupervisor.governorateName})
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, padding: 12, background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: '#64748b' }}>كروت مستخدمة</div>
                  <strong style={{ fontSize: 12.5, color: '#0f172a' }}>{selectedSupervisor.breakdown.cardSalesVolume.toLocaleString()}</strong>
                </div>
                <div style={{ textAlign: 'center', borderRight: '1px solid #cbd5e1', borderLeft: '1px solid #cbd5e1' }}>
                  <div style={{ fontSize: 11, color: '#64748b' }}>مكافآت غير محتسبة</div>
                  <strong style={{ fontSize: 12.5, color: '#0f172a' }}>{selectedSupervisor.breakdown.manualRechargeVolume.toLocaleString()}</strong>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: '#64748b' }}>رسوم واشتراكات</div>
                  <strong style={{ fontSize: 12.5, color: '#0f172a' }}>{selectedSupervisor.breakdown.restaurantFeesVolume.toLocaleString()}</strong>
                </div>
              </div>

              <div style={{ padding: 14, background: '#fffbeb', borderRadius: 10, border: '1px solid #fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#b45309' }}>إجمالي الكاش المستحق الجاري:</span>
                <strong style={{ fontSize: 16, fontWeight: 800, color: '#b45309' }}>{selectedSupervisor.collectedCash.toLocaleString()} د.ع</strong>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>الكاش المدفوع والمستلم فعلياً (د.ع)</label>
                <input
                  type="number"
                  className="form-input"
                  required
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, outline: 'none', fontFamily: 'Cairo', fontSize: 14, marginTop: 6 }}
                />
                <p style={{ margin: '4px 0 0 0', fontSize: 11.5, color: '#94a3b8' }}>
                  إذا كان الدفع جزئياً، سيتم ترحيل الدين المتبقي بقيمة: <strong style={{ color: '#b45309' }}>{(selectedSupervisor.collectedCash - Number(amountPaid || 0)).toLocaleString()} د.ع</strong>
                </p>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>ملاحظات التسوية والكشف</label>
                <textarea
                  className="form-input"
                  rows={2}
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  placeholder="ملاحظات حول الدفعة، الاستلام، المديونية..."
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, outline: 'none', fontFamily: 'Cairo', fontSize: 13, marginTop: 6, resize: 'none' }}
                />
              </div>
            </div>

            <div style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: 12, background: '#f8fafc' }}>
              <button type="button" className="settlements-secondary-button" onClick={() => setShowSettleModal(false)} style={{ padding: '8px 16px', background: '#e2e8f0', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: '#475569' }}>إلغاء</button>
              <button
                className="settlements-submit-button"
                type="submit"
                disabled={submitting}
                style={{
                  padding: '8px 24px',
                  background: 'var(--primary-gradient)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                }}
              >
                {submitting ? 'جاري الحفظ...' : 'تأكيد وحفظ الكشف'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============ MODAL: تسجيل تحصيل كاش مطعم (للمشرف) ============ */}
      {showCollectModal && (
        <div style={{ position: 'fixed', top: 0, right: 0, bottom: 0, left: 0, background: 'rgba(15,23,42,0.4)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
          <form className="settlements-modal-card" onSubmit={handleConfirmCollect} style={{ background: '#ffffff', width: '100%', maxWidth: 460, borderRadius: 20, boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
            <div className="settlements-panel-header" style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="settlements-modal-icon" style={{ width: 32, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  <StoreIcon size={18} style={{ color: 'var(--primary)' }} />
                </span>
                تسجيل كاش محصل من مطعم
              </h3>
              <button type="button" onClick={() => setShowCollectModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', display: 'flex', alignItems: 'center' }} aria-label="إغلاق">
                <XCircleIcon size={22} />
              </button>
            </div>

            <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>المطعم المعني</label>
                <select
                  required
                  value={selectedRestaurantId}
                  onChange={(e) => setSelectedRestaurantId(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, outline: 'none', fontFamily: 'Cairo', fontSize: 13.5, marginTop: 6 }}
                >
                  <option value="">-- اختر المطعم من القائمة --</option>
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>{r.name} ({r.phone})</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>المبلغ المالي المحصل نقداً (د.ع)</label>
                <input
                  type="number"
                  className="form-input"
                  required
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  placeholder="مثال: 50000"
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, outline: 'none', fontFamily: 'Cairo', fontSize: 14, marginTop: 6 }}
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>ملاحظات التحصيل (اختياري)</label>
                <textarea
                  className="form-input"
                  rows={2}
                  value={collectNotes}
                  onChange={(e) => setCollectNotes(e.target.value)}
                  placeholder="مثال: عمولات توصيل الأسبوع الماضي أو رسوم اشتراك شهر أكتوبر..."
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, outline: 'none', fontFamily: 'Cairo', fontSize: 13, marginTop: 6, resize: 'none' }}
                />
              </div>
            </div>

            <div style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: 12, background: '#f8fafc' }}>
              <button type="button" className="settlements-secondary-button" onClick={() => setShowCollectModal(false)} style={{ padding: '8px 16px', background: '#e2e8f0', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: '#475569' }}>إلغاء</button>
              <button
                className="settlements-submit-button"
                type="submit"
                disabled={submitting}
                style={{
                  padding: '8px 24px',
                  background: 'var(--primary-gradient)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                }}
              >
                {submitting ? 'جاري التسجيل...' : 'تسجيل وتراكم الكاش'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
