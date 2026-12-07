import { useAuth } from '../auth/AuthContext';
import { useTheme } from '../context/ThemeContext';
// import logoIcon from '../assets/logo.svg';

export function Navbar({ onOpenMobileMenu }: { onOpenMobileMenu?: () => void }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="h-16 border-b border-ink-200/80 dark:border-ink-700/80 bg-white/90 dark:bg-ink-900/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20 transition-colors">
      <div className="flex items-center gap-2.5 sm:gap-3">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            title="Buka Menu Navigasi"
            aria-label="Buka Menu Navigasi"
            className="md:hidden p-2 rounded-xl text-ink-600 dark:text-ink-300 hover:bg-ink-100/80 dark:hover:bg-ink-800 border border-ink-200/80 dark:border-ink-700 transition"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6h16M4 12h16M4 18h10" />
            </svg>
          </button>
        )}
        {/* <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
          <img
            src={logoIcon}
            alt="RoyalNet Logo"
            className="w-full h-full object-contain"
          />
        </div> */}

        <div className="flex items-center gap-2">
          <span className="font-semibold text-ink-800 dark:text-ink-100 text-sm tracking-tight">
            RoyalNet
          </span>
          {/* <span className="hidden sm:inline-block badge-neutral">
            ISP Enterprise
          </span> */}
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <a
          href="/#portal"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-brand-700 dark:text-brand-300 bg-brand-50/80 dark:bg-brand-600/15 hover:bg-brand-100/80 dark:hover:bg-brand-600/25 border border-brand-200/80 dark:border-brand-600/40 transition"
          title="Buka Portal Pelanggan (Tab Baru)"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
          <span>Portal Pelanggan</span>
        </a>

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Ganti ke Mode Cerah (Light)' : 'Ganti ke Mode Gelap (Dark)'}
          aria-label={theme === 'dark' ? 'Ganti ke Mode Cerah' : 'Ganti ke Mode Gelap'}
          className="p-2 rounded-xl text-ink-600 dark:text-ink-300 hover:bg-ink-100/80 dark:hover:bg-ink-800 border border-ink-200/80 dark:border-ink-700 transition"
        >
          {theme === 'dark' ? (
            <svg className="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          ) : (
            <svg className="w-4 h-4 text-ink-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
          )}
        </button>

        {user && (
          <div className="flex items-center gap-3 pl-2.5 sm:pl-3 border-l border-ink-200/80 dark:border-ink-700/80">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-medium text-ink-800 dark:text-ink-100">
                {user.fullName || user.username}
              </div>
              <div className="text-[11px] text-ink-500 dark:text-ink-400 flex items-center justify-end gap-1.5 mt-0.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                <span className="capitalize">{user.role}</span>
                {user.roleCode && (
                  <span className="text-ink-400 dark:text-ink-500">({user.roleCode})</span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => logout()}
              title="Keluar dari Sesi"
              className="px-3 py-1.5 rounded-xl text-xs font-medium text-ink-600 dark:text-ink-300 hover:text-accent-700 dark:hover:text-accent-300 hover:bg-accent-50 dark:hover:bg-accent-500/10 border border-ink-200/80 dark:border-ink-700 hover:border-accent-200 dark:hover:border-accent-500/30 transition flex items-center gap-1.5"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              <span>Keluar</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}