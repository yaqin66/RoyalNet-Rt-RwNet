import { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LoginPage } from './pages/auth/LoginPage';
import { DashboardLayout } from './components/DashboardLayout';
import { PortalPage } from './pages/portals/PortalPage';
import { AgentPortalPage } from './pages/portals/AgentPortalPage';

const PORTAL_PROFILE_STORAGE_KEY = 'royalnet_portal_profile';
const LAST_ACTIVE_STORAGE_KEY = 'royalnet_staff_last_active_at';
const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 menit

function navigateToPortalHash() {
  if (typeof window === 'undefined') return;
  try {
    window.history.replaceState(null, '', '/#portal');
  } catch {
    window.location.hash = 'portal';
  }
}

function clearPortalHash() {
  if (typeof window === 'undefined') return;
  try {
    window.history.replaceState(null, '', '/');
  } catch {
    window.location.hash = '';
  }
}

function MainRouter() {
  const { user, loading, logout } = useAuth();
  const [isPortalMode, setIsPortalMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.pathname.startsWith('/portal') ||
      window.location.hash === '#portal' ||
      Boolean(localStorage.getItem(PORTAL_PROFILE_STORAGE_KEY))
    );
  });

  const [isAgentPortalMode, setIsAgentPortalMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.pathname.startsWith('/agent') ||
      window.location.hash === '#agent'
    );
  });

  const enterPortalMode = useCallback(() => {
    navigateToPortalHash();
    setIsPortalMode(true);
    setIsAgentPortalMode(false);
  }, []);

  useEffect(() => {
    const handleHash = () => {
      if (window.location.hash === '#portal' || window.location.pathname.startsWith('/portal')) {
        setIsPortalMode(true);
        setIsAgentPortalMode(false);
      } else if (window.location.hash === '#agent' || window.location.pathname.startsWith('/agent')) {
        setIsAgentPortalMode(true);
        setIsPortalMode(false);
      }
    };
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  // Jika user sudah login dan path sedang berada di /login atau /, arahkan ke /dashboard
  useEffect(() => {
    if (typeof window === 'undefined' || loading || !user) return;
    const cleanPath = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    if (cleanPath === '' || cleanPath === '/login') {
      window.history.replaceState(null, '', '/dashboard');
    }
  }, [user, loading]);

  // Auto-logout jika tidak ada aktivitas selama 30 menit saat sesi staf aktif
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const resetRouteToLogin = () => {
      if (window.location.pathname.toLowerCase().replace(/\/+$/, '') !== '/login') {
        window.history.replaceState(null, '', '/login');
      }
    };

    if (!loading && !user) {
      resetRouteToLogin();
      return;
    }

    if (!user || loading) return;

    const recordActivity = () => {
      try {
        window.localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(Date.now()));
      } catch {
        // abaikan jika storage tidak tersedia
      }
    };

    const enforceIdleTimeout = () => {
      try {
        const raw = window.localStorage.getItem(LAST_ACTIVE_STORAGE_KEY);
        const lastActive = raw ? Number(raw) : Date.now();
        if (Number.isFinite(lastActive) && Date.now() - lastActive >= IDLE_TIMEOUT_MS) {
          window.localStorage.removeItem(LAST_ACTIVE_STORAGE_KEY);
          resetRouteToLogin();
          void logout();
        }
      } catch {
        // abaikan jika storage tidak tersedia
      }
    };

    if (!window.localStorage.getItem(LAST_ACTIVE_STORAGE_KEY)) {
      recordActivity();
    } else {
      enforceIdleTimeout();
    }

    const activityEvents: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
    ];

    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, recordActivity, { passive: true });
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        enforceIdleTimeout();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const timerId = window.setInterval(enforceIdleTimeout, 15_000);

    return () => {
      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, recordActivity);
      });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(timerId);
    };
  }, [user, loading, logout]);

  useEffect(() => {
    if (!user && typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(LAST_ACTIVE_STORAGE_KEY);
      } catch {
        // abaikan
      }
    }
  }, [user]);

  if (isAgentPortalMode) {
    return <AgentPortalPage />;
  }

  if (isPortalMode) {
    return (
      <PortalPage
        onBackToStaff={() => {
          if (typeof window !== 'undefined') {
            localStorage.removeItem(PORTAL_PROFILE_STORAGE_KEY);
            clearPortalHash();
          }
          setIsPortalMode(false);
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-ink-50 dark:bg-ink-900 text-ink-700 dark:text-ink-200 flex flex-col items-center justify-center gap-3.5 transition-colors">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-500 to-brand-600 flex items-center justify-center shadow-md shadow-brand-500/20 animate-pulse">
          <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        </div>
        <div className="text-xs text-ink-500 dark:text-ink-400 font-medium">
          Memverifikasi sesi RoyalNet...
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onGoToPortal={enterPortalMode} />;
  }

  return <DashboardLayout />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <MainRouter />
      </AuthProvider>
    </ThemeProvider>
  );
}