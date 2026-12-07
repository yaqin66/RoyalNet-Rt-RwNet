import { useEffect, useState } from 'react';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { DashboardHome } from '../pages/DashboardHome';
import { PlansPage } from '../pages/PlansPage';
import { CustomersPage } from '../pages/CustomersPage';
import { InvoicesPage } from '../pages/InvoicesPage';
import { PaymentsPage } from '../pages/PaymentsPage';
import { NetworkPage } from '../pages/NetworkPage';
import { NetworkMonitorPage } from '../pages/NetworkMonitorPage';
import { PppoePage } from '../pages/PppoePage';
import { SuspensionsPage } from '../pages/SuspensionsPage';
import { SpeedBoostPage } from '../pages/SpeedBoostPage';
import { OltPage } from '../pages/OltPage';
import { TicketsPage } from '../pages/TicketsPage';
import { InventoryPage } from '../pages/InventoryPage';
import { AgentsPage } from '../pages/AgentsPage';
import { TopologyMapPage } from '../pages/TopologyGisPage.tsx';
import { WhatsAppGatewayPage } from '../pages/WhatsAppGatewayPage';
import { ProfitLossPage } from '../pages/ProfitLossPage';

const MENU_TO_PATH: Record<string, string> = {
  dashboard: '/dashboard',
  customers: '/datapelangganftth',
  plans: '/profilbandwidth',
  invoices: '/daftartagihan',
  payments: '/riwayatpembayaran',
  network: '/mikrotik',
  'network-monitor': '/telemetri',
  pppoe: '/sesiaktif',
  'pppoe-traffic': '/trafficmonitor',
  'pppoe-suspensions': '/isolir',
  'pppoe-boost': '/speedboost',
  olt: '/oltmonitoring',
  tickets: '/pendaftarandantiket',
  inventory: '/inventaris',
  agents: '/komisiagen',
  'topology-gis': '/topologigis',
  'whatsapp-gateway': '/whatsappgateway',
  'profit-loss': '/labarugi',
};

const PATH_TO_MENU: Record<string, string> = Object.fromEntries(
  Object.entries(MENU_TO_PATH).map(([key, path]) => [path, key]),
);

function resolveMenuFromLocation(): string {
  if (typeof window === 'undefined') return 'dashboard';
  const cleanPath = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (!cleanPath || cleanPath === '') return 'dashboard';
  if (PATH_TO_MENU[cleanPath]) return PATH_TO_MENU[cleanPath];
  const slug = cleanPath.replace(/^\//, '');
  return slug || 'dashboard';
}

export function DashboardLayout() {
  const [activeMenu, setActiveMenu] = useState<string>(() => resolveMenuFromLocation());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigateMenu = (menuKey: string) => {
    setActiveMenu(menuKey);
    const nextPath = MENU_TO_PATH[menuKey] ?? `/${menuKey.toLowerCase().replace(/[^a-z0-9-]/g, '')}`;
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({ menuKey }, '', nextPath);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const currentPath = window.location.pathname.replace(/\/+$/, '');
    if (currentPath === '' || currentPath === '/') {
      const targetPath = MENU_TO_PATH[activeMenu] ?? '/dashboard';
      window.history.replaceState({ menuKey: activeMenu }, '', targetPath);
    }

    const handlePopState = () => {
      setActiveMenu(resolveMenuFromLocation());
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const renderContent = () => {
    switch (activeMenu) {
      case 'dashboard':
        return <DashboardHome onNavigate={navigateMenu} />;
      case 'customers':
        return <CustomersPage />;
      case 'plans':
        return <PlansPage />;
      case 'invoices':
        return <InvoicesPage />;
      case 'payments':
        return <PaymentsPage />;
      case 'network':
        return <NetworkPage />;
      case 'network-monitor':
        return <NetworkMonitorPage />;
      case 'pppoe':
        return <PppoePage initialTab="active" />;
      case 'pppoe-traffic':
        return <PppoePage initialTab="traffic" />;
      case 'pppoe-suspensions':
        return <SuspensionsPage />;
      case 'pppoe-boost':
        return <SpeedBoostPage />;
      case 'olt':
        return <OltPage />;
      case 'tickets':
        return <TicketsPage />;
      case 'inventory':
        return <InventoryPage />;
      case 'agents':
        return <AgentsPage />;
      case 'topology-gis':
        return <TopologyMapPage />;
      case 'whatsapp-gateway':
        return <WhatsAppGatewayPage />;
      case 'profit-loss':
        return <ProfitLossPage />;
      default:
        return (
          <div className="surface p-8 text-center space-y-4">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-600/15 text-brand-600 dark:text-brand-300 border border-brand-200/80 dark:border-brand-600/30">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.8}
                  d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-ink-800 dark:text-ink-100 capitalize">
              Modul {activeMenu.replace(/-/g, ' ')}
            </h3>
            <p className="text-xs text-ink-500 dark:text-ink-400 max-w-md mx-auto leading-relaxed">
              Modul ini dijadwalkan pada roadmap implementasi berikutnya (Fase 5+).
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => navigateMenu('dashboard')}
                className="btn-secondary"
              >
                Kembali ke Ringkasan
              </button>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="h-screen overflow-hidden bg-ink-50 dark:bg-ink-900 text-ink-700 dark:text-ink-200 flex flex-col transition-colors duration-200">
      <Navbar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        <Sidebar
          activeMenu={activeMenu}
          onSelectMenu={navigateMenu}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
        <main className="flex-1 min-w-0 h-full overflow-y-auto">
          <div className="p-4 sm:p-6 lg:px-7 lg:py-6 w-full">
            {renderContent()}
          </div>
        </main>
      </div>
    </div>
  );
}