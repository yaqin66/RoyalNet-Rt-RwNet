import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import {
  networkApi,
  type NetworkActionJobItem,
  type NetworkRouterSummary,
  type OutboxEventItem,
  type OutboxSummaryCounts,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';

interface RouterInterfaceStatItem {
  readonly name: string;
  readonly type: string | null;
  readonly running: boolean;
  readonly rxBps: string;
  readonly txBps: string;
  readonly rxDrop: number;
  readonly txDrop: number;
  readonly crcError: number;
}

interface RouterTelemetryResponseItem {
  readonly routerId: string;
  readonly kode: string;
  readonly host: string;
  readonly apiPort: number;
  readonly cpuLoadPct: number;
  readonly cpuCount: number;
  readonly totalMemoryBytes: string;
  readonly freeMemoryBytes: string;
  readonly totalHddBytes: string;
  readonly freeHddBytes: string;
  readonly uptime: string;
  readonly boardTempC: number | null;
  readonly voltageV: number | null;
  readonly collectedAt: string;
  readonly interfaces: RouterInterfaceStatItem[];
}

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

export function NetworkPage() {
  const { can } = useAuth();
  const [routers, setRouters] = useState<NetworkRouterSummary[]>([]);
  const [outbox, setOutbox] = useState<OutboxEventItem[]>([]);
  const [summary, setSummary] = useState<OutboxSummaryCounts>({
    pending: 0,
    processing: 0,
    published: 0,
    failed: 0,
    skipped: 0,
  });
  const [jobs, setJobs] = useState<NetworkActionJobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [telemetry, setTelemetry] = useState<RouterTelemetryResponseItem | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  const [showActionModal, setShowActionModal] = useState(false);
  const [targetCustomerId, setTargetCustomerId] = useState('');
  const [actionType, setActionType] = useState<'isolate' | 'unisolate' | 'provision' | 'mac_bind'>('unisolate');
  const [macAddress, setMacAddress] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const loadTelemetry = useCallback(async (routerId: string) => {
    if (!routerId) {
      setTelemetry(null);
      return;
    }
    try {
      setLoadingTelemetry(true);
      setTelemetryError(null);
      const res = await apiRequest<{ data: RouterTelemetryResponseItem }>(
        `/network/routers/${encodeURIComponent(routerId)}/telemetry`,
      );
      setTelemetry(res.data);
    } catch (err) {
      setTelemetryError(
        err instanceof Error ? err.message : 'Gagal memuat telemetri resource & interface router',
      );
    } finally {
      setLoadingTelemetry(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [rRes, oRes, jRes] = await Promise.all([
        networkApi.listRouters(),
        networkApi.listOutbox({ limit: 15 }),
        networkApi.listJobs({ limit: 15 }),
      ]);
      setRouters(rRes.data);
      setOutbox(oRes.data);
      setSummary(oRes.summary);
      setJobs(jRes.data);

      const defaultId =
        selectedRouterId ||
        rRes.data.find((r) => r.isMaster)?.id ||
        rRes.data[0]?.id ||
        '';
      if (defaultId) {
        setSelectedRouterId(defaultId);
        void loadTelemetry(defaultId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat status jaringan & outbox');
    } finally {
      setLoading(false);
    }
  }, [selectedRouterId, loadTelemetry]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!selectedRouterId) return;
    const intervalId = window.setInterval(() => {
      void loadTelemetry(selectedRouterId);
    }, 15_000);
    return () => window.clearInterval(intervalId);
  }, [selectedRouterId, loadTelemetry]);

  const handlePublishOnce = async () => {
    try {
      setInfoMsg(null);
      setError(null);
      const res = await networkApi.publishOnce();
      setInfoMsg(
        `Outbox Publisher selesai: Claimed=${res.claimed}, Published=${res.published}, Retried=${res.retried}, DeadLetter=${res.deadLettered}`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan Outbox Publisher');
    }
  };

  const handleToggleKillSwitch = async (routerId: string, currentActive: boolean) => {
    try {
      setInfoMsg(null);
      setError(null);
      const updated = await networkApi.toggleRouterActive(routerId, !currentActive);
      setInfoMsg(
        `Router ${updated.kode} sekarang: ${updated.isActive ? 'AKTIF (Worker diizinkan)' : 'NONAKTIF / KILL SWITCH (Worker menahan mutasi)'}`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status router');
    }
  };

  const handleProbeRouter = async (routerId: string) => {
    try {
      setInfoMsg(null);
      setError(null);
      const queued = await networkApi.enqueueProbe(routerId);
      setInfoMsg(`Capability probe dijadwalkan ke outbox: ${queued.dedupeKey}`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjadwalkan probe');
    }
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmittingAction(true);
      setInfoMsg(null);
      setError(null);
      const res = await networkApi.enqueueAction({
        customerId: targetCustomerId.trim(),
        actionType,
        macAddress: actionType === 'mac_bind' ? macAddress.trim() : undefined,
      });
      setInfoMsg(`Aksi ${actionType} dijadwalkan ke outbox: ${res.dedupeKey}`);
      setShowActionModal(false);
      setTargetCustomerId('');
      setMacAddress('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjadwalkan aksi jaringan');
    } finally {
      setSubmittingAction(false);
    }
  };

  const totalMem = telemetry ? Number(telemetry.totalMemoryBytes || 0) : 0;
  const freeMem = telemetry ? Number(telemetry.freeMemoryBytes || 0) : 0;
  const usedMem = Math.max(0, totalMem - freeMem);
  const memPct = totalMem > 0 ? Math.min(100, Math.round((usedMem / totalMem) * 100)) : 0;

  const totalHdd = telemetry ? Number(telemetry.totalHddBytes || 0) : 0;
  const freeHdd = telemetry ? Number(telemetry.freeHddBytes || 0) : 0;
  const usedHdd = Math.max(0, totalHdd - freeHdd);
  const hddPct = totalHdd > 0 ? Math.min(100, Math.round((usedHdd / totalHdd) * 100)) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">MikroTik Core BNG, Outbox & Antrean Worker</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Arsitektur Anti-Spike CPU CCR2004: Transactional Outbox (FOR UPDATE SKIP LOCKED) → BullMQ → Per-Router Rate Limiter
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void loadAll()}
            className="btn-ghost px-3.5 py-2"
          >
            Muat Ulang
          </button>
          {can('network:write') && (
            <>
              <button
                onClick={() => setShowActionModal((v) => !v)}
                className="btn-primary bg-emerald-600 hover:bg-emerald-700"
              >
                + Trigger Aksi Jaringan
              </button>
              <button
                onClick={() => void handlePublishOnce()}
                className="btn-primary"
              >
                Publish Outbox Sekarang
              </button>
            </>
          )}
        </div>
      </div>

      {showActionModal && (
        <form
          onSubmit={handleActionSubmit}
          className="surface p-5 space-y-4"
        >
          <div className="text-sm font-semibold text-ink-800 dark:text-ink-100">
            Jadwalkan Aksi MikroTik Pelanggan (via Outbox Events)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-ink-500 dark:text-ink-400 mb-1">ID Pelanggan (Numerik DB)</label>
              <input
                type="number"
                required
                min={1}
                placeholder="201"
                value={targetCustomerId}
                onChange={(e) => setTargetCustomerId(e.target.value)}
                className="field"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-500 dark:text-ink-400 mb-1">Tipe Aksi Jaringan</label>
              <select
                value={actionType}
                onChange={(e) =>
                  setActionType(e.target.value as 'isolate' | 'unisolate' | 'provision' | 'mac_bind')
                }
                className="field"
              >
                <option value="unisolate">Un-isolir (Kembalikan ke Profil Paket)</option>
                <option value="isolate">Isolir (Pindahkan ke Profil ISOLIR)</option>
                <option value="provision">Provision (Buat/Update Secret PPPoE)</option>
                <option value="mac_bind">MAC Binding (Kunci Caller-ID)</option>
              </select>
            </div>
            {actionType === 'mac_bind' && (
              <div>
                <label className="block text-[11px] font-medium text-ink-500 dark:text-ink-400 mb-1">MAC Address (AA:BB:CC:DD:EE:FF)</label>
                <input
                  type="text"
                  required
                  placeholder="AA:BB:CC:DD:EE:01"
                  value={macAddress}
                  onChange={(e) => setMacAddress(e.target.value)}
                  className="field font-mono"
                />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowActionModal(false)}
              className="btn-ghost px-3 py-1.5"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submittingAction}
              className="btn-primary bg-emerald-600 hover:bg-emerald-700 px-4 py-1.5"
            >
              {submittingAction ? 'Menjadwalkan...' : 'Kirim ke Outbox'}
            </button>
          </div>
        </form>
      )}

      {infoMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-300">
          {infoMsg}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200 dark:border-accent-500/30 text-xs text-accent-700 dark:text-accent-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Pending', value: summary.pending, color: 'text-amber-600 dark:text-amber-400' },
          { label: 'Processing (Lease)', value: summary.processing, color: 'text-brand-600 dark:text-brand-300' },
          { label: 'Published', value: summary.published, color: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Dead-Letter (Failed)', value: summary.failed, color: 'text-accent-600 dark:text-accent-300' },
          { label: 'Skipped', value: summary.skipped, color: 'text-ink-500 dark:text-ink-400' },
        ].map((item) => (
          <div key={item.label} className="surface p-4">
            <div className="text-[11px] font-medium text-ink-500 dark:text-ink-400">{item.label}</div>
            <div className={`text-xl font-bold mt-1 font-mono ${item.color}`}>{item.value}</div>
          </div>
        ))}
      </div>

      <div className="surface p-5 space-y-3">
        <h3 className="text-sm font-bold text-ink-800 dark:text-ink-100">Perangkat RouterOS (Core / BNG)</h3>
        {loading ? (
          <div className="text-xs py-4 text-ink-500 dark:text-ink-400">Memuat router...</div>
        ) : routers.length === 0 ? (
          <div className="text-xs py-4 text-ink-500 dark:text-ink-400">Belum ada router terdaftar.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {routers.map((r) => (
              <div
                key={r.id}
                onClick={() => {
                  setSelectedRouterId(r.id);
                  void loadTelemetry(r.id);
                }}
                className={`p-4 rounded-xl bg-ink-50 dark:bg-ink-900 border flex items-center justify-between gap-3 cursor-pointer transition ${
                  selectedRouterId === r.id
                    ? 'border-brand-500 ring-1 ring-brand-500/40'
                    : 'border-ink-200 dark:border-ink-700 hover:border-ink-300 dark:hover:border-ink-600'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-semibold text-xs text-ink-800 dark:text-ink-100">
                    {r.nama} <span className="text-brand-600 dark:text-brand-300 font-mono">({r.kode})</span>
                  </div>
                  <div className="text-[11px] mt-0.5 text-ink-500 dark:text-ink-400">
                    Host: {r.host}:{r.apiPort} • Role: {r.routerRole.toUpperCase()} • Secret Env:{' '}
                    <span className="font-mono text-ink-600 dark:text-ink-300">{r.apiPasswordRef}</span>
                  </div>
                  <div className="text-[10px] mt-1 text-ink-500 dark:text-ink-400">
                    Rate Limit: {r.rateLimitPerSec}/dtk • Min Write Interval: {r.minWriteIntervalMs}ms • Max Concurrency: {r.maxConcurrentJobs}
                    {r.lastCpuLoadPct !== null ? ` • CPU: ${r.lastCpuLoadPct}%` : ''}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span
                    className={`${
                      !r.isActive
                        ? 'badge-danger'
                        : r.healthStatus === 'healthy'
                          ? 'badge-success'
                          : 'badge-warning'
                    }`}
                  >
                    {!r.isActive ? 'KILL-SWITCH' : r.healthStatus}
                  </span>
                  {can('network:write') && (
                    <div
                      className="flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => void handleProbeRouter(r.id)}
                        className="btn-ghost px-2 py-1 text-[10px]"
                      >
                        Probe
                      </button>
                      <button
                        onClick={() => void handleToggleKillSwitch(r.id, r.isActive)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition border ${
                          r.isActive
                            ? 'bg-accent-50 hover:bg-accent-100 text-accent-700 border-accent-200 dark:bg-accent-500/15 dark:hover:bg-accent-500/25 dark:text-accent-300 dark:border-accent-500/40'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 dark:text-emerald-300 dark:border-emerald-500/40'
                        }`}
                      >
                        {r.isActive ? 'Matikan (Kill)' : 'Aktifkan'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Telemetri CPU, RAM, Disk, Uptime & Interface RouterOS */}
      <div className="surface p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink-800 dark:text-ink-100">
              Telemetri Resource & Interface RouterOS
            </h3>
            <p className="text-[11px] text-ink-500 dark:text-ink-400">
              {telemetry
                ? `${telemetry.kode} (${telemetry.host}:${telemetry.apiPort}) • Terakhir diambil: ${new Date(telemetry.collectedAt).toLocaleTimeString('id-ID')}`
                : 'Pilih router untuk memantau CPU, RAM, disk, uptime, dan trafik/error interface'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedRouterId}
              onChange={(e) => {
                setSelectedRouterId(e.target.value);
                void loadTelemetry(e.target.value);
              }}
              className="field text-xs py-1.5"
            >
              {routers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.kode} ({r.host}:{r.apiPort})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedRouterId || loadingTelemetry}
              onClick={() => void loadTelemetry(selectedRouterId)}
              className="btn-ghost px-3 py-1.5 text-xs"
            >
              {loadingTelemetry ? 'Memuat...' : 'Cek Live'}
            </button>
          </div>
        </div>

        {telemetryError && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
            {telemetryError}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-ink-50 dark:bg-ink-900 border border-ink-200 dark:border-ink-700">
            <div className="text-[11px] text-ink-500 dark:text-ink-400">CPU Load</div>
            <div className="text-lg font-bold font-mono text-ink-800 dark:text-ink-100 mt-1">
              {telemetry ? `${Number(telemetry.cpuLoadPct).toFixed(1)}%` : '—'}
            </div>
            <div className="text-[10px] text-ink-400 mt-0.5">
              {telemetry ? `${telemetry.cpuCount} CPU core` : 'RouterOS'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-ink-50 dark:bg-ink-900 border border-ink-200 dark:border-ink-700">
            <div className="text-[11px] text-ink-500 dark:text-ink-400">RAM Terpakai</div>
            <div className="text-lg font-bold font-mono text-ink-800 dark:text-ink-100 mt-1">
              {telemetry ? `${memPct}%` : '—'}
            </div>
            <div className="text-[10px] text-ink-400 font-mono mt-0.5">
              {telemetry ? `${formatBytes(usedMem)} / ${formatBytes(totalMem)}` : '—'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-ink-50 dark:bg-ink-900 border border-ink-200 dark:border-ink-700">
            <div className="text-[11px] text-ink-500 dark:text-ink-400">Disk / Storage</div>
            <div className="text-lg font-bold font-mono text-ink-800 dark:text-ink-100 mt-1">
              {telemetry ? `${hddPct}%` : '—'}
            </div>
            <div className="text-[10px] text-ink-400 font-mono mt-0.5">
              {telemetry ? `${formatBytes(usedHdd)} / ${formatBytes(totalHdd)}` : '—'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-ink-50 dark:bg-ink-900 border border-ink-200 dark:border-ink-700">
            <div className="text-[11px] text-ink-500 dark:text-ink-400">Uptime & Sensor</div>
            <div className="text-sm font-bold font-mono text-brand-600 dark:text-brand-300 mt-1">
              {telemetry?.uptime ?? '—'}
            </div>
            <div className="text-[10px] text-ink-400 font-mono mt-0.5">
              {telemetry?.boardTempC != null ? `${telemetry.boardTempC}°C` : 'Suhu —'}
              {telemetry?.voltageV != null ? ` • ${telemetry.voltageV}V` : ''}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto border border-ink-200 dark:border-ink-700 rounded-xl">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-2.5 px-3">Interface</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">RX Rate</th>
                <th className="py-2.5 px-3">TX Rate</th>
                <th className="py-2.5 px-3">Drop / CRC</th>
              </tr>
            </thead>
            <tbody>
              {!telemetry || telemetry.interfaces.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-xs text-ink-500 dark:text-ink-400">
                    Belum ada data statistik interface yang tersedia.
                  </td>
                </tr>
              ) : (
                telemetry.interfaces.map((iface) => {
                  const errCount = (iface.rxDrop ?? 0) + (iface.txDrop ?? 0) + (iface.crcError ?? 0);
                  return (
                    <tr key={iface.name}>
                      <td className="py-2.5 px-3 font-mono text-xs font-medium text-ink-800 dark:text-ink-100">
                        {iface.name}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={iface.running ? 'badge-success' : 'badge-neutral'}>
                          {iface.running ? 'UP' : 'DOWN'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-ink-600 dark:text-ink-300">
                        {formatBps(iface.rxBps)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-ink-600 dark:text-ink-300">
                        {formatBps(iface.txBps)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs">
                        <span className={errCount > 0 ? 'text-amber-600 font-semibold' : 'text-ink-500 dark:text-ink-400'}>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface overflow-hidden">
          <div className="px-4 py-3 border-b border-ink-200 dark:border-ink-700 text-xs font-bold text-ink-800 dark:text-ink-100">
            Outbox Events Terbaru
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="py-2.5 px-3">Event / Queue</th>
                  <th className="py-2.5 px-3">Dedupe Key</th>
                  <th className="py-2.5 px-3">State</th>
                  <th className="py-2.5 px-3">Try</th>
                </tr>
              </thead>
              <tbody>
                {outbox.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-ink-500 dark:text-ink-400">
                      Tidak ada outbox event
                    </td>
                  </tr>
                ) : (
                  outbox.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-ink-800 dark:text-ink-100">{ev.eventType}</div>
                        <div className="text-[10px] text-ink-500 dark:text-ink-400">Queue: {ev.queueName ?? 'auto'}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[10px] text-ink-500 dark:text-ink-400">
                        {ev.dedupeKey ?? ev.eventId.slice(0, 12)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={
                            ev.publishState === 'published'
                              ? 'badge-success'
                              : ev.publishState === 'failed'
                                ? 'badge-danger'
                                : ev.publishState === 'processing'
                                  ? 'badge-brand'
                                  : 'badge-neutral'
                          }
                        >
                          {ev.publishState}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-ink-500 dark:text-ink-400">{ev.attempts}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="surface overflow-hidden">
          <div className="px-4 py-3 border-b border-ink-200 dark:border-ink-700 text-xs font-bold text-ink-800 dark:text-ink-100">
            Network Action Jobs (RouterOS Worker)
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="py-2.5 px-3">Aksi & Pelanggan</th>
                  <th className="py-2.5 px-3">Profil</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Try</th>
                </tr>
              </thead>
              <tbody>
                {jobs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-ink-500 dark:text-ink-400">
                      Belum ada job jaringan
                    </td>
                  </tr>
                ) : (
                  jobs.map((j) => (
                    <tr key={j.id}>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-ink-800 dark:text-ink-100 uppercase">{j.actionType}</div>
                        <div className="text-[10px] text-ink-500 dark:text-ink-400">
                          {j.customerCode ?? j.customerId ?? '-'} • {j.routerKode ?? '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[10px] text-ink-500 dark:text-ink-400">
                        {j.previousProfile ?? '?'} → {j.targetProfile ?? '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={
                            j.actionStatus === 'succeeded'
                              ? 'badge-success'
                              : j.actionStatus === 'failed' || j.actionStatus === 'dead_letter'
                                ? 'badge-danger'
                                : j.actionStatus === 'running'
                                  ? 'badge-brand'
                                  : 'badge-neutral'
                          }
                        >
                          {j.actionStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-ink-500 dark:text-ink-400">
                        {j.attempts}/{j.maxAttempts}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}