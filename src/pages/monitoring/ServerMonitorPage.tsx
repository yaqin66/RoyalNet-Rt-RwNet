import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest, systemApi, type SystemMetricsResponse } from '../../api/client';

export interface HostServerMetricsDto {
  readonly hostname: string;
  readonly platform: string;
  readonly arch: string;
  readonly uptimeSeconds: number;
  readonly loadAvg1m: number;
  readonly loadAvg5m: number;
  readonly loadAvg15m: number;
  readonly cpuCores: number;
  readonly cpuUsagePct: number;
  readonly totalMemoryBytes: number;
  readonly freeMemoryBytes: number;
  readonly totalDiskBytes: number;
  readonly freeDiskBytes: number;
  readonly collectedAt: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, idx)).toFixed(1)} ${units[idx]}`;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}h ${h}j ${m}m`;
  if (h > 0) return `${h}j ${m}m`;
  return `${m}m`;
}

export function ServerMonitorPage() {
  const [hostMetrics, setHostMetrics] = useState<HostServerMetricsDto | null>(null);
  const [sysMetrics, setSysMetrics] = useState<SystemMetricsResponse | null>(null);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [copiedHost, setCopiedHost] = useState<boolean>(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleVisibility = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const loadServerTelemetry = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError(null);

      const [hostRes, sysRes] = await Promise.allSettled([
        apiRequest<{ data: HostServerMetricsDto }>('/system/host-metrics'),
        systemApi.getMetrics(),
      ]);

      if (sysRes.status === 'fulfilled') {
        setSysMetrics(sysRes.value.data);
      }

      if (hostRes.status === 'fulfilled') {
        setHostMetrics(hostRes.value.data);
      } else if (sysRes.status !== 'fulfilled' && !silent) {
        setError(
          hostRes.reason instanceof Error
            ? hostRes.reason.message
            : 'Gagal memuat telemetri server',
        );
      }

      setLastUpdatedAt(new Date().toLocaleTimeString('id-ID'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadServerTelemetry(false);
  }, [loadServerTelemetry]);

  useEffect(() => {
    if (!autoRefresh || !isPageVisible) return;
    const timer = window.setInterval(() => {
      void loadServerTelemetry(true);
    }, 8_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, isPageVisible, loadServerTelemetry]);

  const handleCopyHostname = () => {
    if (!hostMetrics?.hostname) return;
    void navigator.clipboard.writeText(hostMetrics.hostname);
    setCopiedHost(true);
    window.setTimeout(() => setCopiedHost(false), 1800);
  };

  const computed = useMemo(() => {
    const cpuPct = hostMetrics
      ? Math.min(100, Math.max(0, Number(hostMetrics.cpuUsagePct || 0)))
      : 0;

    const totalMem = hostMetrics ? Number(hostMetrics.totalMemoryBytes || 0) : 0;
    const freeMem = hostMetrics ? Number(hostMetrics.freeMemoryBytes || 0) : 0;
    const usedMem = Math.max(0, totalMem - freeMem);
    const memPct = totalMem > 0 ? Math.min(100, Math.round((usedMem / totalMem) * 100)) : 0;

    const totalDisk = hostMetrics ? Number(hostMetrics.totalDiskBytes || 0) : 0;
    const freeDisk = hostMetrics ? Number(hostMetrics.freeDiskBytes || 0) : 0;
    const usedDisk = Math.max(0, totalDisk - freeDisk);
    const diskPct = totalDisk > 0 ? Math.min(100, Math.round((usedDisk / totalDisk) * 100)) : 0;

    return {
      cpuPct,
      totalMem,
      usedMem,
      memPct,
      totalDisk,
      usedDisk,
      diskPct,
    };
  }, [hostMetrics]);

  const getBarTone = (pct: number) => {
    if (pct >= 85) return 'bg-accent-500';
    if (pct >= 65) return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  const isRealtimeActive = autoRefresh && isPageVisible;

  return (
    <div className="max-w-[1360px] mx-auto w-full space-y-5">
      {/* Header & Kontrol */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="page-title">Monitoring Server & Layanan Sistem</h2>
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
                  : !isPageVisible
                    ? 'Jeda (Tab Nonaktif)'
                    : 'Manual'}
              </span>
            </span>
          </div>
          <p className="page-subtitle">
            {hostMetrics
              ? `${hostMetrics.hostname} (${hostMetrics.platform} • ${hostMetrics.arch}) • Uptime: ${formatDuration(hostMetrics.uptimeSeconds)}`
              : 'Kesehatan resource server aplikasi, load average, antrean worker, dan status layanan'}
            {lastUpdatedAt ? ` • Update: ${lastUpdatedAt}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hostMetrics?.hostname && (
            <button
              type="button"
              onClick={handleCopyHostname}
              className="btn-ghost px-3 py-2 text-xs font-mono"
            >
              {copiedHost ? 'Host Tersalin' : `Host: ${hostMetrics.hostname}`}
            </button>
          )}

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
            disabled={loading}
            onClick={() => void loadServerTelemetry(false)}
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
            <span>{loading ? 'Memuat...' : 'Refresh Server'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Resource Host Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">CPU Server</span>
            <span className="font-mono text-[11px] text-ink-400">
              {hostMetrics ? `${hostMetrics.cpuCores} vCPU` : 'Host'}
            </span>
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-ink-800 dark:text-ink-100">
            {hostMetrics ? `${computed.cpuPct.toFixed(1)}%` : '—'}
          </div>
          <div className="w-full h-1.5 rounded-full bg-ink-100 dark:bg-ink-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${getBarTone(computed.cpuPct)}`}
              style={{ width: `${computed.cpuPct}%` }}
            />
          </div>
        </div>

        <div className="surface p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">RAM Server</span>
            <span className="font-mono text-[11px] text-ink-400 tabular-nums">
              {hostMetrics
                ? `${formatBytes(computed.usedMem)} / ${formatBytes(computed.totalMem)}`
                : '—'}
            </span>
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-ink-800 dark:text-ink-100">
            {hostMetrics ? `${computed.memPct}%` : '—'}
          </div>
          <div className="w-full h-1.5 rounded-full bg-ink-100 dark:bg-ink-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${getBarTone(computed.memPct)}`}
              style={{ width: `${computed.memPct}%` }}
            />
          </div>
        </div>

        <div className="surface p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">Storage / Disk</span>
            <span className="font-mono text-[11px] text-ink-400 tabular-nums">
              {hostMetrics
                ? `${formatBytes(computed.usedDisk)} / ${formatBytes(computed.totalDisk)}`
                : '—'}
            </span>
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-ink-800 dark:text-ink-100">
            {hostMetrics ? `${computed.diskPct}%` : '—'}
          </div>
          <div className="w-full h-1.5 rounded-full bg-ink-100 dark:bg-ink-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${getBarTone(computed.diskPct)}`}
              style={{ width: `${computed.diskPct}%` }}
            />
          </div>
        </div>

        <div className="surface p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">Kesehatan Sistem</span>
            <span
              className={
                sysMetrics?.overallHealth === 'healthy' ? 'badge-success' : 'badge-warning'
              }
            >
              {sysMetrics?.overallHealth ?? 'online'}
            </span>
          </div>
          <div className="text-sm font-semibold font-mono tabular-nums text-ink-800 dark:text-ink-100 pt-0.5">
            {hostMetrics
              ? `Load: ${hostMetrics.loadAvg1m.toFixed(2)} / ${hostMetrics.loadAvg5m.toFixed(2)} / ${hostMetrics.loadAvg15m.toFixed(2)}`
              : 'API & Worker Aktif'}
          </div>
          <div className="text-[11px] text-ink-500 dark:text-ink-400">
            {hostMetrics
              ? `Uptime ${formatDuration(hostMetrics.uptimeSeconds)}`
              : 'Endpoint /system/host-metrics opsional'}
          </div>
        </div>
      </div>

      {/* Ringkasan Antrean & Layanan */}
      {sysMetrics && (
        <div className="surface overflow-hidden">
          <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Status Antrean Outbox, Worker & Notifikasi
            </h3>
            <span className="text-[11px] text-ink-400 font-mono">
              {new Date(sysMetrics.timestamp).toLocaleTimeString('id-ID')}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-ink-100 dark:divide-ink-800 text-xs">
            <div className="p-4 space-y-1">
              <div className="text-ink-500 dark:text-ink-400">Outbox Pending</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {sysMetrics.counts.outboxPending}
              </div>
              <div className="text-[11px] text-ink-400">
                Dead-letter: {sysMetrics.counts.outboxFailedDeadLetter}
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-ink-500 dark:text-ink-400">Network Jobs Running</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-brand-600 dark:text-brand-400">
                {sysMetrics.counts.networkJobsRunning}
              </div>
              <div className="text-[11px] text-ink-400">
                Dead-letter: {sysMetrics.counts.networkJobsDeadLetter}
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-ink-500 dark:text-ink-400">Tiket Terbuka</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-ink-800 dark:text-ink-100">
                {sysMetrics.counts.ticketsOpen}
              </div>
              <div className="text-[11px] text-ink-400">
                Pelanggan aktif: {sysMetrics.counts.customersActive}
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-ink-500 dark:text-ink-400">WhatsApp Terkirim</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {sysMetrics.counts.whatsappSent}
              </div>
              <div className="text-[11px] text-ink-400">
                Gagal: {sysMetrics.counts.whatsappFailed}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}