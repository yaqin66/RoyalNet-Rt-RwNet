import { useEffect, useState } from 'react';
import { systemApi, type SystemMetricsResponse } from '../api/client';
import { useAuth } from '../auth/AuthContext';

const formatIDR = (val: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(val);

export function DashboardHome({ onNavigate }: { onNavigate: (menuId: string) => void }) {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState<SystemMetricsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);
    void systemApi
      .getMetrics()
      .then((res) => {
        if (!cancelled) setMetrics(res.data);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setMetrics(null);
        setErrorMessage(
          error instanceof Error ? error.message : 'Gagal memuat metrik sistem dari server',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const routersTotal = metrics?.network?.mikrotikTotal ?? metrics?.infrastructure.routersTotal;
  const routersActive = metrics?.network?.mikrotikActive ?? metrics?.infrastructure.routersTotal;
  const pppoeActive = metrics?.network?.pppoeActiveSessions;

  const bwRx = metrics?.network?.bandwidthRxMbps;
  const bwTx = metrics?.network?.bandwidthTxMbps;
  const bwTotal = bwRx !== undefined && bwTx !== undefined ? +(bwRx + bwTx).toFixed(1) : undefined;
  const bwCapacity = metrics?.network?.bandwidthCapacityMbps;
  const bwUtilization =
    bwTotal !== undefined && bwCapacity !== undefined && bwCapacity > 0
      ? Math.min(100, Math.round((bwTotal / bwCapacity) * 100))
      : undefined;

  const monthlyRevenue = metrics?.financial?.monthlyRevenue;
  const revenueGrowth = metrics?.financial?.revenueGrowthPercent;

  const revenueHistory = metrics?.financial?.history ?? [];
  const trafficHistory = metrics?.network?.trafficHistory ?? [];

  const maxRevenueChart = Math.max(...revenueHistory.map((d) => Math.max(d.revenue, d.target)), 1);
  const maxTrafficChart = Math.max(...trafficHistory.map((d) => d.rx + d.tx), 1);

  const secondaryCards = [
    {
      label: 'Pelanggan Aktif / Isolir',
      menuId: 'customers',
      value: metrics?.counts.customersActive ?? 0,
      sub: `(${metrics?.counts.customersIsolated ?? 0} Isolir)`,
    },
    {
      label: 'Tagihan Belum Lunas',
      menuId: 'invoices',
      value: metrics?.counts.invoicesUnpaid ?? 0,
      sub: undefined,
    },
    {
      label: 'Trouble Tickets Terbuka',
      menuId: 'tickets',
      value: metrics?.counts.ticketsOpen ?? 0,
      sub: undefined,
    },
    {
      label: 'WhatsApp Sent / Failed',
      menuId: 'whatsapp',
      value: metrics?.counts.whatsappSent ?? 0,
      sub: `(${metrics?.counts.whatsappFailed ?? 0} fail)`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Alert Error */}
      {errorMessage && (
        <div className="flex items-start gap-3 rounded-2xl border border-accent-200/80 dark:border-accent-500/30 bg-accent-50 dark:bg-accent-500/10 text-accent-700 dark:text-accent-300 px-4 py-3.5 text-xs shadow-sm">
          <span className="mt-0.5 text-sm leading-none">⚠</span>
          <div>
            <div className="font-semibold">Metrik sistem gagal dimuat</div>
            <div className="mt-0.5 opacity-90">{errorMessage}</div>
          </div>
        </div>
      )}

      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-brand-600 via-brand-700 to-brand-500 text-white p-6 md:p-8 shadow-md shadow-brand-500/15">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-medium text-white mb-3">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse"></span>
              <span>Sistem BSS/OSS RoyalNet Enterprise</span>
            </div>
            <h2 className="text-xl md:text-2xl font-semibold tracking-tight">
              Selamat Datang, {user?.fullName || user?.username}!
            </h2>
            <p className="mt-1.5 text-xs text-white/85 max-w-xl leading-relaxed">
              Pusat monitoring operasional jaringan FTTH, penagihan pelanggan, dan performa RouterOS.
            </p>
          </div>

          {metrics && (
            <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 text-left md:text-right shrink-0">
              <div className="text-[11px] font-medium text-white/80">Status Kesehatan Sistem</div>
              <div className="flex items-center md:justify-end gap-2 mt-1">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    metrics.overallHealth === 'healthy' ? 'bg-emerald-300' : 'bg-amber-300'
                  }`}
                ></span>
                <span className="text-base font-semibold capitalize tracking-tight">
                  {metrics.overallHealth}
                </span>
              </div>
              <div className="text-[11px] text-white/80 mt-1 tabular-nums">
                {routersActive}/{routersTotal} MikroTik BNG • {metrics.infrastructure.oltsTotal} OLT Active
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Pendapatan */}
        <div className="surface p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Pendapatan Bulan Ini
            </span>
            {revenueGrowth !== undefined ? (
              <span className="badge-success tabular-nums">
                {revenueGrowth >= 0 ? '+' : ''}
                {revenueGrowth}% MoM
              </span>
            ) : (
              <span className="text-[11px] text-ink-400">—</span>
            )}
          </div>
          <div className="mt-3">
            <div className="text-2xl font-semibold tracking-tight text-ink-800 dark:text-ink-100 tabular-nums">
              {loading ? (
                <span className="inline-block h-7 w-40 animate-pulse rounded-lg bg-ink-200 dark:bg-ink-700" />
              ) : monthlyRevenue === undefined ? (
                '—'
              ) : (
                formatIDR(monthlyRevenue)
              )}
            </div>
            <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-1">
              Akumulasi invoice lunas & pembayaran masuk
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-ink-100 dark:border-ink-700/80 flex items-center justify-between text-xs">
            <span className="text-ink-500 dark:text-ink-400">Tagihan Belum Lunas</span>
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="font-medium tabular-nums text-amber-600 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300 transition"
            >
              {metrics?.counts.invoicesUnpaid ?? 0} Invoice →
            </button>
          </div>
        </div>

        {/* Device MikroTik */}
        <div className="surface p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Device MikroTik Aktif
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-brand-50 dark:bg-brand-600/15 text-brand-700 dark:text-brand-300 border border-brand-200/80 dark:border-brand-600/40">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
              <span>RouterOS Connected</span>
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <div className="text-2xl font-semibold tracking-tight text-ink-800 dark:text-ink-100 tabular-nums">
              {routersActive ?? '—'}{' '}
              <span className="text-sm font-normal text-ink-400 dark:text-ink-500">
                / {routersTotal ?? '—'} Unit
              </span>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-ink-100 dark:border-ink-700/80 flex items-center justify-between text-xs">
            <span className="text-ink-500 dark:text-ink-400">Sesi PPPoE / Pelanggan Aktif</span>
            <button
              type="button"
              onClick={() => onNavigate('pppoe')}
              className="font-medium tabular-nums text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 transition"
            >
              {pppoeActive ?? '—'} Active →
            </button>
          </div>
        </div>

        {/* Bandwidth */}
        <div className="surface p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Total Bandwidth Terpakai
            </span>
            <span className="text-xs font-medium tabular-nums text-ink-600 dark:text-ink-300">
              {bwUtilization !== undefined ? `${bwUtilization}% Load` : '— Load'}
            </span>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-semibold tracking-tight text-ink-800 dark:text-ink-100 tabular-nums">
              {bwTotal ?? '—'}{' '}
              <span className="text-sm font-normal text-ink-400 dark:text-ink-500">Mbps</span>
            </div>
            <div className="w-full h-2 bg-ink-100 dark:bg-ink-800 rounded-full overflow-hidden mt-2.5">
              <div
                className="h-full bg-gradient-to-r from-brand-500 to-brand-600 rounded-full transition-all duration-500"
                style={{ width: `${bwUtilization ?? 0}%` }}
              />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-ink-100 dark:border-ink-700/80 flex items-center justify-between text-xs tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
              ↓ RX: {bwRx ?? '—'} Mbps
            </span>
            <span className="text-brand-600 dark:text-brand-400 font-medium">
              ↑ TX: {bwTx ?? '—'} Mbps
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Secondary Counts */}
      {metrics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {secondaryCards.map((card) => (
            <button
              key={card.menuId}
              type="button"
              onClick={() => onNavigate(card.menuId)}
              className="surface p-4 text-left group hover:border-brand-300 dark:hover:border-brand-500/50 hover:bg-brand-50/20 dark:hover:bg-brand-600/5 focus:outline-none focus:ring-2 focus:ring-brand-500/40 transition"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink-500 dark:text-ink-400 group-hover:text-brand-600 dark:group-hover:text-brand-300 transition">
                  {card.label}
                </span>
                <svg
                  className="w-3.5 h-3.5 text-ink-300 dark:text-ink-600 group-hover:text-brand-500 dark:group-hover:text-brand-400 group-hover:translate-x-0.5 transition-all shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5l7 7-7 7" />
                </svg>
              </div>
              <div className="text-xl font-semibold tracking-tight text-ink-800 dark:text-ink-100 tabular-nums mt-1.5">
                {card.value}{' '}
                {card.sub && (
                  <span className="text-xs font-normal text-ink-400 dark:text-ink-500">
                    {card.sub}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Revenue Chart */}
        <div className="surface p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <div>
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                Grafik Pendapatan Bulanan
              </h3>
              <p className="text-xs mt-0.5 text-ink-500 dark:text-ink-400">
                Realisasi vs Target Billing (6 Bulan Terakhir)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1.5 text-ink-600 dark:text-ink-300 font-medium">
                <span className="w-2.5 h-2.5 rounded-sm bg-brand-600"></span> Realisasi
              </span>
              <span className="flex items-center gap-1.5 text-ink-500 dark:text-ink-400">
                <span className="w-2.5 h-2.5 rounded-sm bg-ink-200 dark:bg-ink-700"></span> Target
              </span>
            </div>
          </div>

          {revenueHistory.length === 0 ? (
            <div className="h-48 flex items-center justify-center rounded-xl border border-dashed border-ink-200 dark:border-ink-700 text-xs text-ink-400 dark:text-ink-500">
              Belum ada data tagihan lunas
            </div>
          ) : (
            <div className="h-48 flex items-end justify-between gap-3 pt-4 px-2 border-b border-ink-100 dark:border-ink-700/80">
              {revenueHistory.map((item) => {
                const revHeight = Math.round((item.revenue / maxRevenueChart) * 100);
                const targetHeight = Math.round((item.target / maxRevenueChart) * 100);
                return (
                  <div key={item.month} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                    <div className="w-full flex items-end justify-center gap-1.5 h-36 relative">
                      <div className="opacity-0 group-hover:opacity-100 transition pointer-events-none absolute -top-8 bg-ink-800 dark:bg-ink-700 text-white border border-ink-600 text-[11px] tabular-nums px-2.5 py-1 rounded-lg shadow-md whitespace-nowrap z-20">
                        {formatIDR(item.revenue)}
                      </div>
                      <div
                        className="w-3 sm:w-4 bg-ink-200 dark:bg-ink-700 rounded-t-md transition-all duration-300"
                        style={{ height: `${targetHeight}%` }}
                      />
                      <div
                        className="w-3 sm:w-4 bg-gradient-to-t from-brand-600 to-brand-400 rounded-t-md transition-all duration-500 group-hover:brightness-110"
                        style={{ height: `${revHeight}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-ink-500 dark:text-ink-400 pb-2">
                      {item.month}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Traffic Chart */}
        <div className="surface p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <div>
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                Trafik Bandwidth Core BNG (Mbps)
              </h3>
              <p className="text-xs mt-0.5 text-ink-500 dark:text-ink-400">
                Utilisasi Download (RX) & Upload (TX) MikroTik
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1.5 text-brand-500 dark:text-brand-400 font-medium">
                <span className="w-2.5 h-2.5 rounded-sm bg-brand-400"></span> RX (Down)
              </span>
              <span className="flex items-center gap-1.5 text-brand-600 dark:text-brand-300 font-medium">
                <span className="w-2.5 h-2.5 rounded-sm bg-brand-600"></span> TX (Up)
              </span>
            </div>
          </div>

          {trafficHistory.length === 0 ? (
            <div className="h-48 flex items-center justify-center rounded-xl border border-dashed border-ink-200 dark:border-ink-700 text-xs text-ink-400 dark:text-ink-500">
              Belum ada snapshot traffic dari worker
            </div>
          ) : (
            <div className="h-48 flex items-end justify-between gap-3 pt-4 px-2 border-b border-ink-100 dark:border-ink-700/80">
              {trafficHistory.map((slot) => {
                const rxHeight = Math.round((slot.rx / maxTrafficChart) * 100);
                const txHeight = Math.round((slot.tx / maxTrafficChart) * 100);
                return (
                  <div key={slot.time} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                    <div className="w-full flex flex-col items-center justify-end h-36 relative">
                      <div className="opacity-0 group-hover:opacity-100 transition pointer-events-none absolute -top-8 bg-ink-800 dark:bg-ink-700 text-white border border-ink-600 text-[11px] tabular-nums px-2.5 py-1 rounded-lg shadow-md whitespace-nowrap z-20">
                        RX: {slot.rx}M | TX: {slot.tx}M
                      </div>
                      <div
                        className="w-5 sm:w-7 bg-brand-600 rounded-t-md transition-all duration-300"
                        style={{ height: `${txHeight}%` }}
                      />
                      <div
                        className="w-5 sm:w-7 bg-brand-400 transition-all duration-300"
                        style={{ height: `${rxHeight}%` }}
                      />
                    </div>
                    <span className="text-[11px] tabular-nums text-ink-500 dark:text-ink-400 pb-2">
                      {slot.time}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Permissions & Quick Links */}
      <div className="surface p-6">
        <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100 tracking-tight flex items-center gap-2">
          <svg className="w-4 h-4 text-brand-500 dark:text-brand-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
          <span>Daftar Hak Akses (Permissions Granted)</span>
        </h3>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {user?.permissions.map((perm) => (
            <span
              key={perm}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-brand-50/80 dark:bg-brand-600/15 text-brand-700 dark:text-brand-300 border border-brand-200/80 dark:border-brand-600/40"
            >
              {perm}
            </span>
          ))}
          {(!user?.permissions || user.permissions.length === 0) && (
            <span className="text-xs text-ink-400 dark:text-ink-500">
              Tidak ada permission khusus
            </span>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-ink-100 dark:border-ink-700/80 flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-medium text-ink-500 dark:text-ink-400 mr-1">
            Pintas Cepat Modul:
          </span>
          <button onClick={() => onNavigate('customers')} className="btn-ghost">
            Pelanggan
          </button>
          <button onClick={() => onNavigate('invoices')} className="btn-ghost">
            Billing
          </button>
          <button onClick={() => onNavigate('network')} className="btn-ghost">
            Core BNG
          </button>
          <button onClick={() => onNavigate('olt')} className="btn-ghost">
            OLT
          </button>
          <button onClick={() => onNavigate('tickets')} className="btn-ghost">
            Tiket
          </button>
          <button onClick={() => onNavigate('agents')} className="btn-ghost">
            Mitra Agen
          </button>
        </div>
      </div>
    </div>
  );
}