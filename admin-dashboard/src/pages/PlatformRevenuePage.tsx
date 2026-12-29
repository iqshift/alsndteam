import React, { useState, useEffect, useMemo } from 'react';
import { reportsAPI } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import {
  DollarSignIcon,
  WalletIcon,
  StoreIcon,
  TruckIcon,
  ClockIcon,
  PrinterIcon,
  UserIcon,
  MapPinIcon,
  TicketIcon,
  SearchIcon,
  FileTextIcon,
  XCircleIcon,
} from '../components/common/Icons';
import { getMediaUrl } from '../utils/formatters';

interface SummaryData {
  totalRevenue: number;
  revenueStartAt?: string | null;
  rechargeCodesRevenue: number;
  restaurantCommissions: number;
  driverDeductions: number;
  netDeductionsInfo: number;
  subscriptionRevenue: number;
  totalSubscriptionsCount: number;
  totalRechargeCodesCount: number;
  usedRechargeCodesCount: number;
  totalDeliveredOrdersCount: number;
}

interface RechargeLog {
  id: string;
  type: 'recharge_code';
  amount: number;
  code: string;
  isUsed: boolean;
  createdByEmployee: { id: string; name: string };
  usedByDriver: { id: string; name: string; phone: string } | null;
  createdAt: string;
  usedAt: string | null;
}

interface OrderLog {
  id: string;
  type: 'order' | 'driver_deduction';
  orderNumber: number | null;
  driver: { id: string; name: string; phone: string } | null;
  restaurantName: string;
  zoneName: string;
  restaurantCommission: number;
  driverDeduction: number;
  totalOrderRevenue: number;
  createdAt: string;
}

interface SubscriptionLog {
  id: string;
  type: 'subscription';
  amount: number;
  restaurantName: string;
  restaurantPhone: string;
  expiresAt: string;
  notes?: string;
  createdAt: string;
}

