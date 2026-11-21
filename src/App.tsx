import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LoginPage } from './pages/LoginPage';
import { DashboardLayout } from './components/DashboardLayout';
import { PortalPage } from './pages/PortalPage';
import { AgentPortalPage } from './pages/AgentPortalPage';

const PORTAL_PROFILE_STORAGE_KEY = 'royalnet_portal_profile';

function MainRouter() {
  const { user, loading } = useAuth();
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

  if (isAgentPortalMode) {
    return <AgentPortalPage />;
  }

  if (isPortalMode) {
    return (
      <PortalPage
        onBackToStaff={() => {
          if (typeof window !== 'undefined') {
            localStorage.removeItem(PORTAL_PROFILE_STORAGE_KEY);
            if (window.location.hash === '#portal') {
              window.location.hash = '';
            }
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
    return (
      <LoginPage
        onGoToPortal={() => {
          if (typeof window !== 'undefined') window.location.hash = 'portal';
          setIsPortalMode(true);
        }}
      />
    );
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