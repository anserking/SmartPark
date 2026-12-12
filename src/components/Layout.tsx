import { Link, Outlet, useLocation } from 'react-router-dom';
import { MapPin } from 'lucide-react';

import InstallButton from '@/components/InstallButton';
import OfflineBanner from '@/components/OfflineBanner';
import ThemeSwitch from '@/components/ThemeSwitch';

export default function Layout() {
  const location = useLocation();
  const isDashboard = location.pathname === '/dashboard';

  return (
    <div className="min-h-screen bg-background">
      <header className={`sp-header${isDashboard ? ' sp-header--desktop-only' : ''}`}>
        <Link to="/dashboard" className="sp-header-brand">
          <span className="sp-header-mark">
            <MapPin aria-hidden="true" />
          </span>
          <span className="sp-header-name">SmartPark</span>
        </Link>
        <div className="sp-header-actions">
          <InstallButton className="sp-theme-switch" />
          <ThemeSwitch />
        </div>
      </header>
      <OfflineBanner />
      <main
        className={
          isDashboard
            ? 'h-[100dvh] overflow-hidden lg:h-[calc(100dvh-3.5rem)]'
            : 'mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8'
        }
      >
        <Outlet />
      </main>
    </div>
  );
}
