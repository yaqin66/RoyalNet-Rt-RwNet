import { useEffect, useMemo, useState } from 'react';
import { systemApi, type SystemMetricsResponse } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { CustomSelect } from '../../components/CustomSelect';

type RevenueFilterMode = 'month' | 'year' | 'range';

interface RevenueSeriesPoint {
  readonly key: string;
  readonly label: string;
  readonly revenue: number;
  readonly target: number;
}

const formatIDR = (val: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(val);

const formatCompactIDR = (val: number) => {
  if (val >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(1)}M`;
  if (val >= 1_000_000) return `Rp ${(val / 1_000_000).toFixed(1)}jt`;
  if (val >= 1_000) return `Rp ${Math.round(val / 1_000)}rb`;
  return `Rp ${val}`;
};

const MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatMonthLabel(ym: string): string {
  const parts = ym.split('-');
  if (parts.length === 2) {
    const year = parts[0];
    const monthIdx = Number(parts[1]) - 1;
    if (monthIdx >= 0 && monthIdx < 12) {
      return `${MONTH_NAMES_ID[monthIdx]} ${year}`;
    }
  }
  return ym;
}

export function DashboardHome({ onNavigate }: { onNavigate: (menuId: string) => void }) {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState<SystemMetricsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [filterMode, setFilterMode] = useState<RevenueFilterMode>('range');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [rangeStart, setRangeStart] = useState<string>('');
  const [rangeEnd, setRangeEnd] = useState<string>('');
  const [hoveredRevenueIdx, setHoveredRevenueIdx] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);
    void systemApi
      .getMetrics()
      .then((res) => {
        if (cancelled) return;
        setMetrics(res.data);

        const hist = res.data.financial?.history ?? [];
        if (hist.length > 0) {
          const firstMonth = hist[0]!.month;
          const lastMonth = hist[hist.length - 1]!.month;
          const latestYear = lastMonth.split('-')[0] || String(new Date().getFullYear());

          setSelectedMonth((prev) => prev || lastMonth);
          setSelectedYear((prev) => prev || latestYear);
          setRangeStart((prev) => prev || firstMonth);
          setRangeEnd((prev) => prev || lastMonth);
        } else {
          const now = new Date();
          const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
          const currentYr = String(now.getFullYear());
          setSelectedMonth((prev) => prev || currentYm);
          setSelectedYear((prev) => prev || currentYr);
          setRangeStart((prev) => prev || currentYm);
          setRangeEnd((prev) => prev || currentYm);
        }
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

  const availableMonths = useMemo(() => {
    const set = new Set<string>(revenueHistory.map((d) => d.month));
    if (selectedMonth) set.add(selectedMonth);
    return Array.from(set).sort();
  }, [revenueHistory, selectedMonth]);

  const availableYears = useMemo(() => {
    const set = new Set<string>(
      revenueHistory.map((d) => d.month.split('-')[0]).filter((y): y is string => Boolean(y)),
    );
    if (selectedYear) set.add(selectedYear);
    if (set.size === 0) set.add(String(new Date().getFullYear()));
    return Array.from(set).sort();
  }, [revenueHistory, selectedYear]);

  const monthSelectOptions = useMemo(
    () =>
      availableMonths.map((ym) => ({
        value: ym,
        label: `${formatMonthLabel(ym)} (${ym})`,
      })),
    [availableMonths],
  );

  const yearSelectOptions = useMemo(
    () =>
      availableYears.map((yr) => ({
        value: yr,
        label: `Tahun ${yr}`,
      })),
    [availableYears],
  );

  const filteredRevenueSeries = useMemo<RevenueSeriesPoint[]>(() => {
    if (filterMode === 'month') {
      const targetRow = revenueHistory.find((d) => d.month === selectedMonth);
      const fallbackTarget = metrics?.financial?.targetRevenue ?? 0;
      return [
        {
          key: selectedMonth || 'selected',
          label: selectedMonth ? formatMonthLabel(selectedMonth) : 'Bulan Dipilih',
          revenue: targetRow ? targetRow.revenue : 0,
          target: targetRow ? targetRow.target : fallbackTarget,
        },
      ];
    }

    if (filterMode === 'year') {
      const matched = revenueHistory.filter((d) => d.month.startsWith(`${selectedYear}-`));
      return matched.map((d) => ({
        key: d.month,
        label: formatMonthLabel(d.month),
        revenue: d.revenue,
        target: d.target,
      }));
    }

    const isYearOnlyStart = /^\d{4}$/.test(rangeStart.trim());
    const isYearOnlyEnd = /^\d{4}$/.test(rangeEnd.trim());

    if (isYearOnlyStart && isYearOnlyEnd) {
      const startYr = Number(rangeStart.trim());
      const endYr = Number(rangeEnd.trim());
      const minYr = Math.min(startYr, endYr);
      const maxYr = Math.max(startYr, endYr);

      const grouped = new Map<string, { revenue: number; target: number }>();
      for (let yr = minYr; yr <= maxYr; yr++) {
        grouped.set(String(yr), { revenue: 0, target: 0 });
      }
      for (const row of revenueHistory) {
        const yrNum = Number(row.month.slice(0, 4));
        if (yrNum >= minYr && yrNum <= maxYr) {
          const cur = grouped.get(String(yrNum)) ?? { revenue: 0, target: 0 };
          grouped.set(String(yrNum), {
            revenue: cur.revenue + row.revenue,
            target: cur.target + row.target,
          });
        }
      }
      return Array.from(grouped.entries()).map(([yr, vals]) => ({
        key: yr,
        label: `Tahun ${yr}`,
        revenue: vals.revenue,
        target: vals.target,
      }));
    }

    const startVal = rangeStart.trim();
    const endVal = rangeEnd.trim();
    const [fromBound, toBound] =
      startVal && endVal && startVal > endVal ? [endVal, startVal] : [startVal, endVal];

    return revenueHistory
      .filter((d) => {
        if (fromBound && d.month < fromBound) return false;
        if (toBound && d.month > toBound) return false;
        return true;
      })
      .map((d) => ({
        key: d.month,
        label: formatMonthLabel(d.month),
        revenue: d.revenue,
        target: d.target,
      }));
  }, [filterMode, selectedMonth, selectedYear, rangeStart, rangeEnd, revenueHistory, metrics]);

  const filteredRevenueTotals = useMemo(() => {
    const totalRev = filteredRevenueSeries.reduce((acc, item) => acc + item.revenue, 0);
    const totalTgt = filteredRevenueSeries.reduce((acc, item) => acc + item.target, 0);
    return { totalRev, totalTgt };
  }, [filteredRevenueSeries]);

  const filterSubtitle = useMemo(() => {
    if (filterMode === 'month') {
      return `Rincian Per Bulan • ${selectedMonth ? formatMonthLabel(selectedMonth) : '-'}`;
    }
    if (filterMode === 'year') {
      return `Rekapitulasi Per Tahun • Tahun ${selectedYear || '-'}`;
    }
    return `Rentang Waktu • ${rangeStart || 'Awal'} s/d ${rangeEnd || 'Akhir'}`;
  }, [filterMode, selectedMonth, selectedYear, rangeStart, rangeEnd]);

  const maxRevenueChart = Math.max(
    ...filteredRevenueSeries.map((d) => Math.max(d.revenue, d.target)),
    1,
  );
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
      menuId: 'billing-ops',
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
      menuId: 'whatsapp-gateway',
      value: metrics?.counts.whatsappSent ?? 0,
      sub: `(${metrics?.counts.whatsappFailed ?? 0} fail)`,
    },
  ];

  return (
    <div className="max-w-[1360px] mx-auto w-full space-y-5">
      {errorMessage && (
        <div className="flex items-start gap-3 rounded-2xl border border-accent-200/80 dark:border-accent-500/30 bg-accent-50 dark:bg-accent-500/10 text-accent-700 dark:text-accent-300 px-4 py-3 text-xs shadow-sm">
          <span className="mt-0.5 text-sm leading-none">⚠</span>
          <div>
            <div className="font-semibold">Metrik sistem gagal dimuat</div>
            <div className="mt-0.5 opacity-90">{errorMessage}</div>
          </div>
        </div>
      )}

      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-brand-600 via-brand-700 to-brand-500 text-white p-5 md:p-6 shadow-md shadow-brand-500/15">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-medium text-white mb-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              <span>Sistem BSS/OSS RoyalNet Enterprise</span>
            </div>
            <h2 className="text-xl md:text-2xl font-semibold tracking-tight">
              Selamat Datang, {user?.fullName || user?.username}!
            </h2>
            <p className="mt-1 text-xs text-white/85 max-w-xl leading-relaxed">
              Pusat monitoring operasional jaringan FTTH, penagihan pelanggan, dan performa RouterOS.
            </p>
          </div>

          {metrics && (
            <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 text-left md:text-right shrink-0">
              <div className="text-[11px] font-medium text-white/80">Status Kesehatan Sistem</div>
              <div className="flex items-center md:justify-end gap-2 mt-1">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    metrics.overallHealth === 'healthy' ? 'bg-emerald-300' : 'bg-amber-300'
                  }`}
                />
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface p-4 flex flex-col justify-between">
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
          <div className="mt-2.5">
            <div className="text-xl lg:text-2xl font-semibold tracking-tight text-ink-800 dark:text-ink-100 tabular-nums">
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
          <div className="mt-3.5 pt-3 border-t border-ink-100 dark:border-ink-700/80 flex items-center justify-between text-xs">
            <span className="text-ink-500 dark:text-ink-400">Tagihan Belum Lunas</span>
            <button
              type="button"
              onClick={() => onNavigate('billing-ops')}
              className="font-medium tabular-nums text-amber-600 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300 transition"
            >
              {metrics?.counts.invoicesUnpaid ?? 0} Invoice →
            </button>
          </div>
        </div>

        <div className="surface p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Device MikroTik Aktif
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-brand-50 dark:bg-brand-600/15 text-brand-700 dark:text-brand-300 border border-brand-200/80 dark:border-brand-600/40">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
              <span>RouterOS Connected</span>
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <div className="text-xl lg:text-2xl font-semibold tracking-tight text-ink-800 dark:text-ink-100 tabular-nums">
              {routersActive ?? '—'}{' '}
              <span className="text-sm font-normal text-ink-400 dark:text-ink-500">
                / {routersTotal ?? '—'} Unit
              </span>
            </div>
          </div>
          <div className="mt-3.5 pt-3 border-t border-ink-100 dark:border-ink-700/80 flex items-center justify-between text-xs">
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

        <div className="surface p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Total Bandwidth Terpakai
            </span>
            <span className="text-xs font-medium tabular-nums text-ink-600 dark:text-ink-300">
              {bwUtilization !== undefined ? `${bwUtilization}% Load` : '— Load'}
            </span>
          </div>
          <div className="mt-2.5">
            <div className="text-xl lg:text-2xl font-semibold tracking-tight text-ink-800 dark:text-ink-100 tabular-nums">
              {bwTotal ?? '—'}{' '}
              <span className="text-sm font-normal text-ink-400 dark:text-ink-500">Mbps</span>
            </div>
            <div className="w-full h-2 bg-ink-100 dark:bg-ink-800 rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-gradient-to-r from-brand-500 to-brand-600 rounded-full transition-all duration-500"
                style={{ width: `${bwUtilization ?? 0}%` }}
              />
            </div>
          </div>
          <div className="mt-3.5 pt-3 border-t border-ink-100 dark:border-ink-700/80 flex items-center justify-between text-xs tabular-nums">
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
              className="surface p-3.5 text-left group hover:border-brand-300 dark:hover:border-brand-500/50 hover:bg-brand-50/20 dark:hover:bg-brand-600/5 focus:outline-none focus:ring-2 focus:ring-brand-500/40 transition"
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
              <div className="text-xl font-semibold tracking-tight text-ink-800 dark:text-ink-100 tabular-nums mt-1">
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Revenue Chart */}
        <div className="surface p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                  Grafik Pendapatan Bulanan
                </h3>
                <p className="text-xs mt-0.5 text-ink-500 dark:text-ink-400">{filterSubtitle}</p>
              </div>

              <div className="inline-flex rounded-xl bg-ink-100 dark:bg-ink-800/90 p-1 border border-ink-200/70 dark:border-ink-700/80">
                {(
                  [
                    { id: 'month', label: 'Per Bulan' },
                    { id: 'year', label: 'Per Tahun' },
                    { id: 'range', label: 'Range' },
                  ] as const
                ).map((tab) => {
                  const active = filterMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterMode(tab.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                        active
                          ? 'bg-white dark:bg-ink-700 text-brand-600 dark:text-brand-300 shadow-xs'
                          : 'text-ink-500 dark:text-ink-400 hover:text-ink-800 dark:hover:text-ink-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {filterMode === 'month' && (
                <CustomSelect
                  value={selectedMonth}
                  onChange={setSelectedMonth}
                  options={monthSelectOptions}
                  placeholder="Pilih Bulan..."
                  className="w-full sm:w-48"
                />
              )}

              {filterMode === 'year' && (
                <CustomSelect
                  value={selectedYear}
                  onChange={setSelectedYear}
                  options={yearSelectOptions}
                  placeholder="Pilih Tahun..."
                  className="w-full sm:w-40"
                />
              )}

              {filterMode === 'range' && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <input
                    type="text"
                    aria-label="Dari Bulan atau Tahun"
                    placeholder="Dari (YYYY-MM / YYYY)"
                    value={rangeStart}
                    onChange={(e) => setRangeStart(e.target.value)}
                    className="field py-1.5 px-2.5 text-xs w-36 tabular-nums"
                  />
                  <span className="text-ink-400 font-medium">s/d</span>
                  <input
                    type="text"
                    aria-label="Sampai Bulan atau Tahun"
                    placeholder="Sampai (YYYY-MM / YYYY)"
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(e.target.value)}
                    className="field py-1.5 px-2.5 text-xs w-36 tabular-nums"
                  />
                </div>
              )}
            </div>

            <div className="mt-3.5 pt-3 border-t border-ink-100 dark:border-ink-700/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <span className="text-ink-500 dark:text-ink-400">
                  Total Realisasi:{' '}
                  <strong className="font-semibold text-ink-800 dark:text-ink-100">
                    {formatIDR(filteredRevenueTotals.totalRev)}
                  </strong>
                </span>
                <span className="text-ink-400 dark:text-ink-500 hidden sm:inline">•</span>
                <span className="text-ink-500 dark:text-ink-400">
                  Target:{' '}
                  <strong className="font-medium text-ink-700 dark:text-ink-200">
                    {formatIDR(filteredRevenueTotals.totalTgt)}
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1.5 text-ink-700 dark:text-ink-200 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-brand-600" /> Realisasi
                </span>
                <span className="flex items-center gap-1.5 text-ink-500 dark:text-ink-400">
                  <span className="w-2.5 h-2.5 rounded-full bg-ink-200 dark:bg-ink-700" />{' '}
                  Target
                </span>
              </div>
            </div>
          </div>

          {filteredRevenueSeries.length === 0 ? (
            <div className="mt-4 h-48 flex items-center justify-center rounded-xl border border-dashed border-ink-200 dark:border-ink-700 text-xs text-ink-400 dark:text-ink-500">
              Tidak ada data pendapatan pada filter yang dipilih
            </div>
          ) : (
            <div className="mt-3.5 relative h-48 rounded-xl bg-gradient-to-b from-ink-50/70 to-transparent dark:from-ink-900/40 p-3 pt-5 border border-ink-100 dark:border-ink-800/80">
              <div className="pointer-events-none absolute inset-x-3 top-5 bottom-8 flex flex-col justify-between">
                {[100, 50, 0].map((pct) => (
                  <div key={pct} className="w-full flex items-center gap-2">
                    <span className="text-[10px] tabular-nums text-ink-400 dark:text-ink-500 w-12 text-right shrink-0">
                      {formatCompactIDR((maxRevenueChart * pct) / 100)}
                    </span>
                    <div className="flex-1 border-b border-dashed border-ink-200/80 dark:border-ink-700/70" />
                  </div>
                ))}
              </div>

              <div className="relative z-10 h-full flex items-end justify-around gap-2 sm:gap-3 pl-14 pr-1 pb-6">
                {filteredRevenueSeries.map((item, idx) => {
                  const revPct = Math.max(
                    item.revenue > 0 ? 6 : 0,
                    Math.round((item.revenue / maxRevenueChart) * 100),
                  );
                  const tgtPct = Math.max(
                    item.target > 0 ? 6 : 0,
                    Math.round((item.target / maxRevenueChart) * 100),
                  );
                  const isHovered = hoveredRevenueIdx === idx;
                  const totalItems = filteredRevenueSeries.length;
                  const tooltipAlignClass =
                    totalItems <= 1
                      ? 'left-1/2 -translate-x-1/2'
                      : idx === 0
                        ? 'left-0'
                        : idx >= totalItems - 1
                          ? 'right-0'
                          : 'left-1/2 -translate-x-1/2';

                  return (
                    <div
                      key={item.key}
                      onMouseEnter={() => setHoveredRevenueIdx(idx)}
                      onMouseLeave={() => setHoveredRevenueIdx(null)}
                      className="flex-1 max-w-[76px] flex flex-col items-center h-full justify-end relative cursor-pointer"
                    >
                      <div
                        className={`transition-all duration-150 pointer-events-none absolute -top-11 ${tooltipAlignClass} bg-ink-900 dark:bg-ink-700 text-white border border-ink-700 dark:border-ink-600 text-[10px] tabular-nums px-2.5 py-1.5 rounded-xl shadow-lg whitespace-nowrap z-30 ${
                          isHovered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
                        }`}
                      >
                        <div className="font-semibold text-brand-300">
                          Realisasi: {formatIDR(item.revenue)}
                        </div>
                        <div className="text-ink-300">Target: {formatIDR(item.target)}</div>
                      </div>

                      <div className="w-full flex items-end justify-center gap-1 h-28">
                        <div
                          className="w-2.5 sm:w-3.5 bg-ink-200/90 dark:bg-ink-700/90 rounded-t-md transition-all duration-300"
                          style={{ height: `${tgtPct}%` }}
                        />
                        <div
                          className={`w-2.5 sm:w-3.5 bg-gradient-to-t from-brand-700 via-brand-600 to-brand-400 rounded-t-md shadow-xs transition-all duration-300 ${
                            isHovered ? 'brightness-110 scale-x-105' : ''
                          }`}
                          style={{ height: `${revPct}%` }}
                        />
                      </div>

                      <span className="mt-2 text-[10px] sm:text-[11px] font-medium text-ink-600 dark:text-ink-300 truncate max-w-full">
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Traffic Chart */}
        <div className="surface p-5 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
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
                <span className="w-2.5 h-2.5 rounded-sm bg-brand-400" /> RX (Down)
              </span>
              <span className="flex items-center gap-1.5 text-brand-600 dark:text-brand-300 font-medium">
                <span className="w-2.5 h-2.5 rounded-sm bg-brand-600" /> TX (Up)
              </span>
            </div>
          </div>

          {trafficHistory.length === 0 ? (
            <div className="h-48 flex items-center justify-center rounded-xl border border-dashed border-ink-200 dark:border-ink-700 text-xs text-ink-400 dark:text-ink-500">
              Belum ada snapshot traffic dari worker
            </div>
          ) : (
            <div className="h-48 flex items-end justify-between gap-3 pt-4 px-2 border-b border-ink-100 dark:border-ink-700/80">
              {trafficHistory.map((slot, idx) => {
                const rxHeight = Math.round((slot.rx / maxTrafficChart) * 100);
                const txHeight = Math.round((slot.tx / maxTrafficChart) * 100);
                const totalSlots = trafficHistory.length;
                const slotTooltipPos =
                  idx === 0
                    ? 'left-0'
                    : idx >= totalSlots - 1
                      ? 'right-0'
                      : 'left-1/2 -translate-x-1/2';

                return (
                  <div
                    key={slot.time}
                    className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
                  >
                    <div className="w-full flex flex-col items-center justify-end h-32 relative">
                      <div
                        className={`opacity-0 group-hover:opacity-100 transition pointer-events-none absolute -top-8 ${slotTooltipPos} bg-ink-800 dark:bg-ink-700 text-white border border-ink-600 text-[11px] tabular-nums px-2.5 py-1 rounded-lg shadow-md whitespace-nowrap z-20`}
                      >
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

      {/* Quick Links */}
      <div className="surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-ink-500 dark:text-ink-400 mr-1">
            Pintas Cepat Modul:
          </span>
          <button type="button" onClick={() => onNavigate('monitoring-mikrotik')} className="btn-ghost">
            Monitoring MikroTik
          </button>
          <button type="button" onClick={() => onNavigate('monitoring-olt')} className="btn-ghost">
            Monitoring OLT
          </button>
          <button type="button" onClick={() => onNavigate('monitoring-server')} className="btn-ghost">
            Monitoring Server
          </button>
          <button type="button" onClick={() => onNavigate('customers')} className="btn-ghost">
            Pelanggan
          </button>
          <button type="button" onClick={() => onNavigate('billing-ops')} className="btn-ghost">
            Billing
          </button>
          <button type="button" onClick={() => onNavigate('tickets')} className="btn-ghost">
            Tiket
          </button>
          <button type="button" onClick={() => onNavigate('agents')} className="btn-ghost">
            Mitra Agen
          </button>
        </div>
      </div>
    </div>
  );
}