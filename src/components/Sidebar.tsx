import { useState, useEffect } from 'react';
import { useAuth } from '../auth/AuthContext';

export interface SubMenuItem {
  id: string;
  label: string;
  permission?: string;
}

export interface MenuGroup {
  id: string;
  label: string;
  icon: string;
  permission?: string;
  children?: SubMenuItem[];
}

export function Sidebar({
  activeMenu,
  onSelectMenu,
  collapsed: controlledCollapsed,
  onToggleCollapse,
  mobileOpen: controlledMobileOpen,
  onCloseMobile,
}: {
  activeMenu: string;
  onSelectMenu: (id: string) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}) {
  const { can } = useAuth();
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const [internalMobileOpen, setInternalMobileOpen] = useState(false);

  const isCollapsed = controlledCollapsed ?? internalCollapsed;
  const isMobileOpen = controlledMobileOpen ?? internalMobileOpen;

  const handleToggleCollapse = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
    } else {
      setInternalCollapsed((prev) => !prev);
    }
  };

  const handleCloseMobile = () => {
    if (onCloseMobile) {
      onCloseMobile();
    } else {
      setInternalMobileOpen(false);
    }
  };

  const handleSelectItem = (id: string) => {
    onSelectMenu(id);
    handleCloseMobile();
  };

  const menuGroups: MenuGroup[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z',
    },
    {
      id: 'ppp-group',
      label: 'PPP / PPPoE',
      icon: 'M13 10V3L4 14h7v7l9-11h-7z',
      permission: 'network:read',
      children: [
        { id: 'pppoe', label: 'Sesi Aktif & Secrets', permission: 'network:read' },
        { id: 'plans', label: 'Profil Bandwidth (Paket)' },
        { id: 'pppoe-traffic', label: 'Traffic Monitor (Live Rate)', permission: 'network:read' },
        { id: 'pppoe-suspensions', label: 'Isolir & Auto-Suspend', permission: 'network:read' },
        { id: 'pppoe-boost', label: 'Speed Boost (On-Demand)', permission: 'network:read' },
      ],
    },
    {
      id: 'customers-group',
      label: 'Pelanggan',
      icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z',
      permission: 'customer:read',
      children: [
        { id: 'customers', label: 'Data Pelanggan FTTH', permission: 'customer:read' },
        { id: 'tickets', label: 'Pendaftaran & Tiket', permission: 'ticket:read' },
      ],
    },
    {
      id: 'billing-group',
      label: 'Billing & Keuangan',
      icon: 'M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2zM10 8.5a.5.5 0 11-1 0 .5.5 0 011 0zm5 5a.5.5 0 11-1 0 .5.5 0 011 0z',
      permission: 'invoice:read',
      children: [
        { id: 'invoices', label: 'Daftar Tagihan', permission: 'invoice:read' },
        { id: 'payments', label: 'Riwayat Pembayaran', permission: 'invoice:read' },
        { id: 'agents', label: 'Mitra & Komisi Agen', permission: 'wallet:read' },
        { id: 'whatsapp-gateway', label: 'WhatsApp & Auto-Reminder' },
        { id: 'profit-loss', label: 'Laporan Laba Rugi & OPEX' },
      ],
    },
    {
      id: 'infra-group',
      label: 'Jaringan & OLT',
      icon: 'M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01',
      permission: 'network:read',
      children: [
        { id: 'network', label: 'MikroTik Core & BNG', permission: 'network:read' },
        { id: 'network-monitor', label: 'Monitoring Telemetri', permission: 'network:read' },
        { id: 'olt', label: 'OLT & Redaman Optik', permission: 'olt:read' },
        { id: 'topology-gis', label: 'Peta Topologi & ODP (GIS)', permission: 'olt:read' },
        { id: 'inventory', label: 'Stok & Perangkat', permission: 'inventory:read' },
      ],
    },
  ];

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    'ppp-group': true,
    'customers-group': true,
    'billing-group': true,
    'infra-group': true,
  });

  useEffect(() => {
    for (const group of menuGroups) {
      if (group.children?.some((child) => child.id === activeMenu)) {
        setOpenGroups((prev) => ({ ...prev, [group.id]: true }));
      }
    }
  }, [activeMenu]);

  useEffect(() => {
    if (!isMobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileOpen]);

  const toggleGroup = (groupId: string, miniMode: boolean) => {
    if (miniMode) {
      if (onToggleCollapse) {
        onToggleCollapse();
      } else {
        setInternalCollapsed(false);
      }
      setOpenGroups((prev) => ({ ...prev, [groupId]: true }));
      return;
    }
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const isGroupVisible = (group: MenuGroup) => {
    if (group.permission && !can(group.permission)) return false;
    if (group.children) {
      return group.children.some((child) => !child.permission || can(child.permission));
    }
    return true;
  };

  const renderMenuList = (miniMode: boolean) => (
    <div className="space-y-1.5">
      {menuGroups.filter(isGroupVisible).map((group) => {
        if (!group.children) {
          const isActive = activeMenu === group.id;
          return (
            <button
              key={group.id}
              type="button"
              onClick={() => handleSelectItem(group.id)}
              title={miniMode ? group.label : undefined}
              className={`w-full flex items-center ${
                miniMode ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2'
              } rounded-xl text-xs font-medium transition ${
                isActive
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-ink-600 dark:text-ink-300 hover:text-ink-800 dark:hover:text-ink-100 hover:bg-ink-100/80 dark:hover:bg-ink-800/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <svg
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-ink-400 dark:text-ink-500'
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={group.icon} />
                </svg>
                {!miniMode && <span className="truncate">{group.label}</span>}
              </div>
            </button>
          );
        }

        const isOpen = !!openGroups[group.id];
        const hasActiveChild = group.children.some((c) => c.id === activeMenu);
        const visibleChildren = group.children.filter((c) => !c.permission || can(c.permission));
        if (visibleChildren.length === 0) return null;

        return (
          <div key={group.id} className="space-y-1">
            <button
              type="button"
              onClick={() => toggleGroup(group.id, miniMode)}
              title={miniMode ? group.label : undefined}
              className={`w-full flex items-center ${
                miniMode ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2'
              } rounded-xl text-xs font-medium transition ${
                hasActiveChild
                  ? 'text-brand-700 dark:text-brand-300 bg-brand-50/80 dark:bg-ink-800/90 font-semibold'
                  : 'text-ink-600 dark:text-ink-300 hover:text-ink-800 dark:hover:text-ink-100 hover:bg-ink-100/80 dark:hover:bg-ink-800/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <svg
                  className={`w-4 h-4 shrink-0 ${
                    hasActiveChild ? 'text-brand-600 dark:text-brand-300' : 'text-ink-400 dark:text-ink-500'
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={group.icon} />
                </svg>
                {!miniMode && <span className="truncate">{group.label}</span>}
              </div>
              {!miniMode && (
                <svg
                  className={`w-3.5 h-3.5 text-ink-400 dark:text-ink-500 transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-ink-600 dark:text-ink-300' : ''
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 9l-7 7-7-7" />
                </svg>
              )}
            </button>

            {!miniMode && isOpen && (
              <div className="pl-5 pr-1 py-0.5 space-y-0.5 border-l border-ink-200/80 dark:border-ink-700/80 ml-4">
                {visibleChildren.map((child) => {
                  const isChildActive = activeMenu === child.id;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => handleSelectItem(child.id)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition flex items-center justify-between ${
                        isChildActive
                          ? 'bg-brand-600 text-white font-medium shadow-xs'
                          : 'font-normal text-ink-600 dark:text-ink-300 hover:text-ink-800 dark:hover:text-ink-100 hover:bg-ink-100/70 dark:hover:bg-ink-800/70'
                      }`}
                    >
                      <span className="truncate">{child.label}</span>
                      {isChildActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0"></span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const renderRouterFooter = (miniMode: boolean) =>
    miniMode ? (
      <div
        title="Core MikroTik Live — CCR2004 (192.168.101.1)"
        className="mt-2 py-2.5 rounded-xl bg-ink-50 dark:bg-ink-800/60 border border-ink-200/80 dark:border-ink-700/80 flex items-center justify-center shrink-0"
      >
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
      </div>
    ) : (
      <div className="p-3 bg-ink-50/80 dark:bg-ink-800/50 rounded-xl border border-ink-200/80 dark:border-ink-700/80 text-[11px] text-ink-500 dark:text-ink-400 mt-2 shrink-0">
        <div className="text-ink-700 dark:text-ink-200 font-medium mb-1 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>Core MikroTik Live</span>
        </div>
        <p className="text-[11px] tabular-nums text-ink-400 dark:text-ink-500 leading-tight">
          CCR2004 (192.168.101.1)
        </p>
      </div>
    );

  return (
    <>
      {/* Desktop Collapsible Sidebar (Scrollable Independently) */}
      <aside
        className={`${
          isCollapsed ? 'w-[70px]' : 'w-64'
        } shrink-0 h-full min-h-0 overflow-hidden border-r border-ink-200/80 dark:border-ink-700/80 bg-white dark:bg-ink-900 p-3 hidden md:flex flex-col transition-all duration-200 ease-in-out`}
      >
        {/* Header Sidebar Fixed */}
        <div
          className={`flex items-center ${
            isCollapsed ? 'justify-center' : 'justify-between px-2.5'
          } py-1.5 mb-1.5 shrink-0`}
        >
          {!isCollapsed && (
            <span className="text-[11px] font-medium text-ink-400 dark:text-ink-500">
              Menu Sistem
            </span>
          )}
          <button
            type="button"
            onClick={handleToggleCollapse}
            title={isCollapsed ? 'Tampilkan Sidebar' : 'Sembunyikan Sidebar'}
            aria-label={isCollapsed ? 'Tampilkan Sidebar' : 'Sembunyikan Sidebar'}
            className="p-1.5 rounded-lg text-ink-400 hover:text-ink-700 hover:bg-ink-100/80 dark:text-ink-500 dark:hover:text-ink-200 dark:hover:bg-ink-800 transition"
          >
            <svg
              className={`w-4 h-4 transition-transform duration-200 ${isCollapsed ? 'rotate-180' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.8}
                d="M11 19l-7-7 7-7m8 14l-7-7 7-7"
              />
            </svg>
          </button>
        </div>

        {/* Scrollable Menu List */}
        <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 pb-2">
          {renderMenuList(isCollapsed)}
        </nav>

        {/* Footer Router Status Fixed */}
        {renderRouterFooter(isCollapsed)}
      </aside>

      {/* Floating Trigger Button for Mobile (< md) */}
      {controlledMobileOpen === undefined && !isMobileOpen && (
        <button
          type="button"
          onClick={() => setInternalMobileOpen(true)}
          aria-label="Buka Menu Navigasi"
          className="md:hidden fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-medium shadow-lg shadow-brand-600/25 transition"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6h16M4 12h16M4 18h10" />
          </svg>
          <span>Menu</span>
        </button>
      )}

      {/* Mobile Drawer Slide-Over (< md) */}
      <div
        className={`md:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          isMobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!isMobileOpen}
      >
        {/* Backdrop */}
        <div
          onClick={handleCloseMobile}
          className="fixed inset-0 bg-ink-900/45 backdrop-blur-xs"
        />

        {/* Drawer Panel */}
        <aside
          className={`fixed inset-y-0 left-0 w-72 max-w-[82vw] bg-white dark:bg-ink-900 border-r border-ink-200/80 dark:border-ink-700/80 p-4 flex flex-col justify-between shadow-2xl transform transition-transform duration-250 ease-out ${
            isMobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex-1 min-h-0 flex flex-col space-y-3">
            <div className="flex items-center justify-between px-2 pb-2.5 border-b border-ink-100 dark:border-ink-800 shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-gradient-to-tr from-brand-500 to-brand-600 flex items-center justify-center text-white">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </span>
                <span className="text-xs font-semibold text-ink-800 dark:text-ink-100">
                  RoyalNet BSS/OSS
                </span>
              </div>
              <button
                type="button"
                onClick={handleCloseMobile}
                aria-label="Tutup Menu"
                className="p-1.5 rounded-lg text-ink-400 hover:text-ink-700 hover:bg-ink-100 dark:hover:text-ink-200 dark:hover:bg-ink-800 transition"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1">
              {renderMenuList(false)}
            </nav>
          </div>

          {renderRouterFooter(false)}
        </aside>
      </div>
    </>
  );
}