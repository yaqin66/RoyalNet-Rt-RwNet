import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  networkApi,
  type NetworkRouterSummary,
  type PppActiveSessionSummary,
  type RouterTelemetrySummary,
} from '../../api/client';
import { CustomSelect } from '../../components/CustomSelect';

function formatBytes(raw: string | number): string {
  const bytes = Number(raw || 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, idx)).toFixed(1)} ${units[idx]}`;
}

function formatBps(raw: string | number): string {
  const bps = Number(raw || 0);
  if (!Number.isFinite(bps) || bps <= 0) return '0 bps';
  if (bps >= 1_000_000_000) return `${(bps / 1_000_000_000).toFixed(2)} Gbps`;
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`;
  if (bps >= 1_000) return `${(bps / 1_000).toFixed(1)} Kbps`;
  return `${Math.round(bps)} bps`;
}

export function MikroTikMonitorPage() {
  const [routers, setRouters] = useState<NetworkRouterSummary[]>([]);
  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [telemetry, setTelemetry] = useState<RouterTelemetrySummary | null>(null);
  const [activeSessions, setActiveSessions] = useState<PppActiveSessionSummary[]>([]);

  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );
  const [ifaceFilter, setIfaceFilter] = useState<'all' | 'up' | 'down' | 'errors'>('all');
  const [ifaceSearch, setIfaceSearch] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleVisibility = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const loadRouters = useCallback(async () => {
    try {
      const res = await networkApi.listRouters();
      setRouters(res.data);
      setSelectedRouterId((prev) => {
        if (prev && res.data.some((r) => r.id === prev)) return prev;
        return res.data.find((r) => r.isMaster)?.id || res.data[0]?.id || '';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar router MikroTik');
    }
  }, []);

  const fetchRouterLive = useCallback(async (routerId: string, silent = false) => {
    if (!routerId) {
      setTelemetry(null);
      setActiveSessions([]);
      return;
    }
    try {
      if (!silent) setLoading(true);
      setError(null);
      const [telRes, pppRes] = await Promise.allSettled([
        networkApi.getRouterTelemetry(routerId),
        networkApi.listPppActive(routerId),
      ]);

      if (telRes.status === 'fulfilled') {
        setTelemetry(telRes.value.data);
      } else if (!silent) {
        setError(
          telRes.reason instanceof Error
            ? telRes.reason.message
            : 'Gagal mengambil telemetri resource & interface router',
        );
      }

      if (pppRes.status === 'fulfilled') {
        setActiveSessions(pppRes.value);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRouters();
  }, [loadRouters]);

  useEffect(() => {
    if (!selectedRouterId) return;
    void fetchRouterLive(selectedRouterId, false);
  }, [selectedRouterId, fetchRouterLive]);

  useEffect(() => {
    if (!selectedRouterId || !autoRefresh || !isPageVisible) return;
    const intervalId = window.setInterval(() => {
      void fetchRouterLive(selectedRouterId, true);
    }, 8_000);
    return () => window.clearInterval(intervalId);
  }, [selectedRouterId, autoRefresh, isPageVisible, fetchRouterLive]);

  const routerOptions = useMemo(
    () =>
      routers.map((r) => ({
        value: r.id,
        label: `${r.kode} — ${r.nama}`,
        subLabel: `${r.host}:${r.apiPort} • ${r.isActive ? r.healthStatus : 'kill-switch'}`,
      })),
    [routers],
  );

  const resourceStats = useMemo(() => {
    const cpuPct = telemetry ? Math.min(100, Math.max(0, Number(telemetry.cpuLoadPct || 0))) : 0;
    const totalMem = telemetry ? Number(telemetry.totalMemoryBytes || 0) : 0;
    const freeMem = telemetry ? Number(telemetry.freeMemoryBytes || 0) : 0;
    const usedMem = Math.max(0, totalMem - freeMem);
    const memPct = totalMem > 0 ? Math.min(100, Math.round((usedMem / totalMem) * 100)) : 0;

    const totalHdd = telemetry ? Number(telemetry.totalHddBytes || 0) : 0;
    const freeHdd = telemetry ? Number(telemetry.freeHddBytes || 0) : 0;
    const usedHdd = Math.max(0, totalHdd - freeHdd);
    const hddPct = totalHdd > 0 ? Math.min(100, Math.round((usedHdd / totalHdd) * 100)) : 0;

    return { cpuPct, totalMem, usedMem, memPct, totalHdd, usedHdd, hddPct };
  }, [telemetry]);

  const interfaceSummary = useMemo(() => {
    const list = telemetry?.interfaces ?? [];
    let upCount = 0;
    let downCount = 0;
    let errorIfaces = 0;
    let totalRxBps = 0;
    let totalTxBps = 0;

    for (const iface of list) {
      if (iface.running) upCount += 1;
      else downCount += 1;
      const errCount = (iface.rxDrop ?? 0) + (iface.txDrop ?? 0) + (iface.crcError ?? 0);
      if (errCount > 0) errorIfaces += 1;
      totalRxBps += Number(iface.rxBps || 0);
      totalTxBps += Number(iface.txBps || 0);
    }

    return {
      total: list.length,
      upCount,
      downCount,
      errorIfaces,
      totalRxBps,
      totalTxBps,
    };
  }, [telemetry]);

  const filteredInterfaces = useMemo(() => {
    const list = telemetry?.interfaces ?? [];
    const q = ifaceSearch.trim().toLowerCase();
    return list.filter((iface) => {
      const errCount = (iface.rxDrop ?? 0) + (iface.txDrop ?? 0) + (iface.crcError ?? 0);
      if (ifaceFilter === 'up' && !iface.running) return false;
      if (ifaceFilter === 'down' && iface.running) return false;
      if (ifaceFilter === 'errors' && errCount <= 0) return false;
      if (!q) return true;
      return (
        iface.name.toLowerCase().includes(q) ||
        (iface.type ?? '').toLowerCase().includes(q)
      );
    });
  }, [telemetry, ifaceFilter, ifaceSearch]);

  const getBarTone = (pct: number) => {
    if (pct >= 85) return 'bg-accent-500';
    if (pct >= 65) return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  const isRealtimeActive = autoRefresh && isPageVisible && Boolean(selectedRouterId);

  return (
    <div className="max-w-[1360px] mx-auto w-full space-y-5">
      {/* Header & Kontrol Realtime */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="page-title">Monitoring MikroTik RouterOS</h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                isRealtimeActive
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/35'
                  : 'bg-ink-100 dark:bg-ink-800 text-ink-500 dark:text-ink-400 border-ink-200/80 dark:border-ink-700'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isRealtimeActive ? 'bg-emerald-500 animate-pulse' : 'bg-ink-400'
                }`}
              />
              <span>
                {isRealtimeActive
                  ? 'Live 8s'
                  : autoRefresh && !isPageVisible
                    ? 'Jeda (Tab Nonaktif)'
                    : 'Manual'}
              </span>
            </span>
          </div>
          <p className="page-subtitle">
            {telemetry
              ? `${telemetry.kode} (${telemetry.host}:${telemetry.apiPort}) • Sesi PPPoE Aktif: ${activeSessions.length} • Update: ${new Date(telemetry.collectedAt).toLocaleTimeString('id-ID')}`
              : 'Pemantauan resource CPU, RAM, disk, uptime, trafik interface, dan sesi PPPoE router'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CustomSelect
            value={selectedRouterId}
            onChange={setSelectedRouterId}
            options={routerOptions}
            placeholder="Pilih Router..."
            className="w-full sm:w-64"
          />

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`px-3 py-2 rounded-xl text-xs font-medium border transition ${
              autoRefresh
                ? 'bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 border-brand-200/80 dark:border-brand-500/35'
                : 'btn-ghost'
            }`}
          >
            {autoRefresh ? 'Auto-Refresh: ON' : 'Auto-Refresh: OFF'}
          </button>

          <button
            type="button"
            disabled={!selectedRouterId || loading}
            onClick={() => void fetchRouterLive(selectedRouterId, false)}
            className="btn-primary inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <svg
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.8}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            <span>{loading ? 'Memuat...' : 'Cek Sekarang'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Resource Cards with Progress Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">CPU Load</span>
            <span className="font-mono text-[11px] text-ink-400">
              {telemetry ? `${telemetry.cpuCount} core` : 'RouterOS'}
            </span>
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-ink-800 dark:text-ink-100">
            {telemetry ? `${resourceStats.cpuPct.toFixed(1)}%` : '—'}
          </div>
          <div className="w-full h-1.5 rounded-full bg-ink-100 dark:bg-ink-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${getBarTone(resourceStats.cpuPct)}`}
              style={{ width: `${resourceStats.cpuPct}%` }}
            />
          </div>
        </div>

        <div className="surface p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">RAM Terpakai</span>
            <span className="font-mono text-[11px] text-ink-400 tabular-nums">
              {telemetry
                ? `${formatBytes(resourceStats.usedMem)} / ${formatBytes(resourceStats.totalMem)}`
                : '—'}
            </span>
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-ink-800 dark:text-ink-100">
            {telemetry ? `${resourceStats.memPct}%` : '—'}
          </div>
          <div className="w-full h-1.5 rounded-full bg-ink-100 dark:bg-ink-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${getBarTone(resourceStats.memPct)}`}
              style={{ width: `${resourceStats.memPct}%` }}
            />
          </div>
        </div>

        <div className="surface p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">Disk / Storage</span>
            <span className="font-mono text-[11px] text-ink-400 tabular-nums">
              {telemetry
                ? `${formatBytes(resourceStats.usedHdd)} / ${formatBytes(resourceStats.totalHdd)}`
                : '—'}
            </span>
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-ink-800 dark:text-ink-100">
            {telemetry ? `${resourceStats.hddPct}%` : '—'}
          </div>
          <div className="w-full h-1.5 rounded-full bg-ink-100 dark:bg-ink-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${getBarTone(resourceStats.hddPct)}`}
              style={{ width: `${resourceStats.hddPct}%` }}
            />
          </div>
        </div>

        <div className="surface p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">Uptime & Sesi PPPoE</span>
            <span className="badge-brand tabular-nums">{activeSessions.length} Active</span>
          </div>
          <div className="text-lg font-semibold font-mono tabular-nums text-brand-600 dark:text-brand-300 pt-0.5">
            {telemetry?.uptime ?? '—'}
          </div>
          <div className="text-[11px] font-mono text-ink-500 dark:text-ink-400 tabular-nums">
            {telemetry?.boardTempC != null ? `${telemetry.boardTempC}°C` : 'Suhu —'}
            {telemetry?.voltageV != null ? ` • ${telemetry.voltageV}V` : ''}
          </div>
        </div>
      </div>

      {/* Ringkasan Trafik & Link Interface */}
      <div className="surface p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <span className="text-ink-500 dark:text-ink-400">
            Interface UP:{' '}
            <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
              {interfaceSummary.upCount}
            </strong>{' '}
            / {interfaceSummary.total}
          </span>
          <span className="text-ink-500 dark:text-ink-400">
            DOWN:{' '}
            <strong className="font-semibold text-ink-700 dark:text-ink-200">
              {interfaceSummary.downCount}
            </strong>
          </span>
          <span className="text-ink-500 dark:text-ink-400">
            Drop/CRC:{' '}
            <strong
              className={`font-semibold ${
                interfaceSummary.errorIfaces > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-ink-700 dark:text-ink-200'
              }`}
            >
              {interfaceSummary.errorIfaces} iface
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-4 font-mono tabular-nums text-[11px]">
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
            ↓ RX: {formatBps(interfaceSummary.totalRxBps)}
          </span>
          <span className="text-brand-600 dark:text-brand-400 font-medium">
            ↑ TX: {formatBps(interfaceSummary.totalTxBps)}
          </span>
        </div>
      </div>

      {/* Tabel Statistik & Trafik Interface */}
      <div className="surface overflow-hidden">
        <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Statistik & Trafik Interface
            </h3>
            <span className="counter-pill">{filteredInterfaces.length}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={ifaceSearch}
              onChange={(e) => setIfaceSearch(e.target.value)}
              placeholder="Filter nama interface..."
              className="field text-xs py-1.5 w-full sm:w-48"
            />
            <div className="inline-flex items-center p-1 rounded-xl bg-ink-100/80 dark:bg-ink-900 border border-ink-200/70 dark:border-ink-700/80 text-[11px]">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'up', label: 'UP' },
                  { id: 'down', label: 'DOWN' },
                  { id: 'errors', label: 'Error' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setIfaceFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition ${
                    ifaceFilter === tab.id
                      ? 'bg-white dark:bg-ink-800 text-ink-800 dark:text-ink-100 shadow-xs'
                      : 'text-ink-500 dark:text-ink-400 hover:text-ink-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3 px-4 font-medium">Interface</th>
                <th className="py-3 px-4 font-medium">Tipe</th>
                <th className="py-3 px-4 font-medium">Link</th>
                <th className="py-3 px-4 font-medium">RX Rate</th>
                <th className="py-3 px-4 font-medium">TX Rate</th>
                <th className="py-3 px-4 font-medium text-right">Drop / CRC</th>
              </tr>
            </thead>
            <tbody>
              {filteredInterfaces.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-ink-400 dark:text-ink-500">
                    {loading
                      ? 'Memuat data interface router...'
                      : 'Tidak ada data interface yang sesuai dengan filter.'}
                  </td>
                </tr>
              ) : (
                filteredInterfaces.map((iface) => {
                  const errCount = (iface.rxDrop ?? 0) + (iface.txDrop ?? 0) + (iface.crcError ?? 0);
                  return (
                    <tr key={iface.name}>
                      <td className="py-3 px-4 font-mono text-xs font-medium text-ink-800 dark:text-ink-100">
                        {iface.name}
                      </td>
                      <td className="py-3 px-4 text-xs text-ink-500 dark:text-ink-400">
                        {iface.type || '-'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={iface.running ? 'badge-success' : 'badge-neutral'}>
                          {iface.running ? 'UP' : 'DOWN'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatBps(iface.rxBps)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-brand-600 dark:text-brand-400 tabular-nums">
                        {formatBps(iface.txBps)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-right tabular-nums">
                        <span
                          className={
                            errCount > 0
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-ink-500 dark:text-ink-400'
                          }
                        >
                          {errCount}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}