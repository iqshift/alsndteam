import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { SearchProvider } from './hooks/useSearch';
import { ToastProvider } from './hooks/useToast';
import Layout from './components/common/Layout';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import OrdersPage from './pages/OrdersPage';
import ZonesPage from './pages/ZonesPage';
import DriversPage from './pages/DriversPage';
import DriverDetailPage from './pages/DriverDetailPage';
import TrackingPage from './pages/TrackingPage';
import RestaurantsPage from './pages/RestaurantsPage';
import RestaurantDetailPage from './pages/RestaurantDetailPage';
import SubscriptionsPage from './pages/SubscriptionsPage';
import WalletPage from './pages/WalletPage';
import EmployeesPage from './pages/EmployeesPage';
import EmployeeDetailPage from './pages/EmployeeDetailPage';
import SupportPage from './pages/SupportPage';
import ReportsPage from './pages/ReportsPage';
import AuditLogPage from './pages/AuditLogPage';
import SettingsPage from './pages/SettingsPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import TermsOfUsePage from './pages/TermsOfUsePage';
import DeleteAccountPage from './pages/DeleteAccountPage';
import ProfilePage from './pages/ProfilePage';
import StaffPage from './pages/StaffPage';
import RestaurantZonePricingPage from './pages/RestaurantZonePricingPage';
import PlatformRevenuePage from './pages/PlatformRevenuePage';
import RegistrationRequestsPage from './pages/RegistrationRequestsPage';
import NotificationsPage from './pages/NotificationsPage';
import GovernoratesPage from './pages/GovernoratesPage';
import SettlementsPage from './pages/SettlementsPage';
import SettlementReportsPage from './pages/SettlementReportsPage';
import BannersPage from './pages/BannersPage';

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error('Unhandled React Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: '#f8fafc', padding: 20, direction: 'rtl', fontFamily: 'sans-serif' }}>
          <div style={{ background: '#fff', padding: 40, borderRadius: 20, boxShadow: '0 10px 30px rgba(0,0,0,0.08)', textAlign: 'center', maxWidth: 480 }}>
            <h2 style={{ color: '#1e293b', marginBottom: 12 }}>حدث تحديث في المنصة</h2>
            <p style={{ color: '#64748b', marginBottom: 20, fontSize: 14 }}>تم تحديث بيانات الواجهة تلقائياً. يرجى إعادة تحميل الصفحة.</p>
            <button onClick={() => window.location.reload()} style={{ background: '#b1124d', color: '#fff', border: 'none', padding: '12px 24px', borderRadius: 10, fontWeight: 'bold', cursor: 'pointer', fontSize: 14 }}>
              تحديث الصفحة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-screen">جاري التحميل...</div>;
  if (!user) return <Navigate to="/home" />;
  return <>{children}</>;
}

function DashboardIndexRoute() {
  const { user, activeGovernorateId } = useAuth();
  if (user?.isSuperAdmin && activeGovernorateId === 'all') {
    return <GovernoratesPage />;
  }
  return <OrdersPage />;
}

function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <SearchProvider>
            <BrowserRouter>
            <Routes>
              <Route path="/home" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage targetApp="restaurant" />} />
              <Route path="/privacy/restaurant" element={<PrivacyPolicyPage targetApp="restaurant" />} />
              <Route path="/privacy-restaurant" element={<PrivacyPolicyPage targetApp="restaurant" />} />
              <Route path="/privacy/driver" element={<PrivacyPolicyPage targetApp="driver" />} />
              <Route path="/privacy-driver" element={<PrivacyPolicyPage targetApp="driver" />} />

              <Route path="/terms" element={<TermsOfUsePage targetApp="restaurant" />} />
              <Route path="/terms/restaurant" element={<TermsOfUsePage targetApp="restaurant" />} />
              <Route path="/terms-restaurant" element={<TermsOfUsePage targetApp="restaurant" />} />
              <Route path="/terms/driver" element={<TermsOfUsePage targetApp="driver" />} />
              <Route path="/terms-driver" element={<TermsOfUsePage targetApp="driver" />} />
              <Route path="/delete-account" element={<DeleteAccountPage />} />
              <Route path="/delate-account" element={<DeleteAccountPage />} />
              <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
                <Route index element={<DashboardIndexRoute />} />
                <Route path="orders" element={<OrdersPage />} />
                <Route path="governorates" element={<GovernoratesPage />} />
                <Route path="zones" element={<ZonesPage />} />
                <Route path="drivers" element={<DriversPage />} />
                <Route path="drivers/:id" element={<DriverDetailPage />} />
                <Route path="tracking" element={<TrackingPage />} />
                <Route path="restaurants" element={<RestaurantsPage />} />
                <Route path="restaurants/:id" element={<RestaurantDetailPage />} />
                <Route path="registration-requests" element={<RegistrationRequestsPage />} />
                <Route path="subscriptions" element={<SubscriptionsPage />} />
                <Route path="wallet" element={<WalletPage />} />
                <Route path="employees" element={<EmployeesPage />} />
                <Route path="employees/:id" element={<EmployeeDetailPage />} />
                <Route path="support" element={<SupportPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="platform-revenue" element={<PlatformRevenuePage />} />
                <Route path="audit" element={<AuditLogPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="staff" element={<StaffPage />} />
                <Route path="zone-pricing" element={<RestaurantZonePricingPage />} />
                <Route path="settlements" element={<SettlementsPage />} />
                <Route path="settlement-reports" element={<SettlementReportsPage />} />
                <Route path="banners" element={<BannersPage />} />
              </Route>
              <Route path="/tracking-fullscreen" element={<ProtectedRoute><TrackingPage fullscreen={true} /></ProtectedRoute>} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes>
            </BrowserRouter>
          </SearchProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
