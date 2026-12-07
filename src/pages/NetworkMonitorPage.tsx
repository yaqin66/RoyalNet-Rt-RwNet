import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  networkApi,
  oltApi,
  type NetworkRouterSummary,
  type OltDeviceItem,
  type OltOnuTelemetrySummary,
  type RouterTelemetrySummary,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';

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

export function NetworkMonitorPage() {
  const { can } = useAuth();

  const [routers, setRouters] = useState<NetworkRouterSummary[]>([]);
  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [telemetry, setTelemetry] = useState<RouterTelemetrySummary | null>(null);
  const [loadingRouter, setLoadingRouter] = useState(false);
  const [routerError, setRouterError] = useState<string | null>(null);

  const [olts, setOlts] = useState<OltDeviceItem[]>([]);
  const [selectedOltId, setSelectedOltId] = useState<string>('');
  const [onus, setOnus] = useState<OltOnuTelemetrySummary[]>([]);
  const [onuStatusFilter, setOnuStatusFilter] = useState<string>('all');
  const [loadingOlt, setLoadingOlt] = useState(false);
  const [rebootingOnuId, setRebootingOnuId] = useState<string | null>(null);
  const [oltError, setOltError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const loadRouterTelemetry = useCallback(async (routerId: string) => {
    if (!routerId) {
      setTelemetry(null);
      return;
    }
    try {
      setLoadingRouter(true);
      setRouterError(null);
      const res = await networkApi.getRouterTelemetry(routerId);
      setTelemetry(res.data);
    } catch (err) {
      setRouterError(
        err instanceof Error ? err.message : 'Gagal memuat telemetri resource & interface MikroTik',
      );
    } finally {
      setLoadingRouter(false);
    }
  }, []);

  const loadOltOnus = useCallback(async (oltId: string) => {
    if (!oltId) {
      setOnus([]);
      return;
    }
    try {
      setLoadingOlt(true);
      setOltError(null);
      const res = await networkApi.listOltOnus(oltId);
      setOnus(res.data);
    } catch (err) {
      setOltError(err instanceof Error ? err.message : 'Gagal memuat data ONU/ONT & redaman OLT');
    } finally {
      setLoadingOlt(false);
    }
  }, []);

  const loadDevices = useCallback(async () => {
    try {
      const [routerRes, oltRes] = await Promise.all([
        networkApi.listRouters(),
        oltApi.listOlts(),
      ]);

      setRouters(routerRes.data);
      const defaultRouterId =
        selectedRouterId ||
        routerRes.data.find((r) => r.isMaster)?.id ||
        routerRes.data[0]?.id ||
        '';
      if (defaultRouterId) {
        setSelectedRouterId(defaultRouterId);
        void loadRouterTelemetry(defaultRouterId);
      }

      setOlts(oltRes.data);
      const defaultOltId = selectedOltId || oltRes.data[0]?.id || '';
      if (defaultOltId) {
        setSelectedOltId(defaultOltId);
        void loadOltOnus(defaultOltId);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memuat daftar perangkat';
      setRouterError(message);
      setOltError(message);
    }
  }, [selectedRouterId, selectedOltId, loadRouterTelemetry, loadOltOnus]);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  useEffect(() => {
    if (!selectedRouterId) return;
    const timer = window.setInterval(() => {
      void loadRouterTelemetry(selectedRouterId);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [selectedRouterId, loadRouterTelemetry]);

  const handleRebootOnu = async (onuId: string) => {
    if (!selectedOltId) return;
    try {
      setRebootingOnuId(onuId);
      setInfoMsg(null);
      setOltError(null);
      const res = await networkApi.rebootOltOnu(selectedOltId, onuId);
      setInfoMsg(`Perintah reboot ONU #${res.onuId} berhasil dijadwalkan.`);
      await loadOltOnus(selectedOltId);
    } catch (err) {
      setOltError(err instanceof Error ? err.message : 'Gagal menjadwalkan reboot ONU');
    } finally {
      setRebootingOnuId(null);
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

  const onuStats = useMemo(() => {
    const online = onus.filter((o) => o.onuStatus === 'online').length;
    const los = onus.filter((o) => o.onuStatus === 'los').length;
    const weakRx = onus.filter(
      (o) => o.rxPowerDbm !== null && Number(o.rxPowerDbm) <= -25,
    ).length;

    const losPerPon: Record<string, number> = {};
    for (const item of onus) {
      if (item.onuStatus === 'los') {
        losPerPon[item.ponPort] = (losPerPon[item.ponPort] ?? 0) + 1;
      }
    }
    const massOutagePons = Object.entries(losPerPon)
      .filter(([, count]) => count >= 3)
      .map(([pon, count]) => `${pon} (${count} LOS)`);

    return { online, los, weakRx, massOutagePons };
  }, [onus]);

  const filteredOnus = useMemo(() => {
    if (onuStatusFilter === 'all') return onus;
    if (onuStatusFilter === 'weak_rx') {
      return onus.filter((o) => o.rxPowerDbm !== null && Number(o.rxPowerDbm) <= -25);
    }
    return onus.filter((o) => o.onuStatus === onuStatusFilter);
  }, [onus, onuStatusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Monitoring Telemetri MikroTik & OLT
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pemantauan CPU, RAM, disk, uptime, trafik/error interface RouterOS serta status & redaman optik ONU/ONT OLT
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void loadDevices();
              if (selectedRouterId) void loadRouterTelemetry(selectedRouterId);
              if (selectedOltId) void loadOltOnus(selectedOltId);
            }}
            className="btn-ghost px-3.5 py-2"
          >
            Refresh Semua
          </button>
        </div>
      </div>

      {infoMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-300">
          {infoMsg}
        </div>
      )}

      {/* Bagian 1: Telemetri RouterOS */}
      <div className="surface p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink-800 dark:text-ink-100">
              Resource & Interface RouterOS
            </h3>
            <p className="text-[11px] text-ink-500 dark:text-ink-400">
              {telemetry
                ? `${telemetry.kode} (${telemetry.host}:${telemetry.apiPort}) • Update: ${new Date(telemetry.collectedAt).toLocaleTimeString('id-ID')}`
                : 'Pilih router MikroTik untuk melihat metrik resource dan interface'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedRouterId}
              onChange={(e) => {
                setSelectedRouterId(e.target.value);
                void loadRouterTelemetry(e.target.value);
              }}
              className="field text-xs py-1.5"
            >
              {routers.length === 0 && <option value="">Belum ada router</option>}
              {routers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.kode} ({r.host}:{r.apiPort})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedRouterId || loadingRouter}
              onClick={() => void loadRouterTelemetry(selectedRouterId)}
              className="btn-primary px-3 py-1.5 text-xs"
            >
              {loadingRouter ? 'Memuat...' : 'Cek Router'}
            </button>
          </div>
        </div>

        {routerError && (
          <div className="p-3 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200 dark:border-accent-500/30 text-xs text-accent-700 dark:text-accent-300">
            {routerError}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-ink-50 dark:bg-ink-900 border border-ink-200 dark:border-ink-700">
            <div className="text-[11px] text-ink-500 dark:text-ink-400">CPU Load</div>
            <div className="text-lg font-bold font-mono text-ink-800 dark:text-ink-100 mt-1">
              {telemetry ? `${Number(telemetry.cpuLoadPct).toFixed(1)}%` : '—'}
            </div>
            <div className="text-[10px] text-ink-400 mt-0.5">
              {telemetry ? `${telemetry.cpuCount} core` : 'RouterOS'}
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
                <th className="py-2.5 px-3">Link</th>
                <th className="py-2.5 px-3">RX Rate</th>
                <th className="py-2.5 px-3">TX Rate</th>
                <th className="py-2.5 px-3">Drop / CRC</th>
              </tr>
            </thead>
            <tbody>
              {!telemetry || telemetry.interfaces.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-xs text-ink-500 dark:text-ink-400">
                    Belum ada statistik interface yang tersedia.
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
                        <span
                          className={
                            errCount > 0
                              ? 'text-amber-600 font-semibold'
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

      {/* Bagian 2: Monitoring ONU / ONT & Redaman Optik OLT */}
      <div className="surface p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink-800 dark:text-ink-100">
              Monitoring ONU / ONT & Redaman Optik OLT
            </h3>
            <p className="text-[11px] text-ink-500 dark:text-ink-400">
              Pantau status ONU, daya terima optik (dBm), indikasi gangguan PON massal, dan aksi reboot
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedOltId}
              onChange={(e) => {
                setSelectedOltId(e.target.value);
                void loadOltOnus(e.target.value);
              }}
              className="field text-xs py-1.5"
            >
              {olts.length === 0 && <option value="">Belum ada OLT</option>}
              {olts.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.kode} ({o.mgmt_host})
                </option>
              ))}
            </select>
            <select
              value={onuStatusFilter}
              onChange={(e) => setOnuStatusFilter(e.target.value)}
              className="field text-xs py-1.5"
            >
              <option value="all">Semua Status</option>
              <option value="online">Online</option>
              <option value="los">LOS</option>
              <option value="dying_gasp">Dying Gasp</option>
              <option value="weak_rx">Redaman ≤ -25 dBm</option>
            </select>
            <button
              type="button"
              disabled={!selectedOltId || loadingOlt}
              onClick={() => void loadOltOnus(selectedOltId)}
              className="btn-ghost px-3 py-1.5 text-xs"
            >
              {loadingOlt ? 'Memuat...' : 'Refresh ONU'}
            </button>
          </div>
        </div>

        {onuStats.massOutagePons.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
            <strong>Indikasi Gangguan PON Massal (LOS ≥ 3 ONU):</strong>{' '}
            {onuStats.massOutagePons.join(', ')}.
          </div>
        )}

        {oltError && (
          <div className="p-3 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200 dark:border-accent-500/30 text-xs text-accent-700 dark:text-accent-300">
            {oltError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-ink-50 dark:bg-ink-900 border border-ink-200 dark:border-ink-700">
            <div className="text-[11px] text-ink-500 dark:text-ink-400">ONU Online</div>
            <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
              {onuStats.online}{' '}
              <span className="text-xs font-normal text-ink-400">/ {onus.length}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-ink-50 dark:bg-ink-900 border border-ink-200 dark:border-ink-700">
            <div className="text-[11px] text-ink-500 dark:text-ink-400">ONU LOS</div>
            <div className="text-lg font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">
              {onuStats.los}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-ink-50 dark:bg-ink-900 border border-ink-200 dark:border-ink-700">
            <div className="text-[11px] text-ink-500 dark:text-ink-400">Redaman Lemah (≤ -25 dBm)</div>
            <div className="text-lg font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
              {onuStats.weakRx}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto border border-ink-200 dark:border-ink-700 rounded-xl">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-2.5 px-3">PON / ONU</th>
                <th className="py-2.5 px-3">Pelanggan / Serial</th>
                <th className="py-2.5 px-3">RX Power (dBm)</th>
                <th className="py-2.5 px-3">Status</th>
                {can('network:write') && <th className="py-2.5 px-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {filteredOnus.length === 0 ? (
                <tr>
                  <td
                    colSpan={can('network:write') ? 5 : 4}
                    className="py-6 text-center text-xs text-ink-500 dark:text-ink-400"
                  >
                    Belum ada data ONU/ONT untuk ditampilkan.
                  </td>
                </tr>
              ) : (
                filteredOnus.map((onu) => {
                  const rx = onu.rxPowerDbm !== null ? Number(onu.rxPowerDbm) : null;
                  const rxClass =
                    rx === null
                      ? 'text-ink-400'
                      : rx <= -27
                        ? 'text-rose-600 font-semibold'
                        : rx <= -25
                          ? 'text-amber-600 font-semibold'
                          : 'text-emerald-600 font-medium';

                  return (
                    <tr key={onu.id}>
                      <td className="py-2.5 px-3 font-mono text-xs text-ink-800 dark:text-ink-100">
                        {onu.ponPort}:{onu.onuIndex}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        <div className="font-medium text-ink-800 dark:text-ink-100">
                          {onu.customerName || 'Belum terikat pelanggan'}
                        </div>
                        <div className="text-[10px] font-mono text-ink-400">
                          {onu.customerCode ? `${onu.customerCode} • ` : ''}
                          {onu.onuSerial || '—'}
                        </div>
                      </td>
                      <td className={`py-2.5 px-3 font-mono text-xs ${rxClass}`}>
                        {rx !== null ? `${rx.toFixed(2)} dBm` : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={
                            onu.onuStatus === 'online'
                              ? 'badge-success'
                              : onu.onuStatus === 'los'
                                ? 'badge-warning'
                                : 'badge-neutral'
                          }
                        >
                          {onu.onuStatus.toUpperCase()}
                        </span>
                      </td>
                      {can('network:write') && (
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            disabled={rebootingOnuId === onu.id}
                            onClick={() => void handleRebootOnu(onu.id)}
                            className="btn-ghost px-2.5 py-1 text-[11px]"
                          >
                            {rebootingOnuId === onu.id ? 'Rebooting...' : 'Reboot ONU'}
                          </button>
                        </td>
                      )}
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