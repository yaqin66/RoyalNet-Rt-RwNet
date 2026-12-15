import { useEffect, useState } from 'react';
import {
  agentPortalApi,
  getAgentAccessToken,
  type AgentPortalOverview,
} from '../../api/client';

type AgentTab = 'commissions' | 'customers' | 'withdrawals';

const QUICK_BANKS = ['BCA', 'BRI', 'Mandiri', 'BNI', 'DANA', 'OVO', 'GoPay'] as const;

export function AgentPortalPage() {
  const [kodeAgen, setKodeAgen] = useState('');
  const [password, setPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [overview, setOverview] = useState<AgentPortalOverview | null>(null);
  const [loading, setLoading] = useState(Boolean(getAgentAccessToken()));
  const [activeTab, setActiveTab] = useState<AgentTab>('commissions');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [wdAmount, setWdAmount] = useState('');
  const [wdBank, setWdBank] = useState('BCA');
  const [wdAccNumber, setWdAccNumber] = useState('');
  const [wdAccName, setWdAccName] = useState('');
  const [submittingWd, setSubmittingWd] = useState(false);

  const loadOverview = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await agentPortalApi.getOverview();
      setOverview(data);
    } catch (err) {
      agentPortalApi.logout();
      setOverview(null);
      setError(err instanceof Error ? err.message : 'Sesi berakhir, silakan login ulang.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (getAgentAccessToken()) {
      void loadOverview();
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kodeAgen.trim() || !password.trim()) return;
    try {
      setLoggingIn(true);
      setError(null);
      await agentPortalApi.login(kodeAgen.trim(), password.trim());
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal login ke Portal Mitra Agen');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    agentPortalApi.logout();
    setOverview(null);
    setKodeAgen('');
    setPassword('');
    setError(null);
    setSuccessMsg(null);
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overview) return;
    try {
      setSubmittingWd(true);
      setError(null);
      setSuccessMsg(null);
      await agentPortalApi.requestWithdrawal({
        amountIdr: wdAmount.trim(),
        bankName: wdBank.trim(),
        bankAccountNumber: wdAccNumber.trim(),
        bankAccountName: wdAccName.trim(),
      });
      setSuccessMsg(
        `Permohonan penarikan sebesar ${formatRupiah(wdAmount)} ke ${wdBank} (${wdAccNumber}) berhasil dikirim!`,
      );
      setShowWithdrawModal(false);
      setWdAmount('');
      await loadOverview();
      setActiveTab('withdrawals');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengajukan penarikan saldo');
    } finally {
      setSubmittingWd(false);
    }
  };

  const formatRupiah = (val: string | number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(Number(val || 0));

  if (!overview) {
    return (
      <div className="min-h-dvh bg-ink-50 dark:bg-ink-950 flex flex-col justify-center items-center px-4 py-8">
        <div className="w-full max-w-md surface p-6 sm:p-8 shadow-lg space-y-6 rounded-2xl">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-brand-600 text-white font-bold text-lg shadow-sm">
              RN
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-ink-900 dark:text-ink-50">
              Portal Mitra Agen RoyalNet
            </h1>
            <p className="text-xs text-ink-500 dark:text-ink-400">
              Pantau komisi pendaftaran pelanggan & tarik saldo komisi langsung dari HP
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-xs text-ink-400">Memuat akun mitra...</div>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink-700 dark:text-ink-300 mb-1.5">
                  Kode Mitra Agen
                </label>
                <input
                  type="text"
                  required
                  autoCapitalize="characters"
                  autoComplete="username"
                  placeholder="Contoh: AGN12345"
                  value={kodeAgen}
                  onChange={(e) => setKodeAgen(e.target.value.toUpperCase())}
                  className="field font-mono uppercase text-base sm:text-sm py-2.5"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-700 dark:text-ink-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Masukkan password mitra"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field text-base sm:text-sm py-2.5"
                />
              </div>

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full btn-primary py-3 text-sm font-semibold disabled:opacity-50"
              >
                {loggingIn ? 'Memverifikasi...' : 'Masuk ke Portal Mitra'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const availableNum = Number(overview.wallet.availableBalanceIdr || 0);
  const feePerCustomer =
    Number(overview.profile.komisiOnetimeIdr) > 0 ? overview.profile.komisiOnetimeIdr : 5000;

  return (
    <div className="min-h-dvh bg-ink-50 dark:bg-ink-950 pb-12">
      {/* Sticky Mobile-Friendly Header */}
      <header className="bg-white/95 dark:bg-ink-900/95 backdrop-blur-md border-b border-ink-200/70 dark:border-ink-800 sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
              {overview.profile.namaUsaha.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-ink-900 dark:text-ink-100 truncate">
                {overview.profile.namaUsaha}
              </div>
              <div className="text-[11px] text-ink-500 dark:text-ink-400 font-mono truncate">
                {overview.profile.kodeAgen} • {overview.profile.namaPemilik}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadOverview()}
              aria-label="Refresh data"
              className="btn-ghost text-xs px-2.5 py-2"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.8}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-ghost text-xs px-3 py-2 text-accent-600 dark:text-accent-400"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-4 sm:pt-6 space-y-5">
        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs leading-relaxed">
            {successMsg}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs leading-relaxed">
            {error}
          </div>
        )}

        {/* Hero Wallet Card */}
        <div className="surface p-5 sm:p-6 rounded-2xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
                Saldo Komisi Siap Tarik
              </div>
              <div className="text-3xl sm:text-4xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatRupiah(overview.wallet.availableBalanceIdr)}
              </div>
            </div>

            <button
              type="button"
              disabled={availableNum < 5000}
              onClick={() => {
                setWdAmount(String(availableNum));
                setWdAccName(overview.profile.namaPemilik);
                setShowWithdrawModal(true);
              }}
              className="w-full sm:w-auto px-5 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-xs font-semibold text-white shadow-sm transition inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"
                />
              </svg>
              <span>Tarik Saldo Komisi</span>
            </button>
          </div>

          {/* Mini KPI Grid 3 Kolom di HP */}
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-ink-100 dark:border-ink-800 text-center sm:text-left">
            <div className="p-2.5 rounded-xl bg-ink-50/70 dark:bg-ink-800/50">
              <div className="text-[10px] sm:text-xs text-ink-500 dark:text-ink-400">
                Total Komisi
              </div>
              <div className="text-xs sm:text-sm font-semibold text-ink-800 dark:text-ink-100 tabular-nums mt-0.5 truncate">
                {formatRupiah(overview.wallet.lifetimeEarnedIdr)}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-ink-50/70 dark:bg-ink-800/50">
              <div className="text-[10px] sm:text-xs text-ink-500 dark:text-ink-400">
                Sudah Ditarik
              </div>
              <div className="text-xs sm:text-sm font-semibold text-ink-800 dark:text-ink-100 tabular-nums mt-0.5 truncate">
                {formatRupiah(overview.wallet.withdrawnTotalIdr)}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-brand-50/60 dark:bg-brand-500/10">
              <div className="text-[10px] sm:text-xs text-brand-600 dark:text-brand-400">
                Fee / Daftar
              </div>
              <div className="text-xs sm:text-sm font-semibold text-brand-700 dark:text-brand-300 tabular-nums mt-0.5 truncate">
                {formatRupiah(feePerCustomer)}
              </div>
            </div>
          </div>
        </div>

        {/* Segmented Control Tabs (Full-Width Grid on Mobile) */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-ink-200/60 dark:bg-ink-800/80">
          <button
            type="button"
            onClick={() => setActiveTab('commissions')}
            className={`py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-semibold transition text-center ${
              activeTab === 'commissions'
                ? 'bg-white dark:bg-ink-900 text-brand-600 dark:text-brand-400 shadow-xs'
                : 'text-ink-600 dark:text-ink-400'
            }`}
          >
            Komisi ({overview.transactions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('customers')}
            className={`py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-semibold transition text-center ${
              activeTab === 'customers'
                ? 'bg-white dark:bg-ink-900 text-brand-600 dark:text-brand-400 shadow-xs'
                : 'text-ink-600 dark:text-ink-400'
            }`}
          >
            Pelanggan ({overview.customers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('withdrawals')}
            className={`py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-semibold transition text-center ${
              activeTab === 'withdrawals'
                ? 'bg-white dark:bg-ink-900 text-brand-600 dark:text-brand-400 shadow-xs'
                : 'text-ink-600 dark:text-ink-400'
            }`}
          >
            Penarikan ({overview.withdrawals.length})
          </button>
        </div>

        {/* TAB 1: RIWAYAT KOMISI */}
        {activeTab === 'commissions' && (
          <>
            {/* Mobile Card List */}
            <div className="space-y-2.5 md:hidden">
              {overview.transactions.length === 0 ? (
                <div className="surface p-8 text-center text-xs text-ink-400">
                  Belum ada komisi yang tercatat.
                </div>
              ) : (
                overview.transactions.map((t) => (
                  <div key={t.id} className="surface p-4 rounded-2xl space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] font-semibold text-brand-600 dark:text-brand-400">
                          {t.referenceNo}
                        </div>
                        <div className="text-xs font-medium text-ink-800 dark:text-ink-100 mt-0.5">
                          {t.description || t.entryType}
                        </div>
                      </div>
                      <span
                        className={`text-sm font-bold tabular-nums shrink-0 ${
                          t.balanceEffect === 'debit'
                            ? 'text-accent-600 dark:text-accent-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {t.balanceEffect === 'debit' ? '-' : '+'} {formatRupiah(t.amountIdr)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-ink-400 pt-2 border-t border-ink-100 dark:border-ink-800">
                      <span>{new Date(t.occurredAt).toLocaleString('id-ID')}</span>
                      <span className="tabular-nums">
                        Saldo: {formatRupiah(t.balanceAfterIdr)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block surface overflow-hidden">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="py-3 px-4 font-medium">Referensi</th>
                    <th className="py-3 px-4 font-medium">Keterangan</th>
                    <th className="py-3 px-4 font-medium">Nominal</th>
                    <th className="py-3 px-4 font-medium">Saldo Akhir</th>
                    <th className="py-3 px-4 font-medium">Waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.transactions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-ink-400">
                        Belum ada komisi yang tercatat.
                      </td>
                    </tr>
                  ) : (
                    overview.transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-3 px-4 font-mono text-xs text-brand-600 dark:text-brand-400">
                          {t.referenceNo}
                        </td>
                        <td className="py-3 px-4 text-xs text-ink-700 dark:text-ink-200">
                          {t.description || t.entryType}
                        </td>
                        <td className="py-3 px-4 font-semibold tabular-nums">
                          <span
                            className={
                              t.balanceEffect === 'debit'
                                ? 'text-accent-600 dark:text-accent-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            {t.balanceEffect === 'debit' ? '-' : '+'} {formatRupiah(t.amountIdr)}
                          </span>
                        </td>
                        <td className="py-3 px-4 tabular-nums text-xs text-ink-600 dark:text-ink-300">
                          {formatRupiah(t.balanceAfterIdr)}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-xs text-ink-500">
                          {new Date(t.occurredAt).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* TAB 2: PELANGGAN TERDAFTAR */}
        {activeTab === 'customers' && (
          <>
            {/* Mobile Card List */}
            <div className="space-y-2.5 md:hidden">
              {overview.customers.length === 0 ? (
                <div className="surface p-8 text-center text-xs text-ink-400">
                  Belum ada pelanggan yang terdaftar melalui akun mitra Anda.
                </div>
              ) : (
                overview.customers.map((c) => (
                  <div key={c.id} className="surface p-4 rounded-2xl space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-ink-800 dark:text-ink-100">
                          {c.fullName}
                        </div>
                        <div className="text-xs font-mono text-brand-600 dark:text-brand-400 mt-0.5">
                          ID: {c.customerCode} • {c.phone}
                        </div>
                      </div>
                      <span className="badge-success capitalize shrink-0">{c.status}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-ink-500 pt-2 border-t border-ink-100 dark:border-ink-800">
                      <span>Paket: {c.planName || '-'}</span>
                      <span>{new Date(c.createdAt).toLocaleDateString('id-ID')}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block surface overflow-hidden">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="py-3 px-4 font-medium">ID Pelanggan</th>
                    <th className="py-3 px-4 font-medium">Nama Pelanggan</th>
                    <th className="py-3 px-4 font-medium">Paket</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Tanggal Daftar</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.customers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-ink-400">
                        Belum ada pelanggan yang terdaftar melalui akun mitra Anda.
                      </td>
                    </tr>
                  ) : (
                    overview.customers.map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-brand-600 dark:text-brand-400">
                          {c.customerCode}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-ink-800 dark:text-ink-100">
                            {c.fullName}
                          </div>
                          <div className="text-[11px] text-ink-400">{c.phone}</div>
                        </td>
                        <td className="py-3 px-4 text-xs">{c.planName || '-'}</td>
                        <td className="py-3 px-4">
                          <span className="badge-success capitalize">{c.status}</span>
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums text-ink-500">
                          {new Date(c.createdAt).toLocaleDateString('id-ID')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* TAB 3: RIWAYAT PENARIKAN */}
        {activeTab === 'withdrawals' && (
          <>
            {/* Mobile Card List */}
            <div className="space-y-2.5 md:hidden">
              {overview.withdrawals.length === 0 ? (
                <div className="surface p-8 text-center text-xs text-ink-400">
                  Belum ada riwayat penarikan saldo.
                </div>
              ) : (
                overview.withdrawals.map((w) => (
                  <div key={w.id} className="surface p-4 rounded-2xl space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-[11px] font-semibold text-brand-600 dark:text-brand-400">
                          {w.withdrawalNumber}
                        </div>
                        <div className="text-sm font-bold text-ink-900 dark:text-ink-100 tabular-nums mt-0.5">
                          {formatRupiah(w.amountIdr)}
                        </div>
                      </div>
                      <span
                        className={`capitalize shrink-0 ${
                          w.status === 'paid'
                            ? 'badge-success'
                            : w.status === 'rejected'
                              ? 'badge-danger'
                              : 'badge-warning'
                        }`}
                      >
                        {w.status === 'requested' ? 'Menunggu Transfer' : w.status}
                      </span>
                    </div>
                    <div className="text-xs text-ink-600 dark:text-ink-300">
                      {w.bankName} — {w.bankAccountNumber} (a.n {w.bankAccountName})
                    </div>
                    <div className="text-[11px] text-ink-400 pt-1.5 border-t border-ink-100 dark:border-ink-800">
                      {new Date(w.requestedAt).toLocaleString('id-ID')}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block surface overflow-hidden">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="py-3 px-4 font-medium">No. Penarikan</th>
                    <th className="py-3 px-4 font-medium">Rekening Tujuan</th>
                    <th className="py-3 px-4 font-medium">Nominal</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Waktu Pengajuan</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.withdrawals.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-ink-400">
                        Belum ada riwayat penarikan saldo.
                      </td>
                    </tr>
                  ) : (
                    overview.withdrawals.map((w) => (
                      <tr key={w.id}>
                        <td className="py-3 px-4 font-mono text-xs text-brand-600 dark:text-brand-400">
                          {w.withdrawalNumber}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className="font-medium text-ink-800 dark:text-ink-100">
                            {w.bankName} — {w.bankAccountNumber}
                          </div>
                          <div className="text-[11px] text-ink-400">a.n {w.bankAccountName}</div>
                        </td>
                        <td className="py-3 px-4 font-semibold tabular-nums text-ink-800 dark:text-ink-100">
                          {formatRupiah(w.amountIdr)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`capitalize ${
                              w.status === 'paid'
                                ? 'badge-success'
                                : w.status === 'rejected'
                                  ? 'badge-danger'
                                  : 'badge-warning'
                            }`}
                          >
                            {w.status === 'requested' ? 'Menunggu Transfer' : w.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums text-ink-500">
                          {new Date(w.requestedAt).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>

      {/* Bottom-Sheet Modal di HP / Centered Modal di Desktop */}
      {showWithdrawModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-ink-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md surface rounded-t-3xl sm:rounded-2xl p-6 shadow-xl space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="w-10 h-1 rounded-full bg-ink-200 dark:bg-ink-700 mx-auto sm:hidden" />

            <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700 pb-3">
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                Tarik Saldo Komisi ke Rekening
              </h3>
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                className="p-1 text-ink-400 hover:text-ink-600 text-xs"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleWithdrawSubmit} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-ink-600 dark:text-ink-300">
                    Nominal Penarikan
                  </label>
                  <button
                    type="button"
                    onClick={() => setWdAmount(String(availableNum))}
                    className="text-[11px] font-semibold text-brand-600 dark:text-brand-400"
                  >
                    Tarik Semua ({formatRupiah(availableNum)})
                  </button>
                </div>
                <input
                  type="number"
                  inputMode="numeric"
                  required
                  min={5000}
                  max={availableNum}
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  className="field font-semibold tabular-nums text-base sm:text-sm py-2.5"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Bank / E-Wallet Tujuan
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {QUICK_BANKS.map((bank) => (
                    <button
                      key={bank}
                      type="button"
                      onClick={() => setWdBank(bank)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                        wdBank.toUpperCase() === bank
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'border-ink-200 dark:border-ink-700 text-ink-600 dark:text-ink-300'
                      }`}
                    >
                      {bank}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  placeholder="Nama Bank / E-Wallet"
                  value={wdBank}
                  onChange={(e) => setWdBank(e.target.value)}
                  className="field text-base sm:text-sm py-2.5"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Nomor Rekening / No. HP E-Wallet
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="1234567890"
                  value={wdAccNumber}
                  onChange={(e) => setWdAccNumber(e.target.value)}
                  className="field tabular-nums text-base sm:text-sm py-2.5"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Nama Pemilik Rekening
                </label>
                <input
                  type="text"
                  required
                  value={wdAccName}
                  onChange={(e) => setWdAccName(e.target.value)}
                  className="field text-base sm:text-sm py-2.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-ink-100 dark:border-ink-700">
                <button
                  type="button"
                  onClick={() => setShowWithdrawModal(false)}
                  className="btn-ghost py-2.5 justify-center"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingWd}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {submittingWd ? 'Mengirim...' : 'Ajukan Penarikan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}