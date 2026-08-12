import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { BottomNav } from './components/layout/BottomNav';
import { DesktopNav } from './components/layout/DesktopNav';
import { useDataSync } from './hooks/useDataSync';

const HomePage = React.lazy(() => import('./pages/HomePage/HomePage').then(m => ({ default: m.HomePage })));
const CitySearchPage = React.lazy(() => import('./pages/CitySearchPage/CitySearchPage').then(m => ({ default: m.CitySearchPage })));
const PreferencePage = React.lazy(() => import('./pages/PreferencePage/PreferencePage').then(m => ({ default: m.PreferencePage })));
const GuideResultPage = React.lazy(() => import('./pages/GuideResultPage/GuideResultPage').then(m => ({ default: m.GuideResultPage })));
const PoiDetailPage = React.lazy(() => import('./pages/PoiDetailPage/PoiDetailPage').then(m => ({ default: m.PoiDetailPage })));
const FavoritesPage = React.lazy(() => import('./pages/FavoritesPage/FavoritesPage').then(m => ({ default: m.FavoritesPage })));
const MapPage = React.lazy(() => import('./pages/MapPage/MapPage').then(m => ({ default: m.MapPage })));
const AuthPage = React.lazy(() => import('./pages/AuthPage/AuthPage').then(m => ({ default: m.AuthPage })));
const ForgotPasswordPage = React.lazy(() => import('./pages/ForgotPasswordPage/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = React.lazy(() => import('./pages/ResetPasswordPage/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })));
const ProfilePage = React.lazy(() => import('./pages/ProfilePage/ProfilePage').then(m => ({ default: m.ProfilePage })));
const TripReviewPage = React.lazy(() => import('./pages/TripReviewPage/TripReviewPage').then(m => ({ default: m.TripReviewPage })));
const TravelCalendarPage = React.lazy(() => import('./pages/TravelCalendarPage/TravelCalendarPage').then(m => ({ default: m.TravelCalendarPage })));
const MyReviewsPage = React.lazy(() => import('./pages/MyReviewsPage/MyReviewsPage').then(m => ({ default: m.MyReviewsPage })));
const NotificationsPage = React.lazy(() => import('./pages/NotificationsPage/NotificationsPage').then(m => ({ default: m.NotificationsPage })));
const AccountSettingsPage = React.lazy(() => import('./pages/AccountSettingsPage/AccountSettingsPage').then(m => ({ default: m.AccountSettingsPage })));
const PrivacySecurityPage = React.lazy(() => import('./pages/PrivacySecurityPage/PrivacySecurityPage').then(m => ({ default: m.PrivacySecurityPage })));
const HelpFeedbackPage = React.lazy(() => import('./pages/HelpFeedbackPage/HelpFeedbackPage').then(m => ({ default: m.HelpFeedbackPage })));
const TripsPage = React.lazy(() => import('./pages/TripsPage/TripsPage').then(m => ({ default: m.TripsPage })));
const TripImportPage = React.lazy(() => import('./pages/TripImportPage/TripImportPage').then(m => ({ default: m.TripImportPage })));
const SharedTripPage = React.lazy(() => import('./pages/SharedTripPage/SharedTripPage').then(m => ({ default: m.SharedTripPage })));
const TripManagePage = React.lazy(() => import('./pages/TripManagePage/TripManagePage').then(m => ({ default: m.TripManagePage })));
const AdminPage = React.lazy(() => import('./pages/AdminPage/AdminPage').then(m => ({ default: m.AdminPage })));
const AdminLoginPage = React.lazy(() => import('./pages/AdminLoginPage/AdminLoginPage').then(m => ({ default: m.AdminLoginPage })));

/** Global fixed background layer with landscape image + dark overlay */
const BackgroundLayer: React.FC = () => {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none">
      {/* Landscape background image */}
      <img
        src="https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=1920&q=80"
        alt=""
        className="w-full h-full object-cover"
        onError={(e) => {
          // Fallback: use a gradient if image fails to load
          (e.target as HTMLImageElement).style.display = 'none';
        }}
      />
      {/* Gradient overlay: darker at top/bottom for nav readability, lighter in middle */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0B0D17]/80 via-[#0B0D17]/50 to-[#0B0D17]/85" />
      {/* Subtle noise texture for depth */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' /%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' /%3E%3C/svg%3E")`,
        }}
      />
    </div>
  );
};

const PageWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      className="relative z-10"
    >
      {children}
    </motion.div>
  );
};

const AppRoutes: React.FC = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<PageWrapper><HomePage /></PageWrapper>} />
        <Route path="/search" element={<PageWrapper><CitySearchPage /></PageWrapper>} />
        <Route path="/preferences" element={<PageWrapper><PreferencePage /></PageWrapper>} />
        <Route path="/guide" element={<Navigate to="/trips" replace />} />
        <Route path="/trips" element={<PageWrapper><TripsPage /></PageWrapper>} />
        <Route path="/trips/import" element={<PageWrapper><TripImportPage /></PageWrapper>} />
        <Route path="/trips/:tripId" element={<PageWrapper><GuideResultPage /></PageWrapper>} />
        <Route path="/trips/:tripId/map" element={<PageWrapper><MapPage /></PageWrapper>} />
        <Route path="/trips/:tripId/manage" element={<PageWrapper><TripManagePage /></PageWrapper>} />
        <Route path="/share/:shareToken" element={<PageWrapper><SharedTripPage /></PageWrapper>} />
        <Route path="/share/:shareToken/map" element={<PageWrapper><MapPage /></PageWrapper>} />
        <Route path="/poi/:poiId" element={<PageWrapper><PoiDetailPage /></PageWrapper>} />
        <Route path="/favorites" element={<PageWrapper><FavoritesPage /></PageWrapper>} />
        <Route path="/map" element={<PageWrapper><MapPage /></PageWrapper>} />
        <Route path="/auth" element={<PageWrapper><AuthPage /></PageWrapper>} />
        <Route path="/forgot-password" element={<PageWrapper><ForgotPasswordPage /></PageWrapper>} />
        <Route path="/reset-password" element={<PageWrapper><ResetPasswordPage /></PageWrapper>} />
        <Route path="/profile" element={<PageWrapper><ProfilePage /></PageWrapper>} />
        <Route path="/trip-review" element={<PageWrapper><TripReviewPage /></PageWrapper>} />
        <Route path="/travel-calendar" element={<PageWrapper><TravelCalendarPage /></PageWrapper>} />
        <Route path="/reviews" element={<PageWrapper><MyReviewsPage /></PageWrapper>} />
        <Route path="/notifications" element={<PageWrapper><NotificationsPage /></PageWrapper>} />
        <Route path="/account-settings" element={<PageWrapper><AccountSettingsPage /></PageWrapper>} />
        <Route path="/privacy" element={<PageWrapper><PrivacySecurityPage /></PageWrapper>} />
        <Route path="/help" element={<PageWrapper><HelpFeedbackPage /></PageWrapper>} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin/*" element={<AdminPage />} />
      </Routes>
    </AnimatePresence>
  );
};

const LoadingFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
  </div>
);

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[App] 页面渲染失败:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="relative z-20 min-h-screen flex items-center justify-center px-6 text-center">
        <div className="max-w-md rounded-2xl border border-white/10 bg-black/60 p-6 backdrop-blur-xl">
          <h1 className="text-xl font-bold text-white">页面加载失败</h1>
          <p className="mt-2 text-sm text-white/60">检测到一条不完整的旧数据，请刷新后重试。</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-5 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-medium text-white"
          >
            重新加载
          </button>
        </div>
      </div>
    );
  }
}

const AppScaffold: React.FC = () => {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  return (
    <>
      {!isAdmin && <BackgroundLayer />}
      <Suspense fallback={<LoadingFallback />}>
        <AppRoutes />
      </Suspense>
      {!isAdmin && <DesktopNav />}
      {!isAdmin && <BottomNav />}
    </>
  );
};

function App() {
  // 全局数据同步：监听登录状态自动加载/清空用户数据
  useDataSync();

  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <AppScaffold />
      </BrowserRouter>
    </AppErrorBoundary>
  );
}

export default App;