export default function PlatformRevenuePage() {
  const { activeGovernorateId } = useAuth();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<SummaryData>({
    totalRevenue: 0,
    rechargeCodesRevenue: 0,
    restaurantCommissions: 0,
    driverDeductions: 0,
    netDeductionsInfo: 0,
    subscriptionRevenue: 0,
    totalSubscriptionsCount: 0,
    totalRechargeCodesCount: 0,
    usedRechargeCodesCount: 0,
    totalDeliveredOrdersCount: 0,
  });

  const [rechargeLogs, setRechargeLogs] = useState<RechargeLog[]>([]);
  const [orderLogs, setOrderLogs] = useState<OrderLog[]>([]);
  const [subscriptionLogs, setSubscriptionLogs] = useState<SubscriptionLog[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [previewContractUrl, setPreviewContractUrl] = useState<string | null>(null);

  const [dateRange, setDateRange] = useState<'all' | 'today' | 'week' | 'month' | 'custom'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Active Card Filter ('all' | 'recharge' | 'subscription')
  const [activeCard, setActiveCard] = useState<'all' | 'recharge' | 'subscription'>('all');

  useEffect(() => {
    loadRevenueData();
  }, [dateRange, fromDate, toDate, activeGovernorateId]);

  const loadRevenueData = async () => {
    setLoading(true);
    try {
      let params: { from?: string; to?: string; governorateId?: string } = {};

      if (activeGovernorateId && activeGovernorateId !== 'all') {
        params.governorateId = activeGovernorateId;
      }

      if (dateRange === 'today') {
        const todayStr = new Date().toISOString().split('T')[0];
        params.from = todayStr;
        params.to = todayStr;
      } else if (dateRange === 'week') {
        const now = new Date();
        const weekAgo = new Date(now.setDate(now.getDate() - 7)).toISOString().split('T')[0];
        const todayStr = new Date().toISOString().split('T')[0];
        params.from = weekAgo;
        params.to = todayStr;
      } else if (dateRange === 'month') {
        const now = new Date();
        const monthAgo = new Date(now.setMonth(now.getMonth() - 1)).toISOString().split('T')[0];
        const todayStr = new Date().toISOString().split('T')[0];
        params.from = monthAgo;
        params.to = todayStr;
      } else if (dateRange === 'custom' && fromDate && toDate) {
        params.from = fromDate;
        params.to = toDate;
      }

      const { data } = await reportsAPI.getPlatformRevenue(params);
      if (data && data.summary) {
        setSummary(data.summary);
        setRechargeLogs(data.rechargeLogs || []);
        setSubscriptionLogs(data.subscriptionLogs || []);
      }
    } catch (err) {
      console.error('Failed to load platform revenue:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    const escapeHtml = (value: unknown) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

    const formatCurrency = (value: number | undefined | null) =>
      `${Number(value || 0).toLocaleString('en-US')} د.ع`;

    const formatDateTime = (value: string | null | undefined) => {
      if (!value) return '-';
      return new Date(value).toLocaleString('ar-IQ', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    };

    const reportRangeLabel = (() => {
      if (dateRange === 'today') return 'اليوم';
      if (dateRange === 'week') return 'آخر 7 أيام';
      if (dateRange === 'month') return 'آخر شهر';
      if (dateRange === 'custom') {
        return fromDate && toDate ? `من ${fromDate} إلى ${toDate}` : 'تاريخ مخصص';
      }
      return 'كل الفترات';
    })();

    const filterLabel = (() => {
      if (activeCard === 'recharge') return 'مبيعات كروت الشحن';
      if (activeCard === 'subscription') return 'اشتراكات ورسوم تفعيل المطاعم';
      return 'كل إيرادات المنصة';
    })();

    const tableRowsHTML = filteredLogs.length
      ? filteredLogs
          .map((item) => {
            if (item.type === 'recharge_code') {
              const rechargeItem = item as RechargeLog;
              return `
                <tr>
                  <td>كرت شحن</td>
                  <td>${escapeHtml(rechargeItem.createdByEmployee?.name || 'الأدمن الرئيسي')}</td>
                  <td>
                    <strong>${escapeHtml(rechargeItem.code)}</strong>
                    <div class="muted">${rechargeItem.isUsed ? 'تم شحن الكرت' : 'لم يشحن بعد'}</div>
                  </td>
                  <td>
                    ${escapeHtml(rechargeItem.usedByDriver?.name || '-')}
                    <div class="muted ltr">${escapeHtml(rechargeItem.usedByDriver?.phone || '')}</div>
                  </td>
                  <td class="amount">${formatCurrency(rechargeItem.amount)}</td>
                  <td>${formatDateTime(rechargeItem.createdAt)}</td>
                </tr>
              `;
            }

            const subItem = item as SubscriptionLog & {
              planType?: string;
              adminName?: string;
              businessType?: string;
            };
            const isSub = subItem.planType === 'subscription';
            const expiresAt = subItem.expiresAt
              ? new Date(subItem.expiresAt).toLocaleDateString('ar-IQ')
              : 'دائم';

            return `
              <tr>
                <td>${isSub ? 'اشتراك شهري' : 'عمولة + تفعيل'}</td>
                <td>${escapeHtml(subItem.adminName || 'الأدمن')}</td>
                <td>
                  <strong>${escapeHtml(subItem.restaurantName || '-')}</strong>
                  <div class="muted ltr">${escapeHtml(subItem.restaurantPhone || '')}</div>
                </td>
                <td>
                  ${isSub ? `ينتهي في: ${escapeHtml(expiresAt)}` : 'خطة عمولة دائمة'}
                  ${subItem.businessType ? `<div class="muted">${escapeHtml(subItem.businessType)}</div>` : ''}
                  ${subItem.notes ? `<div class="muted">${escapeHtml(subItem.notes)}</div>` : ''}
                </td>
                <td class="amount">${formatCurrency(subItem.amount)}</td>
                <td>${formatDateTime(subItem.createdAt)}</td>
              </tr>
            `;
          })
          .join('')
      : `
          <tr>
            <td colspan="6" class="empty-state">لا توجد سجلات إيرادات مطابقة للفلاتر الحالية</td>
          </tr>
        `;

    const now = new Date();
    const logoUrl = `${window.location.origin}/zone-logo.png`;
    const watermarkUrl = `${window.location.origin}/watermark.png`;
    const htmlContent = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>تقرير أرباح المنصة</title>
        <style>
          @page {
            size: A4 landscape;
            margin: 12mm;
          }

          * {
            box-sizing: border-box;
          }

          body {
            margin: 0;
            background:
              linear-gradient(135deg, rgba(0, 171, 169, 0.055), rgba(255, 255, 255, 0) 36%),
              #ffffff;
            color: #0f172a;
            font-family: Cairo, Tahoma, Arial, sans-serif;
            line-height: 1.5;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .report {
            position: relative;
            width: 100%;
            padding: 0;
          }

          .report::after {
            content: "";
            position: fixed;
            left: 18mm;
            bottom: 14mm;
            width: 180px;
            height: 180px;
            background: url("${watermarkUrl}") center / contain no-repeat;
            opacity: 0.055;
            pointer-events: none;
          }

          .brand-strip {
            height: 8px;
            margin-bottom: 18px;
            border-radius: 999px;
            background: linear-gradient(90deg, #00aaa8 0%, #5c73ff 58%, #111827 100%);
          }

          .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 24px;
            padding: 0 0 18px;
            margin-bottom: 18px;
            border-bottom: 2px solid #e2e8f0;
          }

          .brand {
            display: flex;
            align-items: center;
            gap: 12px;
          }

          .logo-frame {
            width: 62px;
            height: 62px;
            border-radius: 18px;
            background: #00aaa8;
            box-shadow: 0 12px 28px rgba(0, 170, 168, 0.18);
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            border: 1px solid rgba(0, 170, 168, 0.25);
          }

          .logo-frame img {
            width: 100%;
            height: 100%;
            object-fit: contain;
          }

          .brand-name {
            font-size: 16px;
            font-weight: 900;
            color: #0f172a;
            margin-bottom: 2px;
          }

          .brand-caption {
            font-size: 10.5px;
            color: #64748b;
            font-weight: 800;
          }

          .title {
            font-size: 25px;
            font-weight: 900;
            margin: 0 0 6px;
            color: #0f172a;
          }

          .subtitle {
            display: inline-flex;
            gap: 8px;
            align-items: center;
            flex-wrap: wrap;
            font-size: 11px;
            color: #64748b;
            font-weight: 700;
          }

          .pill {
            display: inline-flex;
            align-items: center;
            border: 1px solid #bfecea;
            background: #e8fbfa;
            color: #007b79;
            border-radius: 999px;
            padding: 4px 10px;
            font-size: 10.5px;
            font-weight: 900;
          }

          .meta {
            min-width: 220px;
            text-align: left;
            color: #334155;
            font-size: 10.5px;
            font-weight: 700;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            padding: 10px 12px;
          }

          .summary-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 12px;
            margin-bottom: 18px;
          }

          .summary-card {
            border: 1px solid #dbe3ef;
            border-radius: 14px;
            padding: 15px;
            background: #f8fafc;
            position: relative;
            overflow: hidden;
          }

          .summary-card.primary {
            background: linear-gradient(135deg, #00aaa8 0%, #5c73ff 100%);
            border-color: #00aaa8;
            color: #ffffff;
          }

          .summary-card::before {
            content: "";
            position: absolute;
            inset-inline-start: 0;
            top: 0;
            bottom: 0;
            width: 5px;
            background: #00aaa8;
          }

          .summary-card.primary::before {
            background: rgba(255, 255, 255, 0.48);
          }

          .summary-label {
            font-size: 11px;
            color: #64748b;
            font-weight: 800;
            margin-bottom: 6px;
          }

          .summary-card.primary .summary-label,
          .summary-card.primary .summary-value {
            color: #ffffff;
          }

          .summary-value {
            font-size: 20px;
            color: #0f172a;
            font-weight: 900;
          }

          .section-title {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin: 8px 0 10px;
            font-size: 14px;
            font-weight: 900;
            color: #0f172a;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
            border: 1px solid #cbd5e1;
            background: #ffffff;
            border-radius: 12px;
            overflow: hidden;
          }

          th,
          td {
            border: 1px solid #e2e8f0;
            padding: 9px 10px;
            text-align: right;
            vertical-align: top;
            font-size: 10.5px;
            word-break: break-word;
          }

          th {
            background: #f1f7f7;
            color: #0f3f46;
            font-size: 10.5px;
            font-weight: 900;
          }

          tbody tr:nth-child(even) {
            background: #fbfefe;
          }

          .amount {
            direction: ltr;
            text-align: right;
            color: #008f8d;
            font-weight: 900;
            white-space: nowrap;
          }

          .muted {
            margin-top: 2px;
            color: #64748b;
            font-size: 9.5px;
            font-weight: 700;
          }

          .ltr {
            direction: ltr;
            unicode-bidi: embed;
          }

          .empty-state {
            padding: 32px;
            text-align: center;
            color: #64748b;
            font-size: 13px;
            font-weight: 800;
          }

          .footer {
            margin-top: 18px;
            padding-top: 10px;
            border-top: 1px dashed #cbd5e1;
            color: #64748b;
            display: flex;
            justify-content: space-between;
            gap: 16px;
            font-size: 10px;
            font-weight: 700;
          }
        </style>
      </head>
      <body>
        <main class="report">
          <div class="brand-strip"></div>
          <header class="header">
            <div class="brand">
              <div class="logo-frame">
                <img src="${logoUrl}" alt="زون دليفري">
              </div>
              <div>
                <div class="brand-name">زون دليفري</div>
                <div class="brand-caption">لوحة التحكم المالية</div>
              </div>
            </div>

            <div style="text-align: center;">
              <h1 class="title">تقرير أرباح المنصة</h1>
              <div class="subtitle">
                <span class="pill">الفترة: ${escapeHtml(reportRangeLabel)}</span>
                <span class="pill">النوع: ${escapeHtml(filterLabel)}</span>
                <span class="pill">عدد السجلات: ${filteredLogs.length}</span>
              </div>
            </div>

            <div class="meta">
              <div>تاريخ الطباعة: ${now.toLocaleDateString('ar-IQ')}</div>
              <div>وقت الطباعة: ${now.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}</div>
            </div>
          </header>

          <section class="summary-grid">
            <div class="summary-card primary">
              <div class="summary-label">إجمالي أرباح المنصة</div>
              <div class="summary-value">${formatCurrency(summary.totalRevenue)}</div>
            </div>
            <div class="summary-card">
              <div class="summary-label">اشتراكات ورسوم تفعيل المطاعم</div>
              <div class="summary-value">${formatCurrency(summary.subscriptionRevenue)}</div>
            </div>
            <div class="summary-card">
              <div class="summary-label">مبيعات كروت الشحن</div>
              <div class="summary-value">${formatCurrency(summary.rechargeCodesRevenue)}</div>
            </div>
          </section>

          <div class="section-title">
            <span>تفاصيل الإيرادات</span>
            <span>${escapeHtml(filterLabel)}</span>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 13%;">نوع الإيراد</th>
                <th style="width: 16%;">الجهة المنشئة</th>
                <th style="width: 25%;">المطعم / الكرت</th>
                <th style="width: 20%;">تفاصيل المستفيد</th>
                <th style="width: 13%;">مبلغ الإيراد</th>
                <th style="width: 13%;">التاريخ والوقت</th>
              </tr>
            </thead>
            <tbody>${tableRowsHTML}</tbody>
          </table>

          <div class="footer">
            <span>تم إنشاء هذا التقرير من لوحة تحكم زون دليفري.</span>
            <span>teamsanad.com</span>
          </div>
        </main>
      </body>
      </html>
    `;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    doc.open();
    doc.write(htmlContent);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1000);
    }, 650);
  };

  // Filtered Logs dynamically shown below the cards (Subscriptions & Recharge Codes ONLY)
  const filteredLogs = useMemo(() => {
    let list: Array<(RechargeLog | SubscriptionLog) & { sortDate: Date }> = [];

    if (activeCard === 'all' || activeCard === 'recharge') {
      rechargeLogs.forEach((r) => {
        list.push({ ...r, sortDate: new Date(r.createdAt) });
      });
    }

    if (activeCard === 'all' || activeCard === 'subscription') {
      subscriptionLogs.forEach((s) => {
        list.push({ ...s, sortDate: new Date(s.createdAt) });
      });
    }

    list.sort((a, b) => b.sortDate.getTime() - a.sortDate.getTime());

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((item) => {
        if (item.type === 'recharge_code') {
          return (
            item.code.toLowerCase().includes(q) ||
            item.createdByEmployee?.name?.toLowerCase().includes(q) ||
            item.usedByDriver?.name?.toLowerCase().includes(q) ||
            item.usedByDriver?.phone?.includes(q) ||
            item.amount.toString().includes(q)
          );
        } else {
          return (
            item.restaurantName?.toLowerCase().includes(q) ||
            item.restaurantPhone?.includes(q) ||
            item.amount.toString().includes(q) ||
            (item.notes && item.notes.toLowerCase().includes(q))
          );
        }
      });
    }

    return list;
  }, [activeCard, rechargeLogs, subscriptionLogs, searchQuery]);

  return (
    <div className="platform-revenue-page" style={{ paddingBottom: 40 }}>
      {/* ─── Page Header ─── */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            أرباح المنصة
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4, margin: 0 }}>
            سجل مالي دقيق لمبيعات كروت الشحن واشتراكات المطاعم ورسوم التفعيل — الأرباح الحقيقية للمنصة
          </p>
        </div>

        {/* Filter Presets and Print */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={handlePrint}
            className="btn btn-ghost"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              color: 'var(--text-primary)',
              fontSize: 13,
              fontWeight: 600,
              height: 40,
              padding: '0 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              borderRadius: 'var(--radius-sm)',
              cursor: 'pointer',
            }}
          >
            <PrinterIcon size={16} />
            <span>طباعة التقرير</span>
          </button>

          {/* Preset Ranges */}
          <div style={{ display: 'flex', background: 'var(--border-light)', padding: 4, borderRadius: 'var(--radius-sm)', gap: 4 }}>
            <button
              className={`btn ${dateRange === 'all' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setDateRange('all')}
              style={{ fontSize: 12.5, height: 32, padding: '0 14px', borderRadius: 'var(--radius-xs)' }}
            >
              الكل
            </button>
            <button
              className={`btn ${dateRange === 'today' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setDateRange('today')}
              style={{ fontSize: 12.5, height: 32, padding: '0 14px', borderRadius: 'var(--radius-xs)' }}
            >
              اليوم
            </button>
            <button
              className={`btn ${dateRange === 'week' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setDateRange('week')}
              style={{ fontSize: 12.5, height: 32, padding: '0 14px', borderRadius: 'var(--radius-xs)' }}
            >
              الأسبوع
            </button>
            <button
              className={`btn ${dateRange === 'month' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setDateRange('month')}
              style={{ fontSize: 12.5, height: 32, padding: '0 14px', borderRadius: 'var(--radius-xs)' }}
            >
              الشهر
            </button>
            <button
              className={`btn ${dateRange === 'custom' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setDateRange('custom')}
              style={{ fontSize: 12.5, height: 32, padding: '0 14px', borderRadius: 'var(--radius-xs)' }}
            >
              تاريخ مخصص
            </button>
          </div>
        </div>
      </div>

      {/* ─── Custom Date Picker Bar ─── */}
      {dateRange === 'custom' && (
        <div style={{ background: 'var(--bg-card)', padding: '14px 20px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', marginBottom: 24, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>من:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              style={{ padding: '6px 12px', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border)', fontSize: 13, background: 'var(--bg-card)', color: 'var(--text-primary)' }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>إلى:</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              style={{ padding: '6px 12px', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border)', fontSize: 13, background: 'var(--bg-card)', color: 'var(--text-primary)' }}
            />
          </div>
          <button onClick={loadRevenueData} className="btn btn-primary" style={{ fontSize: 13, height: 34, padding: '0 16px', borderRadius: 'var(--radius-xs)' }}>
            تطبيق الفلتر
          </button>
        </div>
      )}

      {/* ─── 3 KPI Cards for Actual Platform Revenue ─── */}
      {summary.revenueStartAt && (
        <p style={{ margin: '0 0 12px', color: 'var(--text-secondary)', fontSize: 12 }}>
          الأرباح المعروضة منذ {new Date(summary.revenueStartAt).toLocaleString('ar-IQ')}؛ السجلات السابقة محفوظة.
        </p>
      )}
      <div className="stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20, marginBottom: 28 }}>
        {/* Total Platform Revenue */}
        <div
          className={`stat-card ${activeCard === 'all' ? 'active-card' : ''}`}
          onClick={() => setActiveCard('all')}
          style={{
            cursor: 'pointer',
            transition: 'all 0.25s ease',
            outline: activeCard === 'all' ? '3px solid var(--primary-light)' : 'none',
            outlineOffset: 2,
          }}
        >
          <div className="stat-icon">
            <DollarSignIcon size={24} />
          </div>
          <div className="stat-info">
            <h3 style={{ fontSize: 24, fontWeight: 800, margin: '2px 0' }}>
              {summary.totalRevenue.toLocaleString('en-US')} <span style={{ fontSize: 13, fontWeight: 600 }}>د.ع</span>
            </h3>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <p style={{ fontSize: 12, opacity: 0.9, margin: 0 }}>إجمالي أرباح المنصة (كروت الشحن + رسوم التفعيل + الاشتراكات)</p>
              {activeCard === 'all' && (
                <span style={{ fontSize: 10, background: 'rgba(255,255,255,0.25)', padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>معروض حالياً</span>
              )}
            </div>
          </div>
        </div>

        {/* Restaurant Subscriptions & Activation Fees Revenue */}
        <div
          className={`stat-card ${activeCard === 'subscription' ? 'active-card' : ''}`}
          onClick={() => setActiveCard('subscription')}
          style={{
            cursor: 'pointer',
            transition: 'all 0.25s ease',
            border: activeCard === 'subscription' ? '2px solid #8b5cf6' : '1px solid var(--border)',
            boxShadow: activeCard === 'subscription' ? '0 0 0 3px rgba(139, 92, 246, 0.15)' : 'none',
          }}
        >
          <div className="stat-icon" style={{ background: 'rgba(139, 92, 246, 0.12)', color: '#8b5cf6' }}>
            <TicketIcon size={24} />
          </div>
          <div className="stat-info">
            <h3 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', margin: '2px 0' }}>
              {(summary.subscriptionRevenue || 0).toLocaleString('en-US')} <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>د.ع</span>
            </h3>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                اشتراكات ورسوم تفعيل المطاعم ({summary.totalSubscriptionsCount || 0} عملية)
              </p>
              {activeCard === 'subscription' && (
                <span style={{ fontSize: 10, color: '#8b5cf6', background: 'rgba(139, 92, 246, 0.12)', padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>معروض حالياً</span>
              )}
            </div>
          </div>
        </div>

        {/* Recharge Codes Revenue */}
        <div
          className={`stat-card ${activeCard === 'recharge' ? 'active-card' : ''}`}
          onClick={() => setActiveCard('recharge')}
          style={{
            cursor: 'pointer',
            transition: 'all 0.25s ease',
            border: activeCard === 'recharge' ? '2px solid var(--info)' : '1px solid var(--border)',
            boxShadow: activeCard === 'recharge' ? '0 0 0 3px var(--info-bg)' : 'none',
          }}
        >
          <div className="stat-icon info">
            <WalletIcon size={24} />
          </div>
          <div className="stat-info">
            <h3 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', margin: '2px 0' }}>
              {summary.rechargeCodesRevenue.toLocaleString('en-US')} <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>د.ع</span>
            </h3>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                مبيعات كروت الشحن ({summary.usedRechargeCodesCount} / {summary.totalRechargeCodesCount})
              </p>
              {activeCard === 'recharge' && (
                <span style={{ fontSize: 10, color: 'var(--info)', background: 'var(--info-bg)', padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>معروض حالياً</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── Dynamic Section Header (Renders Below Cards) ─── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            {activeCard === 'all' && `سجل إيرادات المنصة (${filteredLogs.length})`}
            {activeCard === 'subscription' && `تفاصيل اشتراكات ورسوم تفعيل المطاعم (${filteredLogs.length})`}
            {activeCard === 'recharge' && `تفاصيل مبيعات واستخدام كروت الشحن للسائقين (${filteredLogs.length})`}
          </h2>

          {activeCard !== 'all' && (
            <button
              onClick={() => setActiveCard('all')}
              className="btn btn-ghost"
              style={{ fontSize: 12, height: 28, padding: '0 10px', borderRadius: 'var(--radius-xs)', color: 'var(--primary)', background: 'var(--primary-bg)' }}
            >
              إعادة عرض الكل ↩
            </button>
          )}
        </div>

        {/* Search Bar */}
        <div style={{ position: 'relative', width: 320 }}>
          <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', display: 'flex' }}>
            <SearchIcon size={16} />
          </span>
          <input
            type="text"
            placeholder="بحث عن موظف، كابتن، مطعم..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 40px 10px 14px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border)',
              fontSize: 13,
              outline: 'none',
              transition: 'all 0.2s',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
            }}
          />
        </div>
      </div>

      {/* ─── Main Data Table (Rendered Directly Below Cards) ─── */}
      <div className="table-container">
        <table className="table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right' }}>
          <thead>
            <tr style={{ background: 'var(--border-light)', borderBottom: '1px solid var(--border)' }}>
              <th style={{ padding: '16px 20px', textAlign: 'right', fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>نوع الإيراد</th>
              <th style={{ padding: '16px 20px', textAlign: 'right', fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>الجهة المنشئة / المطعم</th>
              <th style={{ padding: '16px 20px', textAlign: 'right', fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>تفاصيل المستفيد والبيانات</th>
              <th style={{ padding: '16px 20px', textAlign: 'right', fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>مبلغ الإيراد</th>
              <th style={{ padding: '16px 20px', textAlign: 'right', fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>التاريخ والوقت</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} style={{ padding: 45, textAlign: 'center', color: 'var(--text-secondary)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                    <div className="spinner" style={{ width: 26, height: 26, border: '3px solid var(--border)', borderTopColor: 'var(--primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                    <span style={{ fontSize: 13, fontWeight: 600 }}>جاري تحميل البيانات...</span>
                  </div>
                </td>
              </tr>
            ) : filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: 50, textAlign: 'center', color: 'var(--text-muted)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    <FileTextIcon size={40} style={{ opacity: 0.5 }} />
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>لا توجد سجلات إيرادات مطابقة</span>
                    <span style={{ fontSize: 12 }}>جرب اختيار كارت آخر أو تغيير خيارات البحث والتاريخ</span>
                  </div>
                </td>
              </tr>
            ) : (
              filteredLogs.map((item, idx) => {
                const formattedDate = new Date(item.createdAt).toLocaleString('ar-IQ', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                if (item.type === 'recharge_code') {
                  const rechargeItem = item as RechargeLog;

                  return (
                    <tr key={`recharge-${rechargeItem.id}-${idx}`} style={{ borderBottom: '1px solid var(--border-light)' }}>
                      <td style={{ padding: '16px 20px' }}>
                        <span className="badge badge-purple" style={{ fontWeight: 700, gap: 6 }}>
                          <TicketIcon size={14} />
                          <span>كرت شحن</span>
                        </span>
                      </td>

                      <td style={{ padding: '16px 20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--primary-bg)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <UserIcon size={14} />
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                              المنشئ: {rechargeItem.createdByEmployee?.name || 'الأدمن الرئيسي'}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                              {rechargeItem.isUsed ? 'تم شحن الكرت' : 'قيد الانتظار'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '16px 20px' }}>
                        {rechargeItem.usedByDriver ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--info-bg)', color: 'var(--info)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <TruckIcon size={14} />
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                                {rechargeItem.usedByDriver.name}
                              </span>
                              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                {rechargeItem.usedByDriver.phone}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="badge badge-gray" style={{ fontSize: 11 }}>
                            لم يشحن بعد
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '16px 20px' }}>
                        <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--primary)' }}>
                          {rechargeItem.amount.toLocaleString('en-US')} د.ع
                        </span>
                      </td>

                      <td style={{ padding: '16px 20px', fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <ClockIcon size={14} style={{ color: 'var(--text-muted)' }} />
                          <span>{formattedDate}</span>
                        </div>
                      </td>
                    </tr>
                  );
                } else {
                  const subItem = item as SubscriptionLog & { planType?: string; proofUrl?: string; adminName?: string; businessType?: string; restaurantPhone?: string };
                  const expDate = subItem.expiresAt ? new Date(subItem.expiresAt).toLocaleDateString('ar-IQ') : 'دائم';
                  const isSub = subItem.planType === 'subscription';

                  return (
                    <tr key={`sub-${subItem.id}-${idx}`} style={{ borderBottom: '1px solid var(--border-light)' }}>
                      <td style={{ padding: '16px 20px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span className="badge" style={{ background: isSub ? 'rgba(139, 92, 246, 0.12)' : 'rgba(37, 99, 235, 0.12)', color: isSub ? '#8b5cf6' : '#2563eb', fontWeight: 700, gap: 6 }}>
                            <TicketIcon size={14} />
                            <span>{isSub ? 'اشتراك شهري' : 'عمولة + تفعيل'}</span>
                          </span>
                          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            بواسطة: {subItem.adminName || 'الأدمن'}
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: '16px 20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 30, height: 30, borderRadius: '50%', background: isSub ? 'rgba(139, 92, 246, 0.12)' : 'rgba(37, 99, 235, 0.12)', color: isSub ? '#8b5cf6' : '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <StoreIcon size={14} />
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                              {subItem.restaurantName}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                              {subItem.restaurantPhone} {subItem.businessType ? `• (${subItem.businessType})` : ''}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '16px 20px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: isSub ? '#8b5cf6' : '#2563eb' }}>
                            {isSub ? `ينتهي في: ${expDate}` : 'خطة عمولة دائمة'}
                          </span>
                          {subItem.proofUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewContractUrl(getMediaUrl(subItem.proofUrl))}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: '#f1f5f9',
                                color: '#0f172a',
                                border: '1px solid #cbd5e1',
                                borderRadius: 6,
                                padding: '3px 8px',
                                fontSize: 11,
                                fontWeight: 'bold',
                                cursor: 'pointer',
                                width: 'fit-content',
                              }}
                            >
                              <FileTextIcon size={13} /> معاينة العقد / الوصل
                            </button>
                          )}
                          {subItem.notes && (
                            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                              {subItem.notes}
                            </span>
                          )}
                        </div>
                      </td>

                      <td style={{ padding: '16px 20px' }}>
                        <span style={{ fontSize: 14, fontWeight: 800, color: isSub ? '#8b5cf6' : '#2563eb' }}>
                          {subItem.amount.toLocaleString('en-US')} د.ع
                        </span>
                      </td>

                      <td style={{ padding: '16px 20px', fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <ClockIcon size={14} style={{ color: 'var(--text-muted)' }} />
                          <span>{formattedDate}</span>
                        </div>
                      </td>
                    </tr>
                  );
                }
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Modal معاينة العقد / الوصل المالي ── */}
      {previewContractUrl && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
          onClick={() => setPreviewContractUrl(null)}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: 20,
              padding: 20,
              maxWidth: '90vw',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
              position: 'relative',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', marginBottom: 14 }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileTextIcon size={18} />
                معاينة العقد أو إيصال التحويل المالي
              </span>
              <button
                type="button"
                onClick={() => setPreviewContractUrl(null)}
                style={{
                  background: '#f1f5f9',
                  border: 'none',
                  borderRadius: '50%',
                  width: 32,
                  height: 32,
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  fontSize: 16,
                  color: '#64748b',
                }}
              >
                <XCircleIcon size={18} />
              </button>
            </div>
            <img
              src={previewContractUrl}
              alt="صورة العقد المبرم أو التحويل المالي"
              style={{
                maxWidth: '100%',
                maxHeight: '75vh',
                borderRadius: 12,
                objectFit: 'contain',
                border: '1px solid #cbd5e1',
              }}
            />
            <div style={{ marginTop: 14, display: 'flex', gap: 12 }}>
              <a
                href={previewContractUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ fontSize: 12, padding: '6px 16px', textDecoration: 'none' }}
              >
                فتح الصورة بحجم كامل
              </a>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPreviewContractUrl(null)}
                style={{ fontSize: 12, padding: '6px 16px' }}
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .stat-card:hover {
          transform: translateY(-2px);
          box-shadow: var(--shadow-md);
        }

        @media print {
          .page-header div:last-child,
          .table-container ~ *,
          input,
          button {
            display: none !important;
          }
          body {
            background: white !important;
            color: black !important;
          }
          .table-container {
            box-shadow: none !important;
            border: 1px solid #000 !important;
          }
        }
      `}</style>
    </div>
  );
}
