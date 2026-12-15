import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  networkApi,
  oltApi,
  type CdataOnuItem,
  type OltDeviceItem,
  type OltOnuTelemetrySummary,
  type OpticalReadingItem,
} from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { CustomSelect } from '../../components/CustomSelect';
import { ConfirmDialog } from '../../components/ConfirmDialog';

type MainTab = 'snmp' | 'telemetry';
type OnuFilterMode = 'all' | 'online' | 'los' | 'weak_rx';
type SnmpOnuStatusFilter = 'all' | 'online' | 'offline';
type OpticalFilter = 'all' | 'normal' | 'breach';

interface PonSummaryRow {
  readonly ponPort: string;
  readonly total: number;
  readonly online: number;
  readonly los: number;
  readonly weakRx: number;
  readonly worstRxDbm: number | null;
}

const CDATA_CONFIG_KEY = 'royalnet_cdata_snmp_config';

function formatUptime(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '-';
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) return `${days}h ${hours}j ${minutes}m`;
  if (hours > 0) return `${hours}j ${minutes}m`;
  return `${minutes}m`;
}

function formatRxBadge(rx: number | null, status?: CdataOnuItem['opticalStatus']) {
  if (rx === null || !Number.isFinite(rx)) {
    return <span className="text-xs font-mono text-ink-400 dark:text-ink-500">—</span>;
  }

  const colorClass =
    status === 'critical' || status === 'los' || rx <= -27
      ? 'text-accent-600 dark:text-accent-400 font-semibold'
      : status === 'warning' || rx <= -25
        ? 'text-amber-600 dark:text-amber-400 font-semibold'
        : 'text-emerald-600 dark:text-emerald-400 font-semibold';

  return <span className={`text-xs font-mono tabular-nums ${colorClass}`}>{rx.toFixed(2)} dBm</span>;
}

