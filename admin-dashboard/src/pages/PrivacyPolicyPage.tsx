import React, { useState, useEffect } from 'react';
import { settingsAPI } from '../services/api';

interface PrivacyPolicyPageProps {
  targetApp?: 'restaurant' | 'driver';
}

export default function PrivacyPolicyPage({ targetApp }: PrivacyPolicyPageProps) {
  const [settingsData, setSettingsData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [platformName, setPlatformName] = useState<string>('منصة تيم السند للتوصيل');

  // تحديد نوع التطبيق من الـ Props أولاً أو من الرابط مباشرة
  const appType: 'restaurant' | 'driver' = targetApp || (() => {
    const path = window.location.pathname.toLowerCase();
    const searchParams = new URLSearchParams(window.location.search);
    const typeParam = searchParams.get('type');
    if (path.endsWith('/driver') || path.includes('privacy-driver') || typeParam === 'driver') {
      return 'driver';
    }
    return 'restaurant';
  })();

  useEffect(() => {
    settingsAPI.getPublic()
      .then(({ data }) => {
        if (data) {
          setSettingsData(data);
          setPlatformName(data.platformName || 'منصة تيم السند للتوصيل');
          if (data.adminThemeColor) {
            document.documentElement.style.setProperty('--primary', data.adminThemeColor);
          }
        }
      })
      .catch((err) => console.error('Failed to load settings', err))
      .finally(() => setLoading(false));
  }, []);

  const content = appType === 'driver'
    ? (settingsData?.driverPrivacyPolicy || settingsData?.privacyPolicy || '')
    : (settingsData?.restaurantPrivacyPolicy || settingsData?.privacyPolicy || '');

  const title = appType === 'driver'
    ? 'سياسة الخصوصية وحماية البيانات — تطبيق الكباتن والسائقين'
    : 'سياسة الخصوصية وحماية البيانات — تطبيق المطعم والشركاء';

  const badgeColor = appType === 'driver' ? '#D81B60' : '#00A8A8';
  const badgeLabel = appType === 'driver' ? 'تطبيق الكباتن والسائقين' : 'تطبيق المطعم والشركاء';

  return (
    <div style={{
      fontFamily: 'Cairo, sans-serif',
      direction: 'rtl',
      textAlign: 'right',
      background: '#f8fafc',
      minHeight: '100vh',
      padding: '40px 20px',
      color: '#1e293b'
    }}>
      <div style={{
        maxWidth: 850,
        margin: '0 auto',
        background: 'white',
        borderRadius: 16,
        boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05), 0 2px 4px -2px rgb(0 0 0 / 0.05)',
        padding: '40px 32px',
        border: '1px solid #e2e8f0'
      }}>
        <div style={{
          textAlign: 'center',
          borderBottom: '2px solid #f1f5f9',
          paddingBottom: 24,
          marginBottom: 28
        }}>
          <div style={{
            display: 'inline-block',
            padding: '6px 16px',
            borderRadius: 20,
            backgroundColor: badgeColor,
            color: 'white',
            fontWeight: 'bold',
            fontSize: 12,
            marginBottom: 12
          }}>
            {badgeLabel}
          </div>

          <h1 style={{
            fontSize: 22,
            fontWeight: 800,
            color: '#0f172a',
            margin: '4px 0 8px 0',
            lineHeight: 1.4
          }}>
            {title}
          </h1>

          <p style={{
            fontSize: 13.5,
            color: '#64748b',
            margin: 0
          }}>
            السياسة الرسمية المعتمدة لخدمات {platformName}
          </p>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>جاري التحميل...</div>
        ) : content ? (
          <div
            className="rich-content"
            style={{
              lineHeight: 1.8,
              fontSize: 15,
              color: '#334155'
            }}
            dangerouslySetInnerHTML={{ __html: content }}
          />
        ) : (
          <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8', fontStyle: 'italic' }}>
            لا يوجد محتوى لعرضه حالياً.
          </div>
        )}
      </div>
    </div>
  );
}
