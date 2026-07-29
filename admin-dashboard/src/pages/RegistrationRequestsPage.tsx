import React, { useState, useEffect, useRef } from 'react';
import { restaurantsAPI } from '../services/api';
import { StoreIcon, CheckCircleIcon, TrashIcon, EyeIcon, MapPinIcon } from '../components/common/Icons';
import { useSearch } from '../hooks/useSearch';
import { getMediaUrl } from '../utils/formatters';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet default marker icon
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: require('leaflet/dist/images/marker-icon.png'),
  iconRetinaUrl: require('leaflet/dist/images/marker-icon-2x.png'),
  shadowUrl: require('leaflet/dist/images/marker-shadow.png'),
});

const getWhatsAppLink = (phone: string) => {
  let cleanPhone = phone.replace(/[^0-9]/g, '');
  if (cleanPhone.startsWith('07')) {
    cleanPhone = '964' + cleanPhone.substring(1);
  } else if (cleanPhone.startsWith('7') && cleanPhone.length === 10) {
    cleanPhone = '964' + cleanPhone;
  }
  return `https://wa.me/${cleanPhone}`;
};

export default function RegistrationRequestsPage() {
  const { searchQuery } = useSearch();
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRequest, setSelectedRequest] = useState<any | null>(null);
  
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    loadRequests();
  }, []);

  useEffect(() => {
    if (selectedRequest && mapContainerRef.current && !mapRef.current) {
      setTimeout(initMap, 100);
    }
    return () => {
      if (!selectedRequest && mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, [selectedRequest]);

  const loadRequests = async () => {
    setLoading(true);
    try {
      const { data } = await restaurantsAPI.getAll();
      setRestaurants(data);
    } catch (err) {
      console.error('Failed to load requests:', err);
    } finally {
      setLoading(false);
    }
  };

  const initMap = () => {
    if (!mapContainerRef.current || !selectedRequest) return;
    const lat = Number(selectedRequest.lat);
    const lng = Number(selectedRequest.lng);
    
    const map = L.map(mapContainerRef.current).setView([lat, lng], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);
    
    markerRef.current = L.marker([lat, lng]).addTo(map)
      .bindPopup(selectedRequest.name)
      .openPopup();
      
    mapRef.current = map;
  };

  const handleApprove = async (r: any) => {
    const id = typeof r === 'string' ? r : r.id;
    const targetRest = typeof r === 'string' ? restaurants.find(item => item.id === r) : r;

    let subscriptionFee: number | undefined = undefined;
    if (targetRest && targetRest.billingMode === 'subscription') {
      const feeInput = window.prompt(`الحساب "${targetRest.name}" مسجل بنظام الاشتراك الشهري.\nيرجى إدخال مبلغ سعر الاشتراك (د.ع) لتسجيله في أرباح المنصة:`, '50000');
      if (feeInput === null) return; // User cancelled
      const feeNum = Number(feeInput);
      if (isNaN(feeNum) || feeNum <= 0) {
        alert('مبلغ الاشتراك غير صحيح، يرجى المحاولة مرة أخرى.');
        return;
      }
      subscriptionFee = feeNum;
    } else {
      if (!window.confirm(`هل أنت متأكد من الموافقة على طلب تسجيل "${targetRest?.name || ''}"؟ سيتم تفعيل الحساب فوراً.`)) return;
    }

    try {
      await restaurantsAPI.updateStatus(id, 'active');
      if (subscriptionFee) {
        await restaurantsAPI.update(id, {
          subscriptionFee: subscriptionFee,
          subscriptionNotes: 'تفعيل اشتراك عند تفعيل القبول الأول للحساب',
        });
      }
      alert('تمت الموافقة على حساب المطعم وتفعيله بنجاح! 🎉');
      setSelectedRequest(null);
      loadRequests();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل قبول الطلب');
    }
  };

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const handleReject = (id: string) => {
    setRejectingId(id);
    setRejectReason('');
    setRejectModalOpen(true);
  };

  const handleConfirmReject = async () => {
    if (!rejectingId) return;
    try {
      await restaurantsAPI.reject(rejectingId, rejectReason.trim());
      alert('تم رفض طلب التسجيل وإرسال الإشعار والتنبيه للمطعم بنجاح ❌');
      setRejectModalOpen(false);
      setRejectingId(null);
      setRejectReason('');
      setSelectedRequest(null);
      loadRequests();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل رفض الطلب');
    }
  };

  const pendingRequests = restaurants.filter(r => r.status === 'pending');
  const filteredRequests = searchQuery.trim()
    ? pendingRequests.filter(r =>
        (r.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (r.phone || '').includes(searchQuery)
      )
    : pendingRequests;

  return (
    <div>
      <div className="page-header">
        <h1>طلبات التسجيل الجديدة</h1>
        <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
          مراجعة طلبات الانضمام والموافقة على حسابات المطاعم الجديدة لتفعيلها على التطبيق.
        </div>
      </div>

      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-icon primary" style={{ background: '#fef3c7', color: '#d97706' }}>
            <StoreIcon size={24} />
          </div>
          <div className="stat-info">
            <h3>{pendingRequests.length}</h3>
            <p>طلبات بانتظار المراجعة</p>
          </div>
        </div>
      </div>

      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>اسم العمل</th>
              <th>نوع العمل</th>
              <th>الهاتف</th>
              <th>المنطقة المحددة</th>
              <th>تاريخ التقديم</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: '#9ca3af' }}>جاري التحميل...</td></tr>
            ) : filteredRequests.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <StoreIcon size={48} />
                    </div>
                    <div className="empty-state-text">
                      {searchQuery ? 'لا توجد نتائج للبحث في الطلبات' : 'لا توجد طلبات تسجيل جديدة بانتظار المراجعة'}
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              filteredRequests.map(r => (
                <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedRequest(r)}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {r.imageUrl ? (
                        <img
                          src={getMediaUrl(r.imageUrl)}
                          alt={r.name}
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 10,
                            objectFit: 'cover',
                            flexShrink: 0,
                          }}
                        />
                      ) : (
                        <div style={{
                          width: 36, height: 36, borderRadius: 10,
                          background: 'var(--primary-bg)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: 'var(--primary)', fontWeight: 800, fontSize: 15, flexShrink: 0,
                        }}>
                          {r.name?.charAt(0)}
                        </div>
                      )}
                      <strong style={{ color: 'var(--primary)' }}>{r.name}</strong>
                    </div>
                  </td>
                  <td>
                    <span className="badge" style={{ background: '#f1f5f9', color: '#475569', fontSize: 12, padding: '4px 8px', borderRadius: 8 }}>
                      {r.businessType || 'غير محدد'}
                    </span>
                  </td>
                  <td><span style={{ direction: 'ltr', display: 'inline-block' }}>{r.phone}</span></td>
                  <td>
                    {r.restaurantZone ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, color: 'var(--primary)', fontSize: 13 }}>
                        <MapPinIcon size={13} style={{ color: 'var(--primary)' }} />
                        {r.restaurantZone.name}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>
                    )}
                  </td>
                  <td>{new Date(r.createdAt).toLocaleDateString('ar-IQ')}</td>
                  <td onClick={e => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="btn btn-sm"
                        onClick={(e) => { e.stopPropagation(); setSelectedRequest(r); }}
                        style={{ fontSize: 11, padding: '4px 10px', backgroundColor: 'var(--primary-bg)', color: 'var(--primary)', border: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <EyeIcon size={12} />
                        <span>عرض</span>
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={(e) => { e.stopPropagation(); handleApprove(r); }}
                        style={{ fontSize: 11, padding: '4px 10px', backgroundColor: '#e6f4ea', color: '#137333', border: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <CheckCircleIcon size={12} />
                        <span>موافقة</span>
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={(e) => { e.stopPropagation(); handleReject(r.id); }}
                        style={{ fontSize: 11, padding: '4px 10px', backgroundColor: '#fef2f2', color: '#ef4444', border: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <TrashIcon size={12} />
                        <span>رفض</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedRequest && (
        <div className="modal-overlay" onClick={() => setSelectedRequest(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: 550 }}>
            <div className="modal-title">تفاصيل طلب الانضمام</div>
            <div className="modal-subtitle">مراجعة كامل بيانات المطعم والموقع الدقيق</div>

            <div style={{ display: 'flex', gap: 16, marginBottom: 20, alignItems: 'center', padding: 14, background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
              {selectedRequest.imageUrl ? (
                <img
                  src={getMediaUrl(selectedRequest.imageUrl)}
                  alt={selectedRequest.name}
                  style={{
                    width: 70,
                    height: 70,
                    borderRadius: 16,
                    objectFit: 'cover',
                    border: '2px solid var(--primary)',
                  }}
                />
              ) : (
                <div style={{
                  width: 70, height: 70, borderRadius: 16,
                  background: 'var(--primary-bg)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--primary)', fontWeight: 800, fontSize: 28,
                }}>
                  {selectedRequest.name?.charAt(0)}
                </div>
              )}
              <div>
                <h3 style={{ margin: 0, fontSize: 18, color: '#0f172a' }}>{selectedRequest.name}</h3>
                <span className="badge" style={{ background: 'var(--primary-bg)', color: 'var(--primary)', marginTop: 4, display: 'inline-block', fontSize: 12 }}>
                  نوع العمل: {selectedRequest.businessType || 'غير حدد'}
                </span>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
              <div>
                <label style={{ fontSize: 11, color: '#64748b', fontWeight: 'bold' }}>رقم الهاتف</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 'bold', color: '#1e293b', direction: 'ltr' }}>{selectedRequest.phone}</span>
                  <a
                    href={getWhatsAppLink(selectedRequest.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '3px 8px',
                      backgroundColor: '#25D366',
                      color: 'white',
                      borderRadius: 6,
                      fontSize: 10,
                      fontWeight: 'bold',
                      textDecoration: 'none',
                      boxShadow: '0 2px 4px rgba(37, 211, 102, 0.2)',
                      transition: 'all 0.2s',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#20ba5a'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#25D366'; }}
                  >
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor">
                      <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.246 8.477 3.514 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.502-5.724-1.455L0 24zm6.59-4.846c1.665.989 3.3 1.49 4.9 1.493 5.372 0 9.743-4.307 9.746-9.601.002-2.564-1.002-4.976-2.827-6.79C16.59 2.422 14.195 1.42 11.668 1.421c-5.376 0-9.75 4.309-9.754 9.605 0 1.942.525 3.834 1.517 5.513l-.994 3.633 3.73-.974zm11.134-4.887c-.3-.15-1.782-.876-2.062-.977-.28-.102-.483-.153-.686.15-.203.303-.787.978-.965 1.18-.177.203-.355.228-.655.078-1.2-.6-1.992-1.05-2.783-1.74-.325-.28-.642-.647-.962-1.018-.198-.344.02-.53.218-.727l.59-.59c.2-.201.267-.285.4-.473.134-.188.067-.354-.033-.555-.1-.2-.686-1.657-.94-2.27-.247-.595-.5-.515-.686-.525-.178-.01-.382-.01-.585-.01-.203 0-.533.076-.813.38-.28.305-1.066 1.041-1.066 2.539 0 1.498 1.092 2.946 1.244 3.149.152.203 2.15 3.284 5.207 4.6 1.144.492 2.038.8 2.733 1.018 1.15.364 2.197.313 3.023.19.92-.136 1.782-.727 2.03-.15.247.602.247 1.118.123 1.343-.123.226-.482.378-.782.228z"/>
                    </svg>
                    واتساب
                  </a>
                </div>
              </div>
              <div>
                <label style={{ fontSize: 11, color: '#64748b', fontWeight: 'bold' }}>تاريخ التقديم</label>
                <div style={{ fontSize: 14, fontWeight: 'bold', color: '#1e293b', marginTop: 2 }}>{new Date(selectedRequest.createdAt).toLocaleString('ar-IQ')}</div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: 11, color: '#64748b', fontWeight: 'bold' }}>منطقة المطعم المحددة</label>
                <div style={{ fontSize: 14, fontWeight: 'bold', color: 'var(--primary)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <MapPinIcon size={14} />
                  {selectedRequest.restaurantZone?.name || 'غير محدد'}
                </div>
              </div>
            </div>

            <label style={{ fontSize: 11, color: '#64748b', fontWeight: 'bold', display: 'block', marginBottom: 6 }}>الموقع الدقيق على الخريطة</label>
            <div 
              ref={mapContainerRef} 
              style={{ 
                height: 200, 
                borderRadius: 12, 
                overflow: 'hidden', 
                border: '1px solid #cbd5e1', 
                marginBottom: 20 
              }} 
            />

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', borderTop: '1px solid #e2e8f0', paddingTop: 16 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setSelectedRequest(null)}
                style={{ minWidth: 100 }}
              >
                إغلاق
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => handleReject(selectedRequest.id)}
                style={{ backgroundColor: '#fef2f2', color: '#ef4444', border: 'none', minWidth: 100 }}
              >
                رفض الطلب
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleApprove(selectedRequest)}
                style={{ minWidth: 120 }}
              >
                الموافقة والتفعيل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal سبب الرفض المضمون ── */}
      {rejectModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(4px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20
          }}
          onClick={() => {
            setRejectModalOpen(false);
            setRejectingId(null);
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: 20,
              width: '100%',
              maxWidth: 480,
              padding: 28,
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              border: '1px solid #fee2e2'
            }}
            onClick={e => e.stopPropagation()}
          >
            <h3 style={{ margin: 0, color: '#ef4444', fontSize: 19, fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 22 }}>❌</span> رفض طلب تسجيل المطعم
            </h3>
            <p style={{ fontSize: 13, color: '#475569', marginTop: 10, marginBottom: 16, lineHeight: 1.6 }}>
              يرجى كتابة سبب الرفض ليتم حفظه وإرساله فورياً للمطعم عبر الإشعار وتوضيحه في شاشة الدخول:
            </p>
            <textarea
              className="form-input"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="مثال: المستندات غير واضحة، أو الموقع الجغرافي خارج نطاق الخدمة..."
              style={{
                width: '100%',
                borderRadius: 12,
                padding: 12,
                fontSize: 14,
                border: '1px solid #cbd5e1',
                resize: 'vertical',
                outline: 'none'
              }}
            />
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 24 }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setRejectModalOpen(false);
                  setRejectingId(null);
                }}
                style={{
                  backgroundColor: '#f1f5f9',
                  color: '#475569',
                  border: 'none',
                  padding: '8px 18px',
                  borderRadius: 10,
                  fontWeight: 'bold'
                }}
              >
                إلغاء
              </button>
              <button
                type="button"
                className="btn"
                onClick={handleConfirmReject}
                style={{
                  backgroundColor: '#ef4444',
                  color: '#ffffff',
                  border: 'none',
                  padding: '8px 20px',
                  borderRadius: 10,
                  fontWeight: 'bold',
                  boxShadow: '0 4px 12px rgba(239, 68, 68, 0.3)'
                }}
              >
                تأكيد الرفض والإرسال 🚀
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