export function OltMonitorPage() {
  const { can } = useAuth();

  const savedConfig = useMemo(() => {
    try {
      const raw = localStorage.getItem(CDATA_CONFIG_KEY);
      if (raw) return JSON.parse(raw) as { host?: string; community?: string };
    } catch {
      // abaikan error storage
    }
    return {};
  }, []);

  const [activeTab, setActiveTab] = useState<MainTab>('snmp');

  // State Perangkat OLT & Telemetry Live
  const [olts, setOlts] = useState<OltDeviceItem[]>([]);
  const [selectedOltId, setSelectedOltId] = useState<string>('');
  const [onus, setOnus] = useState<OltOnuTelemetrySummary[]>([]);
  const [onuFilter, setOnuFilter] = useState<OnuFilterMode>('all');
  const [onuSearch, setOnuSearch] = useState<string>('');

  // State C-Data SNMP & Riwayat Redaman
  const [cdataHost, setCdataHost] = useState(savedConfig.host || '192.168.100.2');
  const [snmpCommunity, setSnmpCommunity] = useState(savedConfig.community || 'royalnet_ro');
  const [cachedOnus, setCachedOnus] = useState<CdataOnuItem[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncingSnmp, setSyncingSnmp] = useState<boolean>(false);

  const [snmpOnuSearch, setSnmpOnuSearch] = useState<string>('');
  const [snmpOnuStatusFilter, setSnmpOnuStatusFilter] = useState<SnmpOnuStatusFilter>('all');
  const [selectedPon, setSelectedPon] = useState<string>('all');

  const [readings, setReadings] = useState<OpticalReadingItem[]>([]);
  const [opticalFilter, setOpticalFilter] = useState<OpticalFilter>('all');

  // Kontrol Realtime & Feedback
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [rebootTarget, setRebootTarget] = useState<OltOnuTelemetrySummary | null>(null);
  const [rebooting, setRebooting] = useState<boolean>(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleVisibility = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const loadOltDevices = useCallback(async () => {
    try {
      const res = await oltApi.listOlts();
      setOlts(res.data);
      setSelectedOltId((prev) => {
        if (prev && res.data.some((o) => o.id === prev)) return prev;
        return res.data[0]?.id || '';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar OLT');
    }
  }, []);

  const loadAllOltData = useCallback(
    async (oltId: string, silent = false) => {
      try {
        if (!silent) setLoading(true);
        if (!silent) setError(null);

        const [onuRes, cacheRes, readRes, oltListRes] = await Promise.allSettled([
          oltId ? networkApi.listOltOnus(oltId) : Promise.resolve({ data: [] }),
          oltApi.listCachedOnus(cdataHost.trim()),
          oltApi.listReadings(),
          oltApi.listOlts(),
        ]);

        if (onuRes.status === 'fulfilled') {
          setOnus(onuRes.value.data);
        }

        if (cacheRes.status === 'fulfilled') {
          setCachedOnus(cacheRes.value.data);
          if (cacheRes.value.lastSyncedAt) {
            setLastSyncedAt(new Date(cacheRes.value.lastSyncedAt).toLocaleTimeString('id-ID'));
          }
        }

        if (readRes.status === 'fulfilled') {
          setReadings(readRes.value.data);
        }

        if (oltListRes.status === 'fulfilled') {
          setOlts(oltListRes.value.data);
        }

        if (onuRes.status === 'rejected' && cacheRes.status === 'rejected' && !silent) {
          setError(
            onuRes.reason instanceof Error
              ? onuRes.reason.message
              : 'Gagal memuat data ONU/ONT & redaman OLT',
          );
        }

        setLastUpdatedAt(new Date().toLocaleTimeString('id-ID'));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [cdataHost],
  );

  useEffect(() => {
    void loadOltDevices();
  }, [loadOltDevices]);

  useEffect(() => {
    void loadAllOltData(selectedOltId, false);
  }, [selectedOltId, loadAllOltData]);

  useEffect(() => {
    if (!autoRefresh || !isPageVisible) return;
    const timer = window.setInterval(() => {
      void loadAllOltData(selectedOltId, true);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [selectedOltId, autoRefresh, isPageVisible, loadAllOltData]);

  const handleSyncSnmpNow = async () => {
    try {
      setSyncingSnmp(true);
      setError(null);
      setInfoMsg(null);

      try {
        localStorage.setItem(
          CDATA_CONFIG_KEY,
          JSON.stringify({
            host: cdataHost.trim(),
            community: snmpCommunity.trim(),
          }),
        );
      } catch {
        // abaikan error storage
      }

      const res = await oltApi.fetchCdataOnus({
        host: cdataHost.trim(),
        community: snmpCommunity.trim(),
      });

      setCachedOnus(res.data);
      setLastSyncedAt(new Date(res.lastSyncedAt).toLocaleTimeString('id-ID'));
      setInfoMsg(
        `Sinkronisasi SNMP berhasil (${res.total} ONT & status OLT tersimpan ke database dari ${res.host}).`,
      );
      await loadAllOltData(selectedOltId, true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengambil data SNMP dari OLT C-Data',
      );
    } finally {
      setSyncingSnmp(false);
    }
  };

  const executeRebootOnu = async () => {
    if (!selectedOltId || !rebootTarget) return;
    try {
      setRebooting(true);
      setInfoMsg(null);
      setError(null);
      const res = await networkApi.rebootOltOnu(selectedOltId, rebootTarget.id);
      setInfoMsg(
        `Perintah reboot ONU ${rebootTarget.ponPort}:${rebootTarget.onuIndex} (#${res.onuId}) berhasil dijadwalkan.`,
      );
      setRebootTarget(null);
      await loadAllOltData(selectedOltId, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjadwalkan reboot ONU');
      setRebootTarget(null);
    } finally {
      setRebooting(false);
    }
  };

  const oltOptions = useMemo(
    () =>
      olts.map((o) => ({
        value: o.id,
        label: `${o.kode} — ${o.nama}`,
        subLabel: `${o.mgmt_host}:${o.snmp_port} • ${o.total_pon_ports} PON`,
      })),
    [olts],
  );

  const effectiveOnus = useMemo<OltOnuTelemetrySummary[]>(() => {
    if (onus.length > 0) return onus;
    return cachedOnus.map((item) => ({
      id: `${item.ponPort}:${item.onuId}:${item.serialNumber}`,
      ponPort: item.ponPort,
      onuIndex: String(item.onuId),
      onuSerial: item.serialNumber || null,
      customerCode: null,
      customerName: item.description || item.onuName || null,
      onuStatus: item.status,
      rxPowerDbm: item.rxPowerDbm,
      txPowerDbm: item.txPowerDbm,
      distanceM: null,
    }));
  }, [onus, cachedOnus]);

  const stats = useMemo(() => {
    const online = effectiveOnus.filter((o) => o.onuStatus.toLowerCase() === 'online').length;
    const los = effectiveOnus.filter((o) => o.onuStatus.toLowerCase() === 'los').length;
    const weakRx = effectiveOnus.filter(
      (o) => o.rxPowerDbm !== null && Number(o.rxPowerDbm) <= -25,
    ).length;

    const losPerPon: Record<string, number> = {};
    for (const item of effectiveOnus) {
      if (item.onuStatus.toLowerCase() === 'los') {
        losPerPon[item.ponPort] = (losPerPon[item.ponPort] ?? 0) + 1;
      }
    }

    const massOutagePons = Object.entries(losPerPon)
      .filter(([, count]) => count >= 3)
      .map(([pon, count]) => `${pon} (${count} LOS)`);

    const onlinePct =
      effectiveOnus.length > 0 ? Math.round((online / effectiveOnus.length) * 100) : 0;

    return {
      total: effectiveOnus.length,
      online,
      los,
      weakRx,
      onlinePct,
      massOutagePons,
      isLinkedCustomerList: onus.length > 0,
    };
  }, [effectiveOnus, onus.length]);

  const ponBreakdown = useMemo<PonSummaryRow[]>(() => {
    const map = new Map<
      string,
      { total: number; online: number; los: number; weakRx: number; worstRxDbm: number | null }
    >();

    for (const item of cachedOnus) {
      const key = item.ponPort || 'unknown';
      const cur = map.get(key) ?? {
        total: 0,
        online: 0,
        los: 0,
        weakRx: 0,
        worstRxDbm: null,
      };
      cur.total += 1;
      if (item.status === 'online') cur.online += 1;
      if (item.status === 'los') cur.los += 1;

      if (item.rxPowerDbm !== null && Number.isFinite(Number(item.rxPowerDbm))) {
        const rxVal = Number(item.rxPowerDbm);
        if (rxVal <= -25) cur.weakRx += 1;
        if (cur.worstRxDbm === null || rxVal < cur.worstRxDbm) {
          cur.worstRxDbm = rxVal;
        }
      }

      map.set(key, cur);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ponPort, v]) => ({ ponPort, ...v }));
  }, [cachedOnus]);

  const filteredOnus = useMemo(() => {
    const q = onuSearch.trim().toLowerCase();
    return effectiveOnus.filter((item) => {
      if (onuFilter === 'online' && item.onuStatus.toLowerCase() !== 'online') return false;
      if (onuFilter === 'los' && item.onuStatus.toLowerCase() !== 'los') return false;
      if (
        onuFilter === 'weak_rx' &&
        (item.rxPowerDbm === null || Number(item.rxPowerDbm) > -25)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        `${item.ponPort}:${item.onuIndex}`.toLowerCase().includes(q) ||
        (item.customerName ?? '').toLowerCase().includes(q) ||
        (item.customerCode ?? '').toLowerCase().includes(q) ||
        (item.onuSerial ?? '').toLowerCase().includes(q)
      );
    });
  }, [effectiveOnus, onuFilter, onuSearch]);

  const availablePons = useMemo(() => {
    const set = new Set<string>();
    for (const o of cachedOnus) {
      if (o.ponPort) set.add(o.ponPort);
    }
    return Array.from(set).sort();
  }, [cachedOnus]);

  const ponOptions = useMemo(
    () => [
      { value: 'all', label: `Semua PON (${cachedOnus.length})` },
      ...availablePons.map((pon) => ({
        value: pon,
        label: `PON ${pon}`,
      })),
    ],
    [availablePons, cachedOnus.length],
  );

  const filteredSnmpOnus = useMemo(() => {
    return cachedOnus.filter((item) => {
      if (selectedPon !== 'all' && item.ponPort !== selectedPon) return false;
      if (snmpOnuStatusFilter === 'online' && item.status !== 'online') return false;
      if (snmpOnuStatusFilter === 'offline' && item.status === 'online') return false;

      if (snmpOnuSearch.trim()) {
        const q = snmpOnuSearch.trim().toLowerCase();
        const match =
          item.onuName.toLowerCase().includes(q) ||
          item.serialNumber.toLowerCase().includes(q) ||
          `${item.ponPort}:${item.onuId}`.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.model.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [cachedOnus, selectedPon, snmpOnuStatusFilter, snmpOnuSearch]);

  const snmpOnuCounts = useMemo(() => {
    const online = cachedOnus.filter((o) => o.status === 'online').length;
    const offline = cachedOnus.length - online;
    return { total: cachedOnus.length, online, offline };
  }, [cachedOnus]);

  const filteredReadings = useMemo(() => {
    if (opticalFilter === 'normal') {
      return readings.filter((r) => !r.isThresholdBreach && r.opticalStatus === 'ok');
    }
    if (opticalFilter === 'breach') {
      return readings.filter((r) => r.isThresholdBreach || r.opticalStatus !== 'ok');
    }
    return readings;
  }, [readings, opticalFilter]);

  const readingCounts = useMemo(() => {
    const breach = readings.filter((r) => r.isThresholdBreach || r.opticalStatus !== 'ok').length;
    return { total: readings.length, normal: readings.length - breach, breach };
  }, [readings]);

  const isRealtimeActive = autoRefresh && isPageVisible;

  return (
    <div className="max-w-[1360px] mx-auto w-full space-y-5">
      {/* Header & Kontrol */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="page-title">Monitoring OLT, SNMP & Redaman Optik</h2>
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
                  ? 'Live 15s'
                  : autoRefresh && !isPageVisible
                    ? 'Jeda (Tab Nonaktif)'
                    : 'Manual'}
              </span>
            </span>
          </div>
          <p className="page-subtitle">
            Status ONU/ONT, daya terima optik (dBm), polling SNMP C-Data, dan riwayat redaman
            {lastUpdatedAt ? ` • Update: ${lastUpdatedAt}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CustomSelect
            value={selectedOltId}
            onChange={setSelectedOltId}
            options={oltOptions}
            placeholder="Pilih OLT..."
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
            disabled={loading}
            onClick={() => void loadAllOltData(selectedOltId, false)}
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
            <span>{loading ? 'Memuat...' : 'Refresh Data'}</span>
          </button>
        </div>
      </div>

      {stats.massOutagePons.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
          <strong>Indikasi Gangguan PON Massal (LOS ≥ 3 ONU):</strong>{' '}
          {stats.massOutagePons.join(', ')}.
        </div>
      )}

      {infoMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between gap-2">
          <span>{infoMsg}</span>
          <button type="button" onClick={() => setInfoMsg(null)}>
            ✕
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards Ringkas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">
              {stats.isLinkedCustomerList ? 'ONU Terikat Online' : 'ONT / ONU Online'}
            </span>
            <span className="font-mono text-[11px] text-ink-400 tabular-nums">
              {stats.onlinePct}% aktif
            </span>
          </div>
          <div className="text-2xl font-semibold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
            {stats.online}{' '}
            <span className="text-xs font-normal text-ink-400">/ {stats.total}</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-ink-100 dark:bg-ink-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${stats.onlinePct}%` }}
            />
          </div>
        </div>

        <div className="surface p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">ONU LOS</span>
            <span className="badge-danger">Loss of Signal</span>
          </div>
          <div className="text-2xl font-semibold font-mono text-accent-600 dark:text-accent-400 tabular-nums">
            {stats.los}
          </div>
          <div className="text-[11px] text-ink-400">
            SNMP Cache: {snmpOnuCounts.online} Online / {snmpOnuCounts.offline} Offline
          </div>
        </div>

        <div className="surface p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-500 dark:text-ink-400">Redaman Lemah</span>
            <span className="badge-warning">≤ -25 dBm</span>
          </div>
          <div className="text-2xl font-semibold font-mono text-amber-600 dark:text-amber-400 tabular-nums">
            {stats.weakRx}
          </div>
          <div className="text-[11px] text-ink-400">
            Total perangkat OLT terdaftar: {olts.length} unit
          </div>
        </div>
      </div>

      {/* Ringkasan Kondisi Per PON Port */}
      {ponBreakdown.length > 0 && (
        <div className="surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-500 dark:text-ink-400">
              Ringkasan Per PON Port
            </h3>
            <span className="text-[11px] text-ink-400">Klik PON untuk memfilter ONT</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {ponBreakdown.map((pon) => {
              const isSelected = selectedPon === pon.ponPort;
              return (
                <button
                  key={pon.ponPort}
                  type="button"
                  onClick={() => {
                    setSelectedPon((prev) => (prev === pon.ponPort ? 'all' : pon.ponPort));
                    setActiveTab('snmp');
                  }}
                  className={`p-3 rounded-xl border text-left transition ${
                    isSelected
                      ? 'bg-brand-50/80 dark:bg-brand-500/15 border-brand-400 dark:border-brand-500'
                      : 'bg-ink-50/70 dark:bg-ink-900/70 border-ink-200/70 dark:border-ink-800 hover:border-brand-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-ink-800 dark:text-ink-100">
                      PON {pon.ponPort}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {pon.online}/{pon.total} UP
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
                    <span className={pon.los > 0 ? 'text-accent-600 dark:text-accent-400 font-semibold' : 'text-ink-400'}>
                      LOS: {pon.los}
                    </span>
                    <span className={pon.weakRx > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-ink-400'}>
                      Lemah: {pon.weakRx}
                    </span>
                    <span className="font-mono text-ink-500 dark:text-ink-400">
                      {pon.worstRxDbm !== null ? `${pon.worstRxDbm.toFixed(1)} dBm` : '—'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-Navigasi Tab */}
      <div className="flex border-b border-ink-200 dark:border-ink-700 gap-6 text-xs font-medium overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('snmp')}
          className={`pb-3 transition flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'snmp' ? 'tab-active' : 'tab-idle'
          }`}
        >
          <span>SNMP C-Data, Perangkat OLT & Riwayat Redaman</span>
          <span className="counter-pill tabular-nums">{cachedOnus.length}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('telemetry')}
          className={`pb-3 transition flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'telemetry' ? 'tab-active' : 'tab-idle'
          }`}
        >
          <span>ONU Pelanggan & Reboot</span>
          <span className="counter-pill tabular-nums">{filteredOnus.length}</span>
        </button>
      </div>

      {/* TAB 1: SNMP C-Data, Daftar Perangkat OLT & Riwayat Redaman Optik */}
      {activeTab === 'snmp' && (
        <div className="space-y-6">
          <div className="surface p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                  OLT C-Data SNMP v2c Polling (Auto-Sync 5 Menit ke Database)
                </h3>
                <p className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                  Menampilkan data cache PostgreSQL dari SNMP (<code className="font-mono">1.3.6.1.4.1.17409.2.8.4</code>)
                  {lastSyncedAt ? ` • Sinkronisasi terakhir: ${lastSyncedAt}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
                  Online: {snmpOnuCounts.online}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-accent-50 dark:bg-accent-500/10 text-accent-700 dark:text-accent-300 font-semibold tabular-nums">
                  Offline / LOS: {snmpOnuCounts.offline}
                </span>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSyncSnmpNow();
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <div>
                <label className="block text-[11px] font-medium text-ink-500 dark:text-ink-400 mb-1">
                  IP / Host OLT C-Data (UDP 161)
                </label>
                <input
                  type="text"
                  required
                  placeholder="192.168.100.2"
                  value={cdataHost}
                  onChange={(e) => setCdataHost(e.target.value)}
                  className="field font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-ink-500 dark:text-ink-400 mb-1">
                  SNMP v2c Community (Read-Only)
                </label>
                <input
                  type="text"
                  required
                  placeholder="royalnet_ro"
                  value={snmpCommunity}
                  onChange={(e) => setSnmpCommunity(e.target.value)}
                  className="field font-mono text-xs"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={syncingSnmp}
                  className="w-full btn-primary justify-center inline-flex items-center gap-1.5 py-2.5 disabled:opacity-50"
                >
                  <svg
                    className={`w-4 h-4 ${syncingSnmp ? 'animate-spin' : ''}`}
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
                  <span>{syncingSnmp ? 'Menyinkronkan SNMP...' : 'Sinkronisasi SNMP Sekarang'}</span>
                </button>
              </div>
            </form>
          </div>

          <div className="surface overflow-hidden">
            <div className="px-5 py-4 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                Perangkat OLT Terdaftar ({olts.length})
              </h3>
              <span className="text-[11px] text-ink-400 dark:text-ink-500">
                Data dari tabel <code className="font-mono">olts</code>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="py-3.5 px-4 font-medium">Kode & Nama OLT</th>
                    <th className="py-3.5 px-4 font-medium">Vendor / Model</th>
                    <th className="py-3.5 px-4 font-medium">IP Manajemen</th>
                    <th className="py-3.5 px-4 font-medium">Port PON</th>
                    <th className="py-3.5 px-4 font-medium">Status</th>
                    <th className="py-3.5 px-4 font-medium">Terakhir Polling</th>
                  </tr>
                </thead>
                <tbody>
                  {olts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-ink-400 dark:text-ink-500">
                        Belum ada perangkat OLT terdaftar. Klik Sinkronisasi SNMP Sekarang untuk mendaftarkan otomatis.
                      </td>
                    </tr>
                  ) : (
                    olts.map((olt) => (
                      <tr key={olt.id}>
                        <td className="py-3.5 px-4">
                          <div className="font-mono text-xs font-semibold text-brand-600 dark:text-brand-400">
                            {olt.kode}
                          </div>
                          <div className="text-xs text-ink-700 dark:text-ink-200 mt-0.5">{olt.nama}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span className="font-medium text-ink-800 dark:text-ink-100">{olt.vendor}</span>
                          <span className="text-ink-500 dark:text-ink-400"> • {olt.model || '-'}</span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs tabular-nums">
                          {olt.mgmt_host}:{olt.snmp_port}
                        </td>
                        <td className="py-3.5 px-4 text-xs tabular-nums font-medium">
                          {olt.total_pon_ports} PON
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`uppercase ${
                              olt.health_status === 'healthy' && olt.is_active
                                ? 'badge-success'
                                : 'badge-warning'
                            }`}
                          >
                            {olt.is_active ? olt.health_status : 'inactive'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs tabular-nums text-ink-500">
                          {olt.last_polled_at
                            ? new Date(olt.last_polled_at).toLocaleString('id-ID')
                            : '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="surface overflow-hidden">
            <div className="px-5 py-4 border-b border-ink-100 dark:border-ink-700/80 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                  Daftar ONT / ONU Terdeteksi SNMP ({filteredSnmpOnus.length})
                </h3>

                <div className="flex flex-wrap items-center gap-2">
                  {availablePons.length > 0 && (
                    <CustomSelect
                      value={selectedPon}
                      onChange={setSelectedPon}
                      options={ponOptions}
                      className="w-44"
                    />
                  )}

                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-ink-100/80 dark:bg-ink-800 text-xs">
                    <button
                      type="button"
                      onClick={() => setSnmpOnuStatusFilter('all')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${
                        snmpOnuStatusFilter === 'all'
                          ? 'bg-white dark:bg-ink-900 text-ink-800 dark:text-ink-100 shadow-xs'
                          : 'text-ink-500'
                      }`}
                    >
                      Semua <span className="ml-1 tabular-nums">{snmpOnuCounts.total}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSnmpOnuStatusFilter('online')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition inline-flex items-center gap-1.5 ${
                        snmpOnuStatusFilter === 'online'
                          ? 'bg-white dark:bg-ink-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                          : 'text-ink-500'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span>Online {snmpOnuCounts.online}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSnmpOnuStatusFilter('offline')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition inline-flex items-center gap-1.5 ${
                        snmpOnuStatusFilter === 'offline'
                          ? 'bg-white dark:bg-ink-900 text-accent-600 dark:text-accent-400 shadow-xs'
                          : 'text-ink-500'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-accent-500" />
                      <span>LOS / Offline {snmpOnuCounts.offline}</span>
                    </button>
                  </div>
                </div>
              </div>

              <input
                type="text"
                placeholder="Cari SN (contoh: CIOT16E2E118), Nama ONT (gpon 0/1/1 onu 1), atau Port PON..."
                value={snmpOnuSearch}
                onChange={(e) => setSnmpOnuSearch(e.target.value)}
                className="field text-xs"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="py-3.5 px-4 font-medium">PON / ONU ID</th>
                    <th className="py-3.5 px-4 font-medium">Nama & Tipe ONT</th>
                    <th className="py-3.5 px-4 font-medium">PON Serial Number</th>
                    <th className="py-3.5 px-4 font-medium">Redaman (Rx / Tx)</th>
                    <th className="py-3.5 px-4 font-medium">Status</th>
                    <th className="py-3.5 px-4 font-medium">Uptime & Keterangan</th>
                    <th className="py-3.5 px-4 font-medium">VLAN / Port</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSnmpOnus.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-ink-400 dark:text-ink-500">
                        {cachedOnus.length === 0
                          ? 'Belum ada data ONT di database. Klik Sinkronisasi SNMP Sekarang atau tunggu scheduler 5 menit.'
                          : 'Tidak ada ONT yang cocok dengan filter pencarian.'}
                      </td>
                    </tr>
                  ) : (
                    filteredSnmpOnus.map((onu) => (
                      <tr key={`${onu.ponPort}:${onu.onuId}`}>
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-brand-600 dark:text-brand-400 tabular-nums">
                          {onu.ponPort}:{onu.onuId}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-ink-800 dark:text-ink-100 text-xs">
                            {onu.onuName}
                          </div>
                          <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                            {onu.vendor} {onu.model}
                            {onu.description ? ` • ${onu.description}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-ink-700 dark:text-ink-200 select-all">
                          {onu.serialNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <div>Rx: {formatRxBadge(onu.rxPowerDbm, onu.opticalStatus)}</div>
                          {onu.txPowerDbm !== null && (
                            <div className="text-[11px] font-mono text-ink-400 tabular-nums mt-0.5">
                              Tx: {onu.txPowerDbm.toFixed(2)} dBm
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`capitalize ${
                              onu.status === 'online'
                                ? 'badge-success'
                                : onu.status === 'los'
                                  ? 'badge-danger'
                                  : 'badge-warning'
                            }`}
                          >
                            {onu.status === 'online'
                              ? 'Online'
                              : onu.status === 'los'
                                ? 'LOS'
                                : onu.status === 'dying_gasp'
                                  ? 'Dying Gasp'
                                  : 'Offline'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <div className="tabular-nums text-ink-700 dark:text-ink-200">
                            {onu.onlineDurationSeconds > 0
                              ? `Online: ${formatUptime(onu.onlineDurationSeconds)}`
                              : 'Terpantau SNMP'}
                          </div>
                          <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                            {onu.lastDownCauseLabel}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-ink-600 dark:text-ink-300">
                          <div>{onu.lineProfile || '-'}</div>
                          <div className="text-ink-400">{onu.serviceProfile || '-'}</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="surface overflow-hidden">
            <div className="px-5 py-4 border-b border-ink-100 dark:border-ink-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                Riwayat Telemetry Redaman Optik Terbaru
              </h3>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-ink-100/80 dark:bg-ink-800 text-xs self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setOpticalFilter('all')}
                  className={`px-3 py-1 rounded-lg font-medium transition ${
                    opticalFilter === 'all'
                      ? 'bg-white dark:bg-ink-900 text-ink-800 dark:text-ink-100 shadow-xs'
                      : 'text-ink-500'
                  }`}
                >
                  Semua <span className="ml-1 tabular-nums">{readingCounts.total}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpticalFilter('normal')}
                  className={`px-3 py-1 rounded-lg font-medium transition inline-flex items-center gap-1.5 ${
                    opticalFilter === 'normal'
                      ? 'bg-white dark:bg-ink-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-ink-500'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Normal {readingCounts.normal}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpticalFilter('breach')}
                  className={`px-3 py-1 rounded-lg font-medium transition inline-flex items-center gap-1.5 ${
                    opticalFilter === 'breach'
                      ? 'bg-white dark:bg-ink-900 text-accent-600 dark:text-accent-400 shadow-xs'
                      : 'text-ink-500'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-accent-500" />
                  <span>Breach / LOS {readingCounts.breach}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="py-3.5 px-4 font-medium">Pelanggan</th>
                    <th className="py-3.5 px-4 font-medium">OLT</th>
                    <th className="py-3.5 px-4 font-medium">Rx Power (dBm)</th>
                    <th className="py-3.5 px-4 font-medium">Status</th>
                    <th className="py-3.5 px-4 font-medium">Waktu Ukur</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReadings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-ink-400 dark:text-ink-500">
                        Belum ada riwayat redaman optik.
                      </td>
                    </tr>
                  ) : (
                    filteredReadings.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-ink-800 dark:text-ink-100">
                            {r.customerName}
                          </div>
                          <div className="text-[11px] font-mono text-ink-400">{r.customerCode}</div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs">{r.oltKode}</td>
                        <td className="py-3.5 px-4 font-mono font-semibold tabular-nums">
                          {r.rxPowerDbm} dBm
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`uppercase ${
                              r.opticalStatus === 'ok'
                                ? 'badge-success'
                                : r.opticalStatus === 'warning'
                                  ? 'badge-warning'
                                  : 'badge-danger'
                            }`}
                          >
                            {r.opticalStatus}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs tabular-nums text-ink-500">
                          {new Date(r.recordedAt).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ONU Terikat Pelanggan / Fallback SNMP & Aksi Reboot */}
      {activeTab === 'telemetry' && (
        <div className="surface overflow-hidden">
          <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                Daftar ONU / ONT & Redaman Optik
              </h3>
              <span className="counter-pill">{filteredOnus.length}</span>
              {!stats.isLinkedCustomerList && cachedOnus.length > 0 && (
                <span className="text-[11px] text-ink-400">
                  (Fallback data SNMP cache karena belum ada ONU terikat pelanggan)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={onuSearch}
                onChange={(e) => setOnuSearch(e.target.value)}
                placeholder="Cari PON/ONU, pelanggan, atau SN..."
                className="field text-xs py-1.5 w-full sm:w-56"
              />
              <div className="inline-flex items-center p-1 rounded-xl bg-ink-100/80 dark:bg-ink-900 border border-ink-200/70 dark:border-ink-700/80 text-[11px]">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'online', label: 'Online' },
                    { id: 'los', label: 'LOS' },
                    { id: 'weak_rx', label: '≤ -25 dBm' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOnuFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg font-medium transition ${
                      onuFilter === tab.id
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
                  <th className="py-3 px-4 font-medium">PON / ONU</th>
                  <th className="py-3 px-4 font-medium">Pelanggan / Serial</th>
                  <th className="py-3 px-4 font-medium">RX / TX Power</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  {can('network:write') && (
                    <th className="py-3 px-4 font-medium text-right">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredOnus.length === 0 ? (
                  <tr>
                    <td
                      colSpan={can('network:write') ? 5 : 4}
                      className="py-8 text-center text-xs text-ink-400 dark:text-ink-500"
                    >
                      {loading
                        ? 'Memuat data ONU/ONT dari database...'
                        : 'Tidak ada data ONU/ONT untuk ditampilkan.'}
                    </td>
                  </tr>
                ) : (
                  filteredOnus.map((onu) => (
                    <tr key={onu.id}>
                      <td className="py-3 px-4 font-mono text-xs font-medium text-ink-800 dark:text-ink-100 tabular-nums">
                        {onu.ponPort}:{onu.onuIndex}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-medium text-ink-800 dark:text-ink-100">
                          {onu.customerName || 'Belum terikat pelanggan'}
                        </div>
                        <div className="text-[11px] font-mono text-ink-400">
                          {onu.customerCode ? `${onu.customerCode} • ` : ''}
                          {onu.onuSerial || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div>RX: {formatRxBadge(onu.rxPowerDbm)}</div>
                        {onu.txPowerDbm !== null && (
                          <div className="text-[11px] font-mono text-ink-400 tabular-nums mt-0.5">
                            TX: {Number(onu.txPowerDbm).toFixed(2)} dBm
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            onu.onuStatus.toLowerCase() === 'online'
                              ? 'badge-success'
                              : onu.onuStatus.toLowerCase() === 'los'
                                ? 'badge-danger'
                                : 'badge-warning'
                          }
                        >
                          {onu.onuStatus.toUpperCase()}
                        </span>
                      </td>
                      {can('network:write') && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setRebootTarget(onu)}
                            className="btn-ghost px-2.5 py-1 text-[11px]"
                          >
                            Reboot ONU
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(rebootTarget)}
        tone="warning"
        title="Reboot ONU / ONT?"
        description={
          rebootTarget
            ? `Perintah reboot akan dijadwalkan untuk ONU ${rebootTarget.ponPort}:${rebootTarget.onuIndex} (${rebootTarget.onuSerial || rebootTarget.customerName || 'SN tidak tercatat'}). Koneksi pelanggan akan terputus sesaat.`
            : ''
        }
        confirmLabel="Ya, Jadwalkan Reboot"
        busy={rebooting}
        onConfirm={() => void executeRebootOnu()}
        onCancel={() => setRebootTarget(null)}
      />
    </div>
  );
}