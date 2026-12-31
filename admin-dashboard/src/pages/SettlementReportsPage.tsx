import React, { useEffect, useMemo, useState } from 'react';
import { governoratesAPI, settlementReportsAPI } from '../services/api';
import './SettlementReportsPage.css';

const money = (value: unknown) => Number(value || 0).toLocaleString('ar-IQ', { maximumFractionDigits: 2 });

export default function SettlementReportsPage() {
  const [governorates, setGovernorates] = useState<Array<{ id: string; name: string }>>([]);
  const [governorateId, setGovernorateId] = useState('all');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [month, setMonth] = useState('');
  const [tab, setTab] = useState<'archive' | 'ledger'>('archive');
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState<any>(null);
  const [records, setRecords] = useState<any>({ rows: [], hasMore: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const params = useMemo(() => ({ governorateId, year, ...(month ? { month } : {}), page }), [governorateId, year, month, page]);
  useEffect(() => { governoratesAPI.getAll().then(result => setGovernorates(result.data || [])).catch(() => setError('تعذر تحميل المحافظات')); }, []);
  useEffect(() => {
    let current = true;
    setLoading(true); setError('');
    Promise.all([settlementReportsAPI.summary(params), tab === 'archive' ? settlementReportsAPI.archive(params) : settlementReportsAPI.ledger(params)])
      .then(([a, b]) => { if (current) { setSummary(a.data); setRecords(b.data); } })
      .catch((err: any) => { if (current) setError(err.response?.data?.message || 'تعذر تحميل التقرير'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [params, tab]);

  const totals = useMemo(() => (summary?.rows || []).reduce((acc: any, row: any) => ({
    recharge: acc.recharge + Number(row.recharge), subscriptions: acc.subscriptions + Number(row.subscriptions), paid: acc.paid + Number(row.paid),
  }), { recharge: 0, subscriptions: 0, paid: 0 }), [summary]);

  const exportCurrent = async () => {
    try {
      const response = await (tab === 'archive' ? settlementReportsAPI.exportArchive(params) : settlementReportsAPI.exportLedger(params));
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a'); link.href = url;
      link.download = `settlements-${tab}-${year}-${month || 'year'}-${governorateId}.csv`; link.click();
      URL.revokeObjectURL(url);
    } catch (err: any) { setError(err.response?.data?.message || 'تعذر التصدير؛ حدد شهراً أو محافظة إذا كان الأرشيف كبيراً'); }
  };

  return <div className="settlement-reports page-container">
    <div className="page-header"><div><h1 className="page-title">تقارير وأرشيف التسويات</h1><p className="page-subtitle">بيانات للقراءة من السجلات الحالية، بحسب توقيت بغداد. المدفوعات منفصلة عن الإيرادات.</p></div></div>
    <div className="card report-filters">
      <label>المحافظة<select value={governorateId} onChange={e => { setGovernorateId(e.target.value); setPage(1); }}><option value="all">جميع المحافظات</option>{governorates.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <label>السنة<input type="number" min="2000" max="2200" value={year} onChange={e => { setYear(e.target.value); setPage(1); }} /></label>
      <label>الشهر<select value={month} onChange={e => { setMonth(e.target.value); setPage(1); }}><option value="">كل الأشهر</option>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></label>
      <button className="btn btn-outline" onClick={exportCurrent}>تصدير {tab === 'archive' ? 'الأرشيف' : 'سجل الحركات'} CSV</button>
    </div>
    {error && <div role="alert" className="report-error">{error}</div>}
    {loading ? <p role="status">جاري تحميل التقرير…</p> : <>
      <div className="report-cards"><div className="card">الشحن المستخدم<strong>{money(totals.recharge)} د.ع</strong></div><div className="card">رسوم المطاعم<strong>{money(totals.subscriptions)} د.ع</strong></div><div className="card">المدفوع في التسويات<strong>{money(totals.paid)} د.ع</strong></div></div>
      <p>هذه إيرادات وتحصيلات تاريخية وليست صافي الربح؛ المصروفات غير مسجلة هنا. تعتمد تبعية السجلات القديمة للمحافظة على الارتباط الحالي للوكيل أو المطعم.</p>
      <div className="card report-table-wrap"><h2>الإيرادات حسب المحافظة والشهر</h2><table><thead><tr><th>المحافظة</th><th>الشهر</th><th>الشحن</th><th>رسوم المطاعم</th><th>المدفوع</th></tr></thead><tbody>{(summary?.rows || []).map((row: any, i: number) => <tr key={`${row.governorateId}-${row.month}-${i}`}><td>{row.governorateName}</td><td>{row.month}</td><td>{money(row.recharge)}</td><td>{money(row.subscriptions)}</td><td>{money(row.paid)}</td></tr>)}</tbody></table></div>
      <div className="card"><div className="report-tabs"><button className={`btn ${tab === 'archive' ? 'btn-primary' : 'btn-outline'}`} onClick={() => { setTab('archive'); setPage(1); }}>أرشيف كشوف التسوية</button><button className={`btn ${tab === 'ledger' ? 'btn-primary' : 'btn-outline'}`} onClick={() => { setTab('ledger'); setPage(1); }}>سجل الحركات</button></div>
        <div className="report-table-wrap"><table><thead><tr><th>المرجع</th>{tab === 'ledger' && <th>نوع الحركة</th>}<th>التاريخ</th><th>المحافظة</th><th>الجهة</th><th>المبلغ</th></tr></thead><tbody>{records.rows.map((row: any) => <tr key={row.id}><td>{row.settlementNumber || row.reference}</td>{tab === 'ledger' && <td>{row.kind === 'recharge' ? 'شحن مستخدم' : row.kind === 'subscription' ? 'رسوم مطعم' : 'دفعة تسوية'}</td>}<td>{new Date(row.createdAt || row.occurredAt).toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad' })}</td><td>{row.governorate?.name || row.governorateName}</td><td>{row.admin?.name || row.sourceName}</td><td>{money(row.amountPaid ?? row.amount)}</td></tr>)}</tbody></table>{records.rows.length === 0 && <p>لا توجد سجلات لهذه الفترة.</p>}</div>
        <div className="report-tabs"><button className="btn btn-outline" disabled={page === 1} onClick={() => setPage(page - 1)}>السابق</button><span>صفحة {page}</span><button className="btn btn-outline" disabled={!records.hasMore} onClick={() => setPage(page + 1)}>التالي</button></div>
      </div>
    </>}
  </div>;
}
