import React, { useEffect, useMemo, useState } from 'react';
import { settingsAPI } from '../services/api';

type LandingSettings = {
  platformName?: string;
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
};

const defaults: Required<LandingSettings> = {
  platformName: 'زون دليفري',
  landingHeroTitle: 'زون دليفري',
  landingHeroSubtitle: 'منصة توصيل تربط أصحاب الأعمال بسائقي التوصيل بسرعة وأمان',
  landingHeroDescription:
    'أرسل طلبات متجرك، تابع السائق لحظة بلحظة، وأدر أسعار التوصيل والمحافظات من لوحة واحدة مصممة للعمل اليومي.',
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

const normalizeWhatsapp = (value: string) => {
  const clean = value.replace(/\D/g, '');
  if (!clean) return '';
  if (clean.startsWith('964')) return clean;
  return clean.startsWith('0') ? `964${clean.slice(1)}` : clean;
};

export default function HomePage() {
  const [settings, setSettings] = useState<Required<LandingSettings>>(defaults);

  useEffect(() => {
    settingsAPI
      .getPublic()
      .then(({ data }) => setSettings({ ...defaults, ...(data || {}) }))
      .catch(() => setSettings(defaults));
  }, []);

  const whatsappUrl = useMemo(() => {
    const phone = normalizeWhatsapp(settings.landingContactWhatsapp || settings.landingContactPhone);
    return phone ? `https://wa.me/${phone}` : '#contact';
  }, [settings.landingContactPhone, settings.landingContactWhatsapp]);

  const showStoreButtons = settings.landingShowDownloadButtons !== false;

  const featureItems = [
    { title: 'سرعة', text: settings.landingFeatureFast },
    { title: 'تتبع', text: settings.landingFeatureTracking },
    { title: 'أمان', text: settings.landingFeatureSecure },
    { title: 'توسع', text: settings.landingFeatureCoverage },
  ];

  const renderStoreBadge = (
    url: string,
    badgeUrl: string,
    fallbackBadgeUrl: string,
    alt: string,
    ariaLabel: string
  ) => {
    const resolvedBadgeUrl =
      badgeUrl.includes('a4stage.app/assets/images/Google_Play_Store_badge_EN2.svg')
        ? defaults.landingGooglePlayBadgeUrl
        : badgeUrl.includes('a4stage.app/assets/images/Download_on_the_App_Store_Badge.svg')
          ? defaults.landingAppStoreBadgeUrl
          : badgeUrl || fallbackBadgeUrl;
    const image = <img src={resolvedBadgeUrl} alt={alt} />;

    if (url) {
      return (
        <a className="zd-store-link" href={url} target="_blank" rel="noreferrer" aria-label={ariaLabel}>
          {image}
        </a>
      );
    }

    return (
      <span className="zd-store-link zd-store-link-disabled" aria-disabled="true" title="الرابط غير مضاف من لوحة التحكم">
        {image}
      </span>
    );
  };

  const renderStoreButtons = () => showStoreButtons ? (
    <div className="zd-download-block">
      <div className="zd-download-copy">
        <strong>{settings.landingDownloadTitle}</strong>
        <span>{settings.landingDownloadSubtitle}</span>
      </div>
      <div className="zd-store-links" aria-label="روابط تحميل التطبيق">
        {renderStoreBadge(
          settings.landingGooglePlayUrl,
          settings.landingGooglePlayBadgeUrl,
          defaults.landingGooglePlayBadgeUrl,
          'Get it on Google Play',
          'تحميل التطبيق من Google Play'
        )}
        {renderStoreBadge(
          settings.landingAppStoreUrl,
          settings.landingAppStoreBadgeUrl,
          defaults.landingAppStoreBadgeUrl,
          'Download on the App Store',
          'تحميل التطبيق من App Store'
        )}
      </div>
    </div>
  ) : null;

  return (
    <main className="zd-root">
      <style>{`
        .zd-root {
          --teal: #00a8a8;
          --teal-dark: #027878;
          --ink: #071528;
          --muted: #64748b;
          --line: #dbe7ef;
          direction: rtl;
          height: 100vh;
          background: #f8fcff;
          color: var(--ink);
          font-family: Cairo, Tahoma, Arial, sans-serif;
          overflow-y: auto;
          overflow-x: hidden;
          scroll-behavior: smooth;
        }

        .zd-root * { box-sizing: border-box; letter-spacing: 0; }
        .zd-shell { width: min(1180px, calc(100% - 32px)); margin: 0 auto; }

        .zd-nav {
          position: sticky;
          top: 0;
          z-index: 20;
          background: rgba(248, 252, 255, 0.92);
          border-bottom: 1px solid rgba(219, 231, 239, 0.8);
          backdrop-filter: blur(18px);
        }

        .zd-nav-inner {
          min-height: 72px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 18px;
        }

        .zd-brand {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          font-weight: 900;
          color: var(--ink);
          text-decoration: none;
          white-space: nowrap;
        }

        .zd-brand-mark {
          width: 42px;
          height: 42px;
          border-radius: 12px;
          display: block;
          object-fit: cover;
          box-shadow: 0 12px 28px rgba(0, 168, 168, 0.22);
        }

        .zd-links { display: flex; align-items: center; gap: 22px; }
        .zd-links a { color: #334155; text-decoration: none; font-weight: 800; font-size: 14px; }
        .zd-actions { display: flex; align-items: center; gap: 10px; }

        .zd-btn {
          min-height: 44px;
          border-radius: 8px;
          border: 1px solid var(--line);
          padding: 0 18px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          font-weight: 900;
          text-decoration: none;
          cursor: pointer;
          white-space: nowrap;
        }

        .zd-btn-primary { background: var(--teal); border-color: var(--teal); color: #fff; box-shadow: 0 14px 28px rgba(0, 168, 168, 0.22); }
        .zd-btn-light { background: #fff; color: var(--ink); }
        .zd-btn:hover { transform: translateY(-1px); }

        .zd-hero {
          position: relative;
          min-height: calc(100vh - 72px);
          display: grid;
          align-items: center;
          padding: 48px 0 32px;
          background:
            linear-gradient(180deg, rgba(255,255,255,0.15), rgba(248,252,255,1)),
            radial-gradient(circle at 10% 20%, rgba(0, 168, 168, 0.12), transparent 28%),
            linear-gradient(135deg, #ffffff 0%, #edfaff 100%);
          overflow: hidden;
        }

        .zd-hero-grid {
          position: relative;
          z-index: 2;
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(360px, 520px);
          gap: 54px;
          align-items: center;
        }

        .zd-hero-landmark {
          position: absolute;
          left: max(-90px, -4vw);
          bottom: -70px;
          width: min(460px, 34vw);
          opacity: 0.10;
          mix-blend-mode: multiply;
          filter: saturate(0.75) grayscale(0.15);
          pointer-events: none;
        }

        .zd-kicker {
          display: inline-flex;
          align-items: center;
          color: var(--teal-dark);
          background: rgba(0,168,168,0.09);
          border: 1px solid rgba(0,168,168,0.2);
          border-radius: 999px;
          padding: 8px 14px;
          font-weight: 900;
          font-size: 13px;
          margin-bottom: 18px;
        }

        .zd-hero h1 {
          font-size: clamp(34px, 4.6vw, 64px);
          line-height: 1.12;
          margin: 0;
          font-weight: 1000;
          color: var(--ink);
        }

        .zd-hero h1 span {
          color: var(--teal);
          display: block;
          font-size: clamp(25px, 3.1vw, 44px);
          line-height: 1.25;
          max-width: 760px;
          margin-top: 10px;
        }

        .zd-hero p { color: var(--muted); font-size: clamp(15px, 1.35vw, 19px); line-height: 1.9; margin: 22px 0 0; max-width: 680px; font-weight: 700; }
        .zd-hero-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; }

        .zd-download-block {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 14px;
          margin-top: 24px;
        }

        .zd-download-copy {
          min-width: 170px;
        }

        .zd-download-copy strong {
          display: block;
          color: var(--ink);
          font-size: 15px;
          font-weight: 1000;
        }

        .zd-download-copy span {
          display: block;
          color: var(--muted);
          font-size: 12px;
          font-weight: 800;
          margin-top: 4px;
        }

        .zd-store-links {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px;
        }

        .zd-store-link {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 44px;
          border-radius: 8px;
          overflow: hidden;
          background: #071528;
          border: 1px solid rgba(7,21,40,0.16);
          box-shadow: 0 14px 30px rgba(7,21,40,0.14);
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }

        .zd-store-link:hover {
          transform: translateY(-1px);
          box-shadow: 0 18px 36px rgba(7,21,40,0.18);
        }

        .zd-store-link-disabled {
          cursor: default;
          opacity: 0.62;
          filter: grayscale(0.2);
        }

        .zd-store-link-disabled:hover {
          transform: none;
          box-shadow: 0 14px 30px rgba(7,21,40,0.14);
        }

        .zd-store-link img {
          display: block;
          height: 44px;
          width: auto;
          max-width: 150px;
          object-fit: contain;
        }

        .zd-metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 34px; max-width: 620px; }
        .zd-metric { background: rgba(255,255,255,0.78); border: 1px solid rgba(219,231,239,0.95); border-radius: 8px; padding: 16px; }
        .zd-metric strong { display: block; color: var(--teal-dark); font-size: 22px; font-weight: 1000; }
        .zd-metric span { display: block; color: var(--muted); font-size: 12px; font-weight: 800; margin-top: 4px; }

        .zd-visual {
          position: relative;
          min-height: 590px;
          display: grid;
          place-items: center;
        }

        .zd-map-board {
          position: relative;
          width: min(500px, 92vw);
          aspect-ratio: 1 / 1;
          border-radius: 8px;
          border: 1px solid rgba(0,168,168,0.22);
          background:
            linear-gradient(90deg, rgba(0,168,168,0.08) 1px, transparent 1px),
            linear-gradient(0deg, rgba(0,168,168,0.08) 1px, transparent 1px),
            radial-gradient(circle at 18% 24%, rgba(0,168,168,0.20), transparent 18%),
            radial-gradient(circle at 78% 70%, rgba(6,21,34,0.10), transparent 24%),
            #ffffff;
          background-size: 52px 52px, 52px 52px, auto, auto, auto;
          box-shadow: 0 30px 70px rgba(7,21,40,0.12);
          overflow: hidden;
        }

        .zd-map-board::before {
          content: "";
          position: absolute;
          inset: 52px 42px;
          border: 4px dashed rgba(0,168,168,0.38);
          border-inline-start-color: transparent;
          border-bottom-color: rgba(0,168,168,0.16);
          border-radius: 46% 54% 42% 58%;
          transform: rotate(-14deg);
        }

        .zd-pin {
          position: absolute;
          width: 52px;
          height: 52px;
          border-radius: 50% 50% 50% 8px;
          background: linear-gradient(145deg, var(--teal), #06c6bf);
          transform: rotate(-45deg);
          box-shadow: 0 18px 34px rgba(0,168,168,0.28);
        }

        .zd-pin::after {
          content: "";
          position: absolute;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: #fff;
          top: 17px;
          left: 17px;
        }

        .zd-pin.one { top: 54px; right: 70px; }
        .zd-pin.two { bottom: 58px; left: 76px; transform: rotate(-45deg) scale(0.82); opacity: 0.75; }

        .zd-card-stack {
          position: absolute;
          width: min(360px, 76vw);
          display: grid;
          gap: 12px;
        }

        .zd-dispatch-card {
          background: rgba(255,255,255,0.94);
          border: 1px solid var(--line);
          border-radius: 8px;
          padding: 18px;
          box-shadow: 0 16px 34px rgba(7,21,40,0.10);
        }

        .zd-dispatch-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 14px;
        }

        .zd-dispatch-head strong { font-size: 17px; font-weight: 1000; }
        .zd-status-pill { color: var(--teal-dark); background: rgba(0,168,168,0.10); border-radius: 999px; padding: 6px 10px; font-size: 12px; font-weight: 900; }
        .zd-route-line { height: 8px; border-radius: 999px; background: linear-gradient(90deg, var(--teal), rgba(0,168,168,0.10)); margin: 12px 0; }
        .zd-dispatch-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
        .zd-mini-cell { background: #f8fcff; border: 1px solid #e8f1f6; border-radius: 8px; padding: 12px 8px; text-align: center; }
        .zd-mini-cell b { display: block; color: var(--ink); font-size: 14px; }
        .zd-mini-cell span { color: var(--muted); font-size: 11px; font-weight: 800; }

        .zd-side-note {
          position: absolute;
          z-index: 3;
          background: #061522;
          color: #fff;
          border-radius: 8px;
          padding: 16px 18px;
          box-shadow: 0 18px 34px rgba(7,21,40,0.20);
          font-weight: 900;
        }

        .zd-side-note small { display: block; color: rgba(255,255,255,0.68); margin-top: 5px; font-size: 12px; }
        .zd-side-note.one { top: 68px; left: 18px; }
        .zd-side-note.two { bottom: 86px; right: 8px; background: #fff; color: var(--ink); border: 1px solid var(--line); }
        .zd-side-note.two small { color: var(--muted); }

        .zd-section { padding: 86px 0; }
        .zd-section-title { text-align: center; max-width: 760px; margin: 0 auto 42px; }
        .zd-section-title h2 { margin: 0; font-size: clamp(28px, 4vw, 48px); line-height: 1.25; font-weight: 1000; }
        .zd-section-title p { color: var(--muted); font-size: 16px; line-height: 1.9; margin-top: 12px; font-weight: 700; }

        .zd-feature-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
        .zd-feature { background: #fff; border: 1px solid var(--line); border-radius: 8px; padding: 24px; min-height: 178px; }
        .zd-feature-icon { width: 48px; height: 48px; border-radius: 8px; display: grid; place-items: center; background: rgba(0,168,168,0.1); color: var(--teal-dark); font-weight: 1000; margin-bottom: 18px; }
        .zd-feature h3 { margin: 0 0 10px; font-size: 18px; font-weight: 1000; }
        .zd-feature p { color: var(--muted); line-height: 1.85; font-weight: 700; font-size: 14px; }

        .zd-landmarks {
          position: relative;
          background:
            radial-gradient(circle at 16% 18%, rgba(0,168,168,0.09), transparent 24%),
            radial-gradient(circle at 86% 76%, rgba(0,168,168,0.08), transparent 28%),
            linear-gradient(180deg, #ffffff 0%, #f8fcff 100%);
          overflow: hidden;
        }

        .zd-landmarks::before {
          content: "";
          position: absolute;
          left: -10%;
          right: -10%;
          top: 34%;
          height: 210px;
          border-top: 3px dashed rgba(0,168,168,0.16);
          border-radius: 50%;
          transform: rotate(-7deg);
          pointer-events: none;
        }

        .zd-landmarks::after {
          content: "";
          position: absolute;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: var(--teal);
          left: 21%;
          top: 39%;
          box-shadow:
            430px 110px 0 rgba(0,168,168,0.52),
            720px -18px 0 rgba(0,168,168,0.34);
          pointer-events: none;
        }

        .zd-coverage-frame {
          position: relative;
          z-index: 1;
          display: grid;
          grid-template-columns: minmax(0, 0.95fr) minmax(360px, 1.05fr);
          gap: 34px;
          align-items: center;
          min-height: 540px;
        }

        .zd-coverage-copy {
          background: rgba(255,255,255,0.76);
          border: 1px solid rgba(219,231,239,0.84);
          border-radius: 8px;
          padding: 28px;
          box-shadow: 0 18px 42px rgba(7,21,40,0.07);
          backdrop-filter: blur(10px);
        }

        .zd-coverage-copy h2 {
          margin: 0;
          font-size: clamp(28px, 4vw, 48px);
          line-height: 1.25;
          font-weight: 1000;
        }

        .zd-coverage-copy p {
          color: var(--muted);
          line-height: 1.9;
          font-size: 16px;
          font-weight: 700;
          margin: 14px 0 0;
        }

        .zd-coverage-tags {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 22px;
        }

        .zd-coverage-tags span {
          border: 1px solid rgba(0,168,168,0.22);
          background: rgba(0,168,168,0.08);
          color: var(--teal-dark);
          border-radius: 999px;
          padding: 8px 12px;
          font-size: 13px;
          font-weight: 900;
        }

        .zd-landmark-scene {
          position: relative;
          min-height: 440px;
          border-radius: 8px;
          overflow: hidden;
          isolation: isolate;
        }

        .zd-landmark-float {
          position: absolute;
          object-fit: contain;
          mix-blend-mode: multiply;
          pointer-events: none;
          user-select: none;
        }

        .zd-landmark-float.baghdad {
          width: min(520px, 96%);
          right: 0;
          bottom: -20px;
          opacity: 0.15;
          filter: grayscale(0.35);
        }

        .zd-landmark-float.erbil {
          width: min(300px, 58%);
          left: 7%;
          top: 10px;
          opacity: 0.22;
          transform: rotate(-4deg);
        }

        .zd-landmark-float.babylon {
          width: min(260px, 52%);
          right: 10%;
          top: 96px;
          opacity: 0.18;
          transform: rotate(3deg);
        }

        .zd-landmark-float.basra {
          width: min(190px, 34%);
          left: 13%;
          bottom: 54px;
          opacity: 0.28;
        }

        .zd-landmark-label {
          position: absolute;
          right: 18px;
          top: 22px;
          z-index: 2;
          background: #061522;
          color: #fff;
          border-radius: 8px;
          padding: 14px 16px;
          box-shadow: 0 18px 34px rgba(7,21,40,0.16);
          font-weight: 1000;
        }

        .zd-landmark-label small {
          display: block;
          margin-top: 4px;
          color: rgba(255,255,255,0.66);
          font-size: 12px;
        }

        .zd-ops-band { background: #061522; color: #fff; }
        .zd-ops-band .zd-section-title p { color: rgba(255,255,255,0.68); }
        .zd-ops-grid { display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 18px; align-items: stretch; }
        .zd-ops-panel { border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; background: rgba(255,255,255,0.06); padding: 24px; }
        .zd-ops-panel h3 { margin: 0 0 14px; font-size: 22px; font-weight: 1000; }
        .zd-ops-panel p { color: rgba(255,255,255,0.72); line-height: 1.9; font-weight: 700; }
        .zd-ops-list { display: grid; gap: 12px; }
        .zd-ops-item { display: flex; justify-content: space-between; gap: 12px; padding: 14px; border-radius: 8px; background: rgba(255,255,255,0.08); font-weight: 900; }
        .zd-ops-item span { color: rgba(255,255,255,0.62); }

        .zd-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
        .zd-step { border: 1px solid var(--line); border-radius: 8px; padding: 26px; background: #fff; }
        .zd-step-num { width: 38px; height: 38px; border-radius: 999px; display: grid; place-items: center; background: var(--ink); color: #fff; font-weight: 1000; margin-bottom: 18px; }
        .zd-step h3 { margin: 0 0 10px; font-size: 19px; font-weight: 1000; }
        .zd-step p { color: var(--muted); line-height: 1.85; font-weight: 700; font-size: 14px; }

        .zd-contact { background: linear-gradient(135deg, rgba(0,168,168,0.1), rgba(255,255,255,1)); }
        .zd-contact-panel {
          position: relative;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 22px;
          align-items: center;
          background: #fff;
          border: 1px solid var(--line);
          border-radius: 8px;
          padding: 28px;
          overflow: hidden;
        }
        .zd-contact-panel > * { position: relative; z-index: 1; }
        .zd-contact-landmark {
          position: absolute;
          left: 22px;
          bottom: -18px;
          width: min(320px, 34vw);
          opacity: 0.11;
          mix-blend-mode: multiply;
          pointer-events: none;
        }
        .zd-contact-list { display: grid; gap: 12px; }
        .zd-contact-item { display: flex; justify-content: space-between; gap: 12px; border-bottom: 1px solid #eef4f8; padding: 12px 0; color: var(--muted); font-weight: 800; }
        .zd-contact-item strong { color: var(--ink); }
        .zd-footer { background: #061522; color: rgba(255,255,255,0.72); padding: 28px 0; }
        .zd-footer-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
        .zd-footer a { color: #fff; text-decoration: none; font-weight: 800; margin-inline-start: 16px; }

        @media (max-width: 980px) {
          .zd-links { display: none; }
          .zd-hero-grid { grid-template-columns: 1fr; gap: 24px; }
          .zd-visual { min-height: 520px; }
          .zd-feature-grid, .zd-steps, .zd-contact-panel, .zd-ops-grid, .zd-coverage-frame { grid-template-columns: 1fr; }
          .zd-metrics { grid-template-columns: 1fr; }
          .zd-hero-landmark { width: 62vw; opacity: 0.07; }
        }

        @media (max-width: 560px) {
          .zd-shell { width: min(100% - 20px, 1180px); }
          .zd-nav-inner { min-height: 64px; }
          .zd-actions .zd-btn-light { display: none; }
          .zd-hero { padding-top: 34px; }
          .zd-hero h1 { font-size: clamp(30px, 10vw, 42px); }
          .zd-hero h1 span { font-size: clamp(22px, 7vw, 30px); }
          .zd-visual { min-height: 430px; }
          .zd-map-board { width: min(420px, 94vw); }
          .zd-side-note { display: none; }
          .zd-card-stack { width: min(340px, 82vw); }
          .zd-dispatch-grid { grid-template-columns: 1fr; }
          .zd-hero-actions .zd-btn { width: 100%; }
          .zd-download-block { align-items: stretch; }
          .zd-download-copy { width: 100%; }
          .zd-store-links { width: 100%; }
          .zd-store-link { flex: 1 1 150px; }
          .zd-section { padding: 58px 0; }
          .zd-coverage-copy { padding: 22px; }
          .zd-landmark-scene { min-height: 320px; }
          .zd-landmark-float.baghdad { width: 112%; right: -10%; }
          .zd-landmark-float.erbil { width: 58%; left: -2%; }
          .zd-landmark-float.babylon { width: 56%; right: 3%; top: 74px; }
          .zd-landmark-float.basra { width: 38%; bottom: 34px; }
          .zd-contact-landmark { display: none; }
        }
      `}</style>

      <header className="zd-nav">
        <div className="zd-shell zd-nav-inner">
          <a className="zd-brand" href="#top" aria-label={settings.platformName}>
            <img className="zd-brand-mark" src="/zone-logo.png" alt="" />
            <span>{settings.platformName}</span>
          </a>
          <nav className="zd-links" aria-label="روابط الصفحة">
            <a href="#features">المميزات</a>
            <a href="#ops">التشغيل</a>
            <a href="#workflow">طريقة العمل</a>
            <a href="#contact">التواصل</a>
          </nav>
          <div className="zd-actions">
            <a className="zd-btn zd-btn-primary" href={whatsappUrl} target="_blank" rel="noreferrer">
              {settings.landingPrimaryCta}
            </a>
          </div>
        </div>
      </header>

      <section id="top" className="zd-hero">
        <img className="zd-hero-landmark" src="/landmarks/بغداد.png" alt="" aria-hidden="true" />
        <div className="zd-shell zd-hero-grid">
          <div>
            <h1>
              {settings.landingHeroTitle}
              <span>{settings.landingHeroSubtitle}</span>
            </h1>
            <p>{settings.landingHeroDescription}</p>
            <div className="zd-hero-actions">
              <a className="zd-btn zd-btn-primary" href={whatsappUrl} target="_blank" rel="noreferrer">
                {settings.landingPrimaryCta}
              </a>
              <a className="zd-btn zd-btn-light" href="#contact">
                {settings.landingSecondaryCta}
              </a>
            </div>
            {renderStoreButtons()}
            <div className="zd-metrics">
              <div className="zd-metric"><strong>24/7</strong><span>متابعة وتشغيل</span></div>
              <div className="zd-metric"><strong>GPS</strong><span>تتبع مباشر</span></div>
              <div className="zd-metric"><strong>IQ</strong><span>محافظات العراق</span></div>
            </div>
          </div>

          <div className="zd-visual" aria-hidden="true">
            <div className="zd-map-board">
              <span className="zd-pin one" />
              <span className="zd-pin two" />
            </div>
            <div className="zd-card-stack">
              <div className="zd-dispatch-card">
                <div className="zd-dispatch-head">
                  <strong>طلب جديد #248975</strong>
                  <span className="zd-status-pill">قيد البحث</span>
                </div>
                <div className="zd-route-line" />
                <div className="zd-dispatch-grid">
                  <div className="zd-mini-cell"><b>3 د</b><span>زمن البث</span></div>
                  <div className="zd-mini-cell"><b>GPS</b><span>تتبع</span></div>
                  <div className="zd-mini-cell"><b>آمن</b><span>محفظة</span></div>
                </div>
              </div>
              <div className="zd-dispatch-card">
                <div className="zd-dispatch-head">
                  <strong>سائق قريب</strong>
                  <span className="zd-status-pill">متاح</span>
                </div>
                <div className="zd-route-line" style={{ width: '72%' }} />
              </div>
            </div>
            <div className="zd-side-note one">تسجيل سريع<small>للمطاعم والمتاجر</small></div>
            <div className="zd-side-note two">طلب كابتن<small>ومتابعة حالة الطلب</small></div>
          </div>
        </div>
      </section>

      <section id="features" className="zd-section">
        <div className="zd-shell">
          <div className="zd-section-title">
            <h2>كل ما يحتاجه صاحب العمل لإرسال الطلبات بثقة</h2>
            <p>واجهة واضحة للمطعم، تطبيق عملي للسائق، ولوحة إدارة تضبط المحافظات والأسعار والمحاسبة.</p>
          </div>
          <div className="zd-feature-grid">
            {featureItems.map((item, index) => (
              <article className="zd-feature" key={item.title}>
                <div className="zd-feature-icon">{index + 1}</div>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="ops" className="zd-section zd-ops-band">
        <div className="zd-shell">
          <div className="zd-section-title">
            <h2>تشغيل واضح من لوحة واحدة</h2>
            <p>بدل متابعة الطلبات يدويًا، يجمع زون دليفري بين إنشاء الطلب، بثه للسائقين، التتبع، والمحاسبة في مسار واحد.</p>
          </div>
          <div className="zd-ops-grid">
            <div className="zd-ops-panel">
              <h3>منصة مصممة للعمل اليومي</h3>
              <p>
                يستطيع الشريك إنشاء الطلب بسرعة، بينما تتولى المنصة اختيار السائقين ضمن المحافظة ونطاق البحث.
                وتبقى حالة الطلب واضحة حتى لحظة التسليم.
              </p>
            </div>
            <div className="zd-ops-panel">
              <div className="zd-ops-list">
                <div className="zd-ops-item"><strong>إنشاء الطلب</strong><span>دقائق</span></div>
                <div className="zd-ops-item"><strong>بث للسائقين</strong><span>تلقائي</span></div>
                <div className="zd-ops-item"><strong>تتبع حي</strong><span>GPS</span></div>
                <div className="zd-ops-item"><strong>محاسبة واضحة</strong><span>تقارير</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="zd-section zd-landmarks">
        <div className="zd-shell">
          <div className="zd-coverage-frame">
            <div className="zd-coverage-copy">
              <h2>نصل بين شركاء العمل والسائقين داخل محافظات العراق</h2>
              <p>
                حضور بصري مستوحى من المدن العراقية، مع نظام تشغيل يراعي المحافظات والمناطق ونطاقات التوصيل بدل عرض الصور كمعرض منفصل.
              </p>
              <div className="zd-coverage-tags">
                <span>محافظات متعددة</span>
                <span>تسعير حسب المنطقة</span>
                <span>تتبع مباشر</span>
                <span>إدارة مركزية</span>
              </div>
            </div>
            <div className="zd-landmark-scene" aria-hidden="true">
              <img className="zd-landmark-float baghdad" src="/landmarks/بغداد.png" alt="" loading="lazy" />
              <img className="zd-landmark-float erbil" src="/landmarks/اربيل.png" alt="" loading="lazy" />
              <img className="zd-landmark-float babylon" src="/landmarks/بابل.png" alt="" loading="lazy" />
              <img className="zd-landmark-float basra" src="/landmarks/البصره.png" alt="" loading="lazy" />
              <div className="zd-landmark-label">تغطية محلية<small>هوية عراقية داخل التصميم</small></div>
            </div>
          </div>
        </div>
      </section>

      <section id="workflow" className="zd-section">
        <div className="zd-shell">
          <div className="zd-section-title">
            <h2>من الطلب إلى التسليم في مسار واضح</h2>
            <p>كل خطوة في النظام مصممة لتقليل الأخطاء وتسريع التواصل بين المطعم والسائق والإدارة.</p>
          </div>
          <div className="zd-steps">
            <article className="zd-step">
              <div className="zd-step-num">1</div>
              <h3>إدخال بيانات العميل</h3>
              <p>يسجل الشريك رقم العميل وقيمة الطلب والمنطقة من داخل التطبيق.</p>
            </article>
            <article className="zd-step">
              <div className="zd-step-num">2</div>
              <h3>البحث عن أقرب سائق</h3>
              <p>يتم بث الطلب للسائقين المتاحين حسب المحافظة ونطاق البحث.</p>
            </article>
            <article className="zd-step">
              <div className="zd-step-num">3</div>
              <h3>تتبع وتسليم</h3>
              <p>يتابع الشريك حالة الطلب حتى الاستلام والتوصيل النهائي للزبون.</p>
            </article>
          </div>
        </div>
      </section>

      <section id="contact" className="zd-section zd-contact">
        <div className="zd-shell">
          <div className="zd-contact-panel">
            <img className="zd-contact-landmark" src="/landmarks/النجف.png" alt="" aria-hidden="true" loading="lazy" />
            <div>
              <div className="zd-section-title" style={{ textAlign: 'right', margin: 0 }}>
                <h2>جاهز لتشغيل التوصيل؟</h2>
                <p>تواصل معنا لتفعيل محافظتك أو ربط مطعمك ومتجرك بمنصة زون دليفري.</p>
              </div>
              <div className="zd-hero-actions">
                <a className="zd-btn zd-btn-primary" href={whatsappUrl} target="_blank" rel="noreferrer">واتساب مباشر</a>
                {settings.landingRestaurantAppUrl && (
                  <a className="zd-btn zd-btn-light" href={settings.landingRestaurantAppUrl} target="_blank" rel="noreferrer">تطبيق الشركاء</a>
                )}
                {settings.landingDriverAppUrl && (
                  <a className="zd-btn zd-btn-light" href={settings.landingDriverAppUrl} target="_blank" rel="noreferrer">تطبيق السائق</a>
                )}
              </div>
              {renderStoreButtons()}
            </div>
            <div className="zd-contact-list">
              <div className="zd-contact-item"><span>الهاتف</span><strong>{settings.landingContactPhone}</strong></div>
              <div className="zd-contact-item"><span>البريد الإلكتروني</span><strong>{settings.landingContactEmail}</strong></div>
              <div className="zd-contact-item"><span>النطاق</span><strong>{settings.landingAddress}</strong></div>
            </div>
          </div>
        </div>
      </section>

      <footer className="zd-footer">
        <div className="zd-shell zd-footer-row">
          <span>© {new Date().getFullYear()} {settings.platformName}. جميع الحقوق محفوظة.</span>
          <span>
            <a href="/privacy">سياسة الخصوصية</a>
            <a href="/terms">شروط الاستخدام</a>
            <a href="/delete-account">حذف الحساب</a>
          </span>
        </div>
      </footer>
    </main>
  );
}
