import React, { useState, useEffect, useMemo } from 'react';
import { auditAPI } from '../services/api';
import {
  ClipboardIcon,
  SearchIcon,
  WalletIcon,
  StoreIcon,
  MapPinIcon,
  InfoIcon,
} from '../components/common/Icons';

export default function AuditLogPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedAction, setSelectedAction] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // Selected Log Modal
  const [selectedLog, setSelectedLog] = useState<any>(null);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (selectedAction) params.action = selectedAction;
      if (from) params.from = from;
      if (to) params.to = to;
      const { data } = await auditAPI.getAll(params);
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  // Filtered Logs
  const filteredLogs = useMemo(() => {
    return logs.filter(l => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (l.action || '').toLowerCase().includes(q) ||
        (l.description || l.details || '').toLowerCase().includes(q) ||
        (l.actorName || l.actor?.name || l.userName || '').toLowerCase().includes(q);

      return matchesSearch;
    });
  }, [logs, searchQuery]);

  // Statistics Count
  const stats = useMemo(() => {
    const total = logs.length;
    const financial = logs.filter(l => (l.action || '').includes('wallet') || (l.action || '').includes('charge')).length;
    const entities = logs.filter(l => (l.action || '').includes('restaurant') || (l.action || '').includes('driver')).length;
    const settings = logs.filter(l => (l.action || '').includes('zone') || (l.action || '').includes('setting')).length;
    return { total, financial, entities, settings };
  }, [logs]);

  // Helper for rendering action badge style
  const renderActionBadge = (actStr: string) => {
    const act = (actStr || '').toLowerCase();
    let bg = '#f1f5f9';
    let color = '#475569';

    if (act.includes('wallet') || act.includes('recharge') || act.includes('reward')) {
      bg = '#ecfdf5';
      color = '#047857';
    } else if (act.includes('create') || act.includes('add')) {
      bg = '#eff6ff';
      color = '#1d4ed8';
    } else if (act.includes('update') || act.includes('edit')) {
      bg = '#fffbeb';
      color = '#b45309';
    } else if (act.includes('delete') || act.includes('remove')) {
      bg = '#fef2f2';
      color = '#b91c1c';
    }

    return (
      <span
        style={{
          padding: '3px 10px',
          borderRadius: 6,
          fontSize: 12,
          fontWeight: 800,
          backgroundColor: bg,
          color: color,
          display: 'inline-block',
          fontFamily: 'monospace',
        }}
      >
        {actStr || 'SYSTEM'}
      </span>
    );
  };

  return (
    <div style={{ paddingBottom: 40 }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 24, fontWeight: 900, color: '#0f172a' }}>سجل التدقيق الأمني (Audit Logs)</h1>
        <p style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
          تتبع توثيقي شامل لجميع الإجراءات والتغييرات الصادرة من مدراء وموظفي لوحة التحكم
        </p>
      </div>

      {/* KPI Stats Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 }}>
        <div className="card" style={{ padding: 18, borderRadius: 12, borderRight: '4px solid #3b82f6' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>إجمالي الإجراءات المسجلة</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#0f172a', marginTop: 4 }}>
                {stats.total.toLocaleString()}
              </div>
            </div>
            <div style={{ width: 42, height: 42, borderRadius: 10, background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ClipboardIcon size={20} />
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: 18, borderRadius: 12, borderRight: '4px solid #10b981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>عمليات مالية ومحافظ</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#059669', marginTop: 4 }}>
                {stats.financial.toLocaleString()}
              </div>
            </div>
            <div style={{ width: 42, height: 42, borderRadius: 10, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <WalletIcon size={20} />
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: 18, borderRadius: 12, borderRight: '4px solid #f59e0b' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>تعديلات مطاعم وسائقين</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#d97706', marginTop: 4 }}>
                {stats.entities.toLocaleString()}
              </div>
            </div>
            <div style={{ width: 42, height: 42, borderRadius: 10, background: '#fffbeb', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <StoreIcon size={20} />
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: 18, borderRadius: 12, borderRight: '4px solid #8b5cf6' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>تعديلات مناطق وإعدادات</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#7c3aed', marginTop: 4 }}>
                {stats.settings.toLocaleString()}
              </div>
            </div>
            <div style={{ width: 42, height: 42, borderRadius: 10, background: '#f5f3ff', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <MapPinIcon size={20} />
            </div>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="card" style={{ padding: 20, borderRadius: 12, marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          {/* Action & Date Filters */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontWeight: 700, fontSize: 12 }}>نوع الإجراء</label>
              <select
                className="form-input"
                value={selectedAction}
                onChange={e => setSelectedAction(e.target.value)}
                style={{ width: 180, padding: '7px 12px', fontSize: 13 }}
              >
                <option value="">كافة الإجراءات</option>
                <option value="wallet.recharge">شحن محفظة / كود</option>
                <option value="wallet.reward">مكافأة سائق</option>
                <option value="zone.create">إضافة منطقة توصيل</option>
                <option value="zone.update">تعديل منطقة / أسعار</option>
                <option value="restaurant.create">إنشاء مطعم جديد</option>
                <option value="driver.update">تعديل بيانات كابتن</option>
                <option value="setting.update">تعديل الإعدادات العامة</option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontWeight: 700, fontSize: 12 }}>من تاريخ</label>
              <input
                className="form-input"
                type="date"
                value={from}
                onChange={e => setFrom(e.target.value)}
                style={{ width: 145, padding: '6px 10px', fontSize: 13 }}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontWeight: 700, fontSize: 12 }}>إلى تاريخ</label>
              <input
                className="form-input"
                type="date"
                value={to}
                onChange={e => setTo(e.target.value)}
                style={{ width: 145, padding: '6px 10px', fontSize: 13 }}
              />
            </div>

            <button
              className="btn btn-primary"
              onClick={loadLogs}
              disabled={loading}
              style={{ fontWeight: 800, padding: '8px 18px', fontSize: 13 }}
            >
              {loading ? 'جاري البحث...' : 'فلترة السجلات'}
            </button>
          </div>

          {/* Search Input */}
          <div style={{ width: 280, position: 'relative' }}>
            <input
              className="form-input"
              type="text"
              placeholder="بحث باسم الموظف أو الوصف..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ padding: '7px 12px 7px 34px', fontSize: 13 }}
            />
            <SearchIcon size={16} style={{ position: 'absolute', left: 10, top: 10, color: '#94a3b8' }} />
          </div>
        </div>
      </div>

      {/* Main Audit Logs Table */}
      <div className="card" style={{ borderRadius: 12, overflow: 'hidden' }}>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 180 }}>التاريخ والوقت</th>
                <th>الموظف / الأدمن</th>
                <th>نوع الإجراء</th>
                <th>تفاصيل الإجراء</th>
                <th style={{ width: 90, textAlign: 'center' }}>التفاصيل</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
                    جاري تحميل سجلات التدقيق...
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state" style={{ padding: 40 }}>
                      <div className="empty-state-icon">
                        <ClipboardIcon size={44} />
                      </div>
                      <div className="empty-state-text" style={{ fontSize: 15, fontWeight: 800 }}>
                        لا توجد سجلات تدقيق مطابقة حتى الآن
                      </div>
                      <p style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                        تأكد من اختيار التصفية المناسبة أو البحث عن إجراء آخر.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log, index) => {
                  const dateStr = log.createdAt || log.timestamp
                    ? new Date(log.createdAt || log.timestamp).toLocaleString('ar-IQ', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '-';

                  const actorName = log.actorName || log.actor?.name || log.userName || 'أدمن النظام';

                  return (
                    <tr key={log.id || index} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ fontSize: 12, color: '#64748b', fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {dateStr}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#f1f5f9', color: '#475569', fontWeight: 800, fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {actorName[0]}
                          </div>
                          <span style={{ fontWeight: 800, color: '#0f172a', fontSize: 13 }}>{actorName}</span>
                        </div>
                      </td>
                      <td>{renderActionBadge(log.action)}</td>
                      <td style={{ fontSize: 13, color: '#334155', fontWeight: 600 }}>
                        {log.description || log.details || '-'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          className="action-btn btn-ghost"
                          onClick={() => setSelectedLog(log)}
                          title="عرض التفاصيل الكاملة"
                          style={{ padding: 4 }}
                        >
                          <InfoIcon size={16} style={{ color: '#0284c7' }} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: تفاصيل سجل التدقيق */}
      {selectedLog && (
        <div className="modal-overlay" onClick={() => setSelectedLog(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: 500 }}>
            <div className="modal-title" style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
              <InfoIcon size={20} style={{ color: '#0284c7' }} />
              <span>تفاصيل سجل التدقيق</span>
            </div>
            <div className="modal-subtitle" style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>
              المعطيات التفصيلية للإجراء الصادر في النظام
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b' }}>نوع الإجراء:</span>
                <div>{renderActionBadge(selectedLog.action)}</div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b' }}>الموظف المنفذ:</span>
                <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                  {selectedLog.actorName || selectedLog.actor?.name || selectedLog.userName || 'أدمن النظام'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b' }}>تاريخ الإجراء:</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                  {selectedLog.createdAt || selectedLog.timestamp ? new Date(selectedLog.createdAt || selectedLog.timestamp).toLocaleString('ar-IQ') : '-'}
                </span>
              </div>

              <div style={{ marginTop: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b', display: 'block', marginBottom: 6 }}>
                  وصف الإجراء:
                </span>
                <div style={{ background: '#f8fafc', padding: 12, borderRadius: 8, fontSize: 13, color: '#1e293b', fontWeight: 600, border: '1px solid #e2e8f0' }}>
                  {selectedLog.description || selectedLog.details || 'لا يوجد وصف إضافي'}
                </div>
              </div>

              {selectedLog.metadata && (
                <div style={{ marginTop: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b', display: 'block', marginBottom: 6 }}>
                    البيانات الإضافية (JSON):
                  </span>
                  <pre style={{ background: '#0f172a', color: '#38bdf8', padding: 12, borderRadius: 8, fontSize: 12, overflowX: 'auto' }}>
                    {JSON.stringify(selectedLog.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="modal-actions" style={{ marginTop: 24 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1, fontWeight: 800 }}
                onClick={() => setSelectedLog(null)}
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
