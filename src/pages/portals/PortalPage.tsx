import { useEffect, useState } from 'react';
import {
  portalApi,
  type PortalProfile,
  type PortalGrace,
  type PortalInvoice,
  type PortalUsage,
  type PortalTicket,
} from '../../api/client';
import { CustomSelect } from '../../components/CustomSelect';
import { useTheme } from '../../context/ThemeContext';

const PORTAL_PROFILE_STORAGE_KEY = 'royalnet_portal_profile';

const QUICK_ISSUE_TOPICS = [
  'Lampu LOS Merah Berkedip (Internet Mati)',
  'Koneksi Internet Lambat / Putus-Putus',
  'Ganti Password / Nama WiFi Modem',
  'Kabel Fiber Optik Putus / Kendur',
] as const;

const PORTAL_PRIORITY_OPTIONS = [
  { value: 'high', label: 'Mendesak (Internet Mati Total / LOS)', subLabel: 'Prioritas penanganan tinggi' },
  { value: 'medium', label: 'Normal (Koneksi Lambat / Tidak Stabil)', subLabel: 'Prioritas penanganan standar' },
  { value: 'low', label: 'Rendah (Permintaan Ganti WiFi / Jadwal)', subLabel: 'Non-darurat' },
] as const;

export function PortalPage({ onBackToStaff }: { onBackToStaff?: () => void }) {
  const { theme, toggleTheme } = useTheme();
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => {
    return Boolean(localStorage.getItem(PORTAL_PROFILE_STORAGE_KEY));
  });
  const [checkingSession, setCheckingSession] = useState<boolean>(() => {
    return Boolean(localStorage.getItem(PORTAL_PROFILE_STORAGE_KEY));
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customerCode, setCustomerCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [profile, setProfile] = useState<PortalProfile | null>(() => {
    try {
      const saved = localStorage.getItem(PORTAL_PROFILE_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as PortalProfile) : null;
    } catch {
      return null;
    }
  });
  const [grace, setGrace] = useState<PortalGrace | null>(null);
  const [invoices, setInvoices] = useState<PortalInvoice[]>([]);
  const [usage, setUsage] = useState<PortalUsage | null>(null);
  const [tickets, setTickets] = useState<PortalTicket[]>([]);
  const [activeTab, setActiveTab] = useState<'billing' | 'plan' | 'usage' | 'tickets'>('billing');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // State Form Lapor Gangguan Pelanggan
  const [ticketJudul, setTicketJudul] = useState('');
  const [ticketDeskripsi, setTicketDeskripsi] = useState('');
  const [ticketPriority, setTicketPriority] = useState<'low' | 'medium' | 'high'>('high');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [ticketSuccessMsg, setTicketSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const savedProfile = localStorage.getItem(PORTAL_PROFILE_STORAGE_KEY);
    if (!savedProfile) {
      setCheckingSession(false);
      return;
    }

    let cancelled = false;
    const restoreSession = async () => {
      try {
        const [profRes, gRes, invRes, uRes, tRes] = await Promise.all([
          portalApi.getProfile(),
          portalApi.getGrace(),
          portalApi.getInvoices(),
          portalApi.getUsage(),
          portalApi.getTickets(),
        ]);
        if (!cancelled) {
          setProfile(profRes);
          localStorage.setItem(PORTAL_PROFILE_STORAGE_KEY, JSON.stringify(profRes));
          setGrace(gRes);
          setInvoices(invRes);
          setUsage(uRes);
          setTickets(tRes);
          setIsLoggedIn(true);
        }
      } catch {
        if (!cancelled) {
          portalApi.logout();
          localStorage.removeItem(PORTAL_PROFILE_STORAGE_KEY);
          setIsLoggedIn(false);
          setProfile(null);
        }
      } finally {
        if (!cancelled) {
          setCheckingSession(false);
        }
      }
    };

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerCode || !password) return;
    try {
      setLoading(true);
      setError(null);
      const res = await portalApi.login(customerCode.trim(), password);
      setProfile(res.profile);
      localStorage.setItem(PORTAL_PROFILE_STORAGE_KEY, JSON.stringify(res.profile));
      setIsLoggedIn(true);
      await loadPortalData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke portal');
    } finally {
      setLoading(false);
    }
  };

  const loadPortalData = async () => {
    try {
      setLoading(true);
      const [gRes, invRes, uRes, tRes] = await Promise.all([
        portalApi.getGrace(),
        portalApi.getInvoices(),
        portalApi.getUsage(),
        portalApi.getTickets(),
      ]);
      setGrace(gRes);
      setInvoices(invRes);
      setUsage(uRes);
      setTickets(tRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data portal');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketJudul.trim()) return;
    try {
      setSubmittingTicket(true);
      setError(null);
      setTicketSuccessMsg(null);
      const created = await portalApi.createTicket({
        judul: ticketJudul.trim(),
        deskripsi: ticketDeskripsi.trim() || undefined,
        priority: ticketPriority,
      });
      setTicketSuccessMsg(
        `Laporan gangguan berhasil terkirim dengan nomor tiket ${created.ticketNumber}. Tim teknis kami akan segera menindaklanjuti.`,
      );
      setTicketJudul('');
      setTicketDeskripsi('');
      setTicketPriority('high');
      const updatedTickets = await portalApi.getTickets();
      setTickets(updatedTickets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim laporan gangguan');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleLogout = () => {
    portalApi.logout();
    localStorage.removeItem(PORTAL_PROFILE_STORAGE_KEY);
    setIsLoggedIn(false);
    setProfile(null);
    setGrace(null);
    setInvoices([]);
    setUsage(null);
    setTickets([]);
    setPassword('');
  };

  const handleCopy = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes <= 0) return '0.00 GB';
    const gb = bytes / 1_000_000_000;
    if (gb < 0.01) {
      const mb = bytes / 1_000_000;
      return `${mb.toFixed(1)} MB`;
    }
    return `${gb.toFixed(2)} GB`;
  };

  const formatSpeed = (kbps?: number | null) => {
    if (!kbps || kbps <= 0) return '-';
    return kbps >= 1000 ? `${(kbps / 1000).toFixed(kbps % 1000 === 0 ? 0 : 1)} Mbps` : `${kbps} Kbps`;
  };

  const formatIndoDate = (isoDate?: string | null) => {
    if (!isoDate) return '-';
    const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    return parsed.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const computeIsolateDate = (endDate?: string | null) => {
    if (!endDate) return null;
    const parsed = new Date(`${endDate.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return null;
    parsed.setUTCDate(parsed.getUTCDate() + 1);
    return parsed.toISOString().slice(0, 10);
  };

  const effectiveEndDate = grace?.subscriptionEndDate || profile?.subscriptionEndDate || null;
  const effectiveIsolateDate = grace?.graceUntil || computeIsolateDate(effectiveEndDate);

  const renderThemeToggle = () => (
    <button
      type="button"
      onClick={toggleTheme}
      title={theme === 'dark' ? 'Mode Cerah' : 'Mode Gelap'}
      aria-label={theme === 'dark' ? 'Aktifkan Mode Cerah' : 'Aktifkan Mode Gelap'}
      className="p-2.5 rounded-xl bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition shadow-xs"
    >
      {theme === 'dark' ? (
        <svg className="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ) : (
        <svg className="w-4 h-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
        </svg>
      )}
    </button>
  );

  if (checkingSession && !profile) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 text-xs text-slate-500 dark:text-slate-400">
        Memuat sesi portal pelanggan...
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-50/50 dark:from-slate-950 dark:via-slate-950 dark:to-indigo-950/30 text-slate-800 dark:text-slate-100 flex flex-col items-center justify-center p-4 transition-colors duration-200 relative">
        <div className="absolute top-4 right-4">{renderThemeToggle()}</div>

        <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-xl shadow-slate-200/60 dark:shadow-black/40 space-y-6 transition-colors">
          <div className="text-center space-y-2.5">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Portal Pelanggan
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Cek masa aktif, tagihan, pemakaian & lapor gangguan internet
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 rounded-xl flex items-start gap-2.5 text-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0"></span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                ID / Kode Pelanggan
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: 11087623"
                value={customerCode}
                onChange={(e) => setCustomerCode(e.target.value.toUpperCase())}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 uppercase transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Masukkan password portal"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {showPassword ? (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-bold shadow-lg shadow-indigo-600/25 transition disabled:opacity-50"
            >
              {loading ? 'Memverifikasi...' : 'Masuk ke Portal'}
            </button>
          </form>

          {onBackToStaff && (
            <div className="pt-3 text-center border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onBackToStaff}
                className="text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 transition"
              >
                ← Kembali ke Login Admin / Staf
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors duration-200">
      <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-6">
        {/* Header Profil */}
        <div className="flex items-center justify-between gap-4 bg-white dark:bg-slate-900 shadow-xs border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 md:p-5 transition-colors">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-700 flex items-center justify-center text-white text-sm font-bold shadow-md shadow-indigo-600/20 shrink-0">
              {profile?.fullName.slice(0, 2).toUpperCase() || 'RN'}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                {profile?.fullName}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                  {profile?.customerCode}
                </span>
                {profile?.pppoeUsername && (
                  <>
                    <span>•</span>
                    <span>PPPoE: {profile.pppoeUsername}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {renderThemeToggle()}

            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/60 text-slate-700 hover:text-rose-600 dark:text-slate-200 dark:hover:text-rose-400 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* Error Global */}
        {error && (
          <div className="p-3.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 rounded-2xl flex items-center gap-2.5 text-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
            <span>{error}</span>
          </div>
        )}

        {/* Banner Status Langganan, Masa Aktif & Tagihan */}
        {grace && (
          <div
            className={`p-5 rounded-2xl border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
              grace.state === 'active'
                ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                : grace.state === 'grace'
                ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
                : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    grace.state === 'active'
                      ? 'bg-emerald-500'
                      : grace.state === 'grace'
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-rose-500 animate-pulse'
                  }`}
                ></span>
                <span className="text-xs font-bold uppercase tracking-wider">
                  {grace.state === 'active'
                    ? 'Status: Langganan Aktif'
                    : grace.state === 'grace'
                    ? 'Peringatan: Dalam Masa Tenggang'
                    : 'Status: Layanan Terisolir (Belum Lunas)'}
                </span>
              </div>
              <p className="text-xs leading-relaxed opacity-90">
                {grace.state === 'active' && (
                  <>
                    Masa aktif paket hingga{' '}
                    <strong>{formatIndoDate(effectiveEndDate)}</strong>
                    {effectiveIsolateDate && (
                      <>
                        {' '}
                        (otomatis terisolir pada{' '}
                        <strong>{formatIndoDate(effectiveIsolateDate)}</strong> jika tagihan belum
                        dibayar)
                      </>
                    )}
                    .
                  </>
                )}
                {grace.state === 'grace' &&
                  `Tagihan jatuh tempo pada ${formatIndoDate(grace.dueDate)}. Batas akhir sebelum isolir: ${formatIndoDate(grace.graceUntil)} (Sisa ${grace.daysRemaining} hari).`}
                {(grace.state === 'overdue' || grace.state === 'isolated') &&
                  `Masa tenggang Anda telah berakhir. Segera selesaikan pembayaran agar layanan aktif kembali secara otomatis.`}
              </p>
              {grace.inPromisePeriod && (
                <div className="text-[11px] font-semibold bg-amber-200/70 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 px-2.5 py-1 rounded-lg inline-block mt-1">
                  Dispensasi sementara aktif hingga {formatIndoDate(grace.promiseUntil)}
                </div>
              )}
            </div>

            <div className="md:text-right pt-2 md:pt-0 border-t md:border-t-0 border-current/10 shrink-0">
              <div className="text-[11px] opacity-75 uppercase font-semibold tracking-wide">
                Total Tagihan Tertunggak
              </div>
              <div className="text-2xl font-extrabold font-mono tabular-nums mt-0.5">
                Rp {Number(grace.outstandingIdr).toLocaleString('id-ID')}
              </div>
            </div>
          </div>
        )}

        {/* Navigasi Tab */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6 text-xs font-semibold overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('billing')}
            className={`pb-3 transition flex items-center gap-2 whitespace-nowrap border-b-2 ${
              activeTab === 'billing'
                ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>Tagihan & Pembayaran</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono tabular-nums">
              {invoices.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('plan')}
            className={`pb-3 transition flex items-center gap-2 whitespace-nowrap border-b-2 ${
              activeTab === 'plan'
                ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>Paket & Jaringan</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('usage')}
            className={`pb-3 transition flex items-center gap-2 whitespace-nowrap border-b-2 ${
              activeTab === 'usage'
                ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>Pemakaian Kuota</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tickets')}
            className={`pb-3 transition flex items-center gap-2 whitespace-nowrap border-b-2 ${
              activeTab === 'tickets'
                ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>Lapor Gangguan</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono tabular-nums">
              {tickets.length}
            </span>
          </button>
        </div>

        {/* Tab 1: Tagihan & Pembayaran */}
        {activeTab === 'billing' && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 shadow-xs border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Riwayat Tagihan
                </h3>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  Verifikasi pembayaran otomatis terhubung ke sistem
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoices.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-400 dark:text-slate-500">
                    Belum ada riwayat tagihan.
                  </div>
                ) : (
                  invoices.map((inv) => {
                    const isPaid = inv.invoiceStatus === 'paid' || inv.invoiceStatus === 'overpaid';
                    return (
                      <div
                        key={inv.id}
                        className="p-4 md:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                              {inv.invoiceNumber}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                isPaid
                                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70'
                                  : 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70'
                              }`}
                            >
                              {isPaid ? 'Lunas' : 'Belum Bayar'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Jatuh tempo: {formatIndoDate(inv.dueDate)}
                            {inv.periodStart &&
                              ` • Periode: ${formatIndoDate(inv.periodStart)} s/d ${formatIndoDate(inv.periodEnd)}`}
                          </div>
                          {!isPaid && inv.uniqueCode !== null && (
                            <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-mono">
                              Kode unik transfer: <strong>{inv.uniqueCode}</strong>
                            </div>
                          )}
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                            Rp {Number(inv.totalIdr).toLocaleString('id-ID')}
                          </div>
                          {!isPaid ? (
                            <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                              Menunggu pembayaran
                            </span>
                          ) : (
                            inv.paidAt && (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                Dibayar {formatIndoDate(inv.paidAt)}
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Petunjuk Pembayaran */}
            <div className="p-5 bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 dark:from-indigo-950/40 dark:via-slate-900 dark:to-slate-900 border border-indigo-200/80 dark:border-indigo-900/60 rounded-2xl text-xs space-y-3.5 transition-colors shadow-xs">
              <h4 className="font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-2">
                <svg className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
                Petunjuk Pembayaran Transfer Bank
              </h4>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Transfer ke salah satu rekening resmi berikut dengan nominal{' '}
                <strong className="text-slate-900 dark:text-white">
                  sesuai total tagihan Anda
                </strong>{' '}
                agar sistem langsung memverifikasi otomatis dalam 1–2 menit dan mengaktifkan kembali koneksi internet Anda.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                <div className="p-3.5 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/90 dark:border-slate-700 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-400">
                      Bank BCA
                    </div>
                    <div className="text-sm font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                      123-456-7890
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      a.n. PT RoyalNet Global Media
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('bca', '1234567890')}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-indigo-50 dark:bg-slate-700 dark:hover:bg-indigo-950 text-slate-700 hover:text-indigo-600 dark:text-slate-200 dark:hover:text-indigo-300 transition shrink-0"
                  >
                    {copiedKey === 'bca' ? 'Tersalin' : 'Salin'}
                  </button>
                </div>

                <div className="p-3.5 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/90 dark:border-slate-700 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-400">
                      Bank Mandiri
                    </div>
                    <div className="text-sm font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                      987-654-3210
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      a.n. PT RoyalNet Global Media
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('mandiri', '9876543210')}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-indigo-50 dark:bg-slate-700 dark:hover:bg-indigo-950 text-slate-700 hover:text-indigo-600 dark:text-slate-200 dark:hover:text-indigo-300 transition shrink-0"
                  >
                    {copiedKey === 'mandiri' ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Paket, Masa Aktif & Jaringan */}
        {activeTab === 'plan' && (
          <div className="bg-white dark:bg-slate-900 shadow-xs border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 space-y-5 transition-colors">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-3">
              Informasi Paket, Masa Aktif & Koneksi Jaringan
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Nama Paket
                </span>
                <span className="text-sm font-bold text-slate-900 dark:text-white mt-1 block">
                  {profile?.planName || '-'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Kecepatan (Download / Upload)
                </span>
                <span className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                  {formatSpeed(profile?.planSpeedDownKbps)} / {formatSpeed(profile?.planSpeedUpKbps)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50">
                <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">
                  Masa Aktif Berlangganan
                </span>
                <span className="text-sm font-bold text-emerald-950 dark:text-white mt-1 block">
                  {profile?.subscriptionStartDate
                    ? `${formatIndoDate(profile.subscriptionStartDate)} s/d ${formatIndoDate(effectiveEndDate)}`
                    : formatIndoDate(effectiveEndDate)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50">
                <span className="text-[11px] text-amber-700 dark:text-amber-300 block">
                  Batas Otomatis Isolir (+1 Hari)
                </span>
                <span className="text-sm font-bold text-amber-950 dark:text-white mt-1 block">
                  {formatIndoDate(effectiveIsolateDate)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Tarif Bulanan
                </span>
                <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1 block">
                  Rp {Number(profile?.planMonthlyPriceIdr || 0).toLocaleString('id-ID')}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Akun PPPoE Dial-Up
                </span>
                <span className="text-sm font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-1 block">
                  {profile?.pppoeUsername || '-'}
                </span>
              </div>

              <div className="sm:col-span-2 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Alamat Pemasangan
                </span>
                <span className="text-slate-800 dark:text-slate-200 mt-1 block leading-relaxed">
                  {profile?.address || '-'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Pemakaian Kuota */}
        {activeTab === 'usage' && (
          <div className="bg-white dark:bg-slate-900 shadow-xs border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 space-y-5 transition-colors">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Statistik Pemakaian Bandwidth ({usage?.windowDays ?? 30} Hari Terakhir)
              </h3>
              <p className="text-xs mt-1 text-slate-500 dark:text-slate-400">
                Akumulasi sesi PPPoE yang terekam pada jaringan{usage?.sessions ? ` (${usage.sessions} sesi)` : ''}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/90 dark:border-emerald-800/50 transition-colors">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    Total Download
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                    RX
                  </span>
                </div>
                <div className="text-3xl font-extrabold font-mono tabular-nums text-emerald-950 dark:text-white mt-2.5">
                  {formatBytes(usage?.bytesIn || 0)}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/90 dark:border-blue-800/50 transition-colors">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                    Total Upload
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                    TX
                  </span>
                </div>
                <div className="text-3xl font-extrabold font-mono tabular-nums text-blue-950 dark:text-white mt-2.5">
                  {formatBytes(usage?.bytesOut || 0)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Lapor Gangguan (Trouble Ticket Self-Service) */}
        {activeTab === 'tickets' && (
          <div className="space-y-5">
            {ticketSuccessMsg && (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 rounded-2xl flex items-start gap-2.5 text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1 shrink-0"></span>
                <span>{ticketSuccessMsg}</span>
              </div>
            )}

            {/* Form Input Laporan Gangguan */}
            <form
              onSubmit={handleCreateTicket}
              className="bg-white dark:bg-slate-900 shadow-xs border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 space-y-4 transition-colors"
            >
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Buat Laporan Gangguan Internet
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Tiket akan langsung diteruskan ke tim teknisi RoyalNet untuk segera ditangani.
                </p>
              </div>

              {/* Pilihan Cepat Keluhan Umum */}
              <div>
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  Pilih Topik Cepat (atau ketik keluhan Anda di bawah):
                </span>
                <div className="flex flex-wrap gap-2">
                  {QUICK_ISSUE_TOPICS.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => {
                        setTicketJudul(topic);
                        if (topic.includes('LOS')) setTicketPriority('high');
                        else if (topic.includes('WiFi')) setTicketPriority('low');
                        else setTicketPriority('medium');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-medium border transition ${
                        ticketJudul === topic
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-500 text-indigo-700 dark:text-indigo-300'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-300'
                      }`}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Judul Keluhan <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    maxLength={160}
                    placeholder="Contoh: Lampu LOS merah berkedip sejak pagi"
                    value={ticketJudul}
                    onChange={(e) => setTicketJudul(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Tingkat Urgensi
                  </label>
                  <CustomSelect
                    value={ticketPriority}
                    onChange={(val) => setTicketPriority(val as 'low' | 'medium' | 'high')}
                    options={PORTAL_PRIORITY_OPTIONS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Detail Kondisi di Lokasi (Opsional)
                </label>
                <textarea
                  rows={3}
                  maxLength={1500}
                  placeholder="Contoh: Lampu indikator LOS pada modem berwarna merah berkedip, sudah coba restart modem tetap tidak bisa konek."
                  value={ticketDeskripsi}
                  onChange={(e) => setTicketDeskripsi(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 resize-none leading-relaxed transition"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={submittingTicket || !ticketJudul.trim()}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition disabled:opacity-50"
                >
                  {submittingTicket ? 'Mengirim Laporan...' : 'Kirim Laporan Gangguan'}
                </button>
              </div>
            </form>

            {/* Riwayat Laporan Gangguan Pelanggan */}
            <div className="bg-white dark:bg-slate-900 shadow-xs border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Riwayat Tiket Laporan Anda
                </h3>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  {tickets.length} tiket
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {tickets.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-400 dark:text-slate-500">
                    Belum ada laporan gangguan yang pernah Anda kirim.
                  </div>
                ) : (
                  tickets.map((t) => {
                    const isResolved = t.status === 'resolved' || t.status === 'closed';
                    return (
                      <div key={t.id} className="p-4 md:px-5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-xs text-indigo-600 dark:text-indigo-400">
                              {t.ticketNumber}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                isResolved
                                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70'
                                  : 'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
                              }`}
                            >
                              {isResolved ? 'Selesai Ditangani' : 'Sedang Diproses Teknisi'}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">
                            {new Date(t.createdAt).toLocaleString('id-ID')}
                          </span>
                        </div>

                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {t.judul}
                        </div>

                        {t.deskripsi && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            {t.deskripsi}
                          </p>
                        )}

                        {t.resolutionNote && (
                          <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 text-[11px] text-emerald-800 dark:text-emerald-200">
                            <strong>Catatan Penyelesaian Teknisi:</strong> {t.resolutionNote}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}