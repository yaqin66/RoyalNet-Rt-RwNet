import { useEffect, useMemo, useState } from 'react';
import {
  oltApi,
  type CdataOnuItem,
  type OltDeviceItem,
  type OpticalReadingItem,
} from '../api/client';

type OpticalFilter = 'all' | 'normal' | 'breach';
type OnuStatusFilter = 'all' | 'online' | 'offline';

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

function formatRxBadge(rx: number | null, status: CdataOnuItem['opticalStatus']) {
  if (rx === null || !Number.isFinite(rx)) {
    return <span className="text-xs font-mono text-ink-400 dark:text-ink-500">- dBm</span>;
  }

  const colorClass =
    status === 'critical' || status === 'los' || rx < -27
      ? 'text-accent-600 dark:text-accent-400 font-semibold'
      : status === 'warning' || rx < -25
        ? 'text-amber-600 dark:text-amber-400 font-semibold'
        : 'text-emerald-600 dark:text-emerald-400 font-semibold';

  return <span className={`text-xs font-mono tabular-nums ${colorClass}`}>{rx.toFixed(2)} dBm</span>;
}

export function OltPage() {
  const savedConfig = useMemo(() => {
    try {
      const raw = localStorage.getItem(CDATA_CONFIG_KEY);
      if (raw) return JSON.parse(raw) as { host?: string; community?: string };
    } catch {
      // ignore storage error
    }
    return {};
  }, []);

  const [cdataHost, setCdataHost] = useState(savedConfig.host || '192.168.100.2');
  const [snmpCommunity, setSnmpCommunity] = useState(savedConfig.community || 'royalnet_ro');

  const [olts, setOlts] = useState<OltDeviceItem[]>([]);
  const [onus, setOnus] = useState<CdataOnuItem[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [loadingOnus, setLoadingOnus] = useState(false);

  const [onuSearch, setOnuSearch] = useState('');
  const [onuStatusFilter, setOnuStatusFilter] = useState<OnuStatusFilter>('all');
  const [selectedPon, setSelectedPon] = useState<string>('all');

  const [readings, setReadings] = useState<OpticalReadingItem[]>([]);
  const [opticalFilter, setOpticalFilter] = useState<OpticalFilter>('all');

  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const loadAllFromDb = async () => {
    await Promise.allSettled([
      oltApi.listOlts().then((res) => setOlts(res.data)),
      oltApi.listCachedOnus(cdataHost.trim()).then((res) => {
        setOnus(res.data);
        if (res.lastSyncedAt) {
          setLastSyncedAt(new Date(res.lastSyncedAt).toLocaleTimeString('id-ID'));
        }
      }),
      oltApi.listReadings().then((res) => setReadings(res.data)),
    ]);
  };

  const handleSyncSnmpNow = async () => {
    try {
      setLoadingOnus(true);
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
        // ignore storage error
      }

      const res = await oltApi.fetchCdataOnus({
        host: cdataHost.trim(),
        community: snmpCommunity.trim(),
      });

      setOnus(res.data);
      setLastSyncedAt(new Date(res.lastSyncedAt).toLocaleTimeString('id-ID'));
      setInfoMsg(
        `Sinkronisasi SNMP berhasil (${res.total} ONT & status OLT tersimpan ke database dari ${res.host}).`,
      );
      await loadAllFromDb();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengambil data SNMP dari OLT C-Data (192.168.100.2)',
      );
    } finally {
      setLoadingOnus(false);
    }
  };

  useEffect(() => {
    void loadAllFromDb();

    const timer = setInterval(() => {
      void loadAllFromDb();
    }, 60_000);

    return () => clearInterval(timer);
  }, []);

  const availablePons = useMemo(() => {
    const set = new Set<string>();
    for (const o of onus) {
      if (o.ponPort) set.add(o.ponPort);
    }
    return Array.from(set).sort();
  }, [onus]);

  const filteredOnus = useMemo(() => {
    return onus.filter((item) => {
      if (selectedPon !== 'all' && item.ponPort !== selectedPon) return false;
      if (onuStatusFilter === 'online' && item.status !== 'online') return false;
      if (onuStatusFilter === 'offline' && item.status === 'online') return false;

      if (onuSearch.trim()) {
        const q = onuSearch.trim().toLowerCase();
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
  }, [onus, selectedPon, onuStatusFilter, onuSearch]);

  const onuCounts = useMemo(() => {
    const online = onus.filter((o) => o.status === 'online').length;
    const offline = onus.length - online;
    return { total: onus.length, online, offline };
  }, [onus]);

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

  return (
    <div className="space-y-6">
      {infoMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span>{infoMsg}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KARTU 1: Koneksi SNMP v2c OLT C-Data & Auto-Sync 5 Menit */}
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
              Online: {onuCounts.online}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-accent-50 dark:bg-accent-500/10 text-accent-700 dark:text-accent-300 font-semibold tabular-nums">
              Offline / LOS: {onuCounts.offline}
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
              disabled={loadingOnus}
              className="w-full btn-primary justify-center inline-flex items-center gap-1.5 py-2.5 disabled:opacity-50"
            >
              <svg
                className={`w-4 h-4 ${loadingOnus ? 'animate-spin' : ''}`}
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
              <span>{loadingOnus ? 'Menyinkronkan SNMP...' : 'Sinkronisasi SNMP Sekarang'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* KARTU 2: Tabel Perangkat OLT (GPON Access Nodes) */}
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
                <th className="py-3.5 px-4 font-medium">Vendor / Model & Firmware</th>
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

      {/* KARTU 3: Tabel Daftar ONT / ONU dari Database (Termasuk Redaman Optik) */}
      <div className="surface overflow-hidden">
        <div className="px-5 py-4 border-b border-ink-100 dark:border-ink-700/80 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Daftar ONT / ONU Terdeteksi ({filteredOnus.length})
            </h3>

            <div className="flex flex-wrap items-center gap-2">
              {availablePons.length > 0 && (
                <select
                  value={selectedPon}
                  onChange={(e) => setSelectedPon(e.target.value)}
                  className="field text-xs py-1.5 px-3 w-auto font-mono"
                >
                  <option value="all">Semua PON ({onus.length})</option>
                  {availablePons.map((pon) => (
                    <option key={pon} value={pon}>
                      PON {pon}
                    </option>
                  ))}
                </select>
              )}

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-ink-100/80 dark:bg-ink-800 text-xs">
                <button
                  type="button"
                  onClick={() => setOnuStatusFilter('all')}
                  className={`px-2.5 py-1 rounded-lg font-medium transition ${
                    onuStatusFilter === 'all'
                      ? 'bg-white dark:bg-ink-900 text-ink-800 dark:text-ink-100 shadow-xs'
                      : 'text-ink-500'
                  }`}
                >
                  Semua <span className="ml-1 tabular-nums">{onuCounts.total}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOnuStatusFilter('online')}
                  className={`px-2.5 py-1 rounded-lg font-medium transition inline-flex items-center gap-1.5 ${
                    onuStatusFilter === 'online'
                      ? 'bg-white dark:bg-ink-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-ink-500'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Online {onuCounts.online}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOnuStatusFilter('offline')}
                  className={`px-2.5 py-1 rounded-lg font-medium transition inline-flex items-center gap-1.5 ${
                    onuStatusFilter === 'offline'
                      ? 'bg-white dark:bg-ink-900 text-accent-600 dark:text-accent-400 shadow-xs'
                      : 'text-ink-500'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-accent-500" />
                  <span>LOS / Offline {onuCounts.offline}</span>
                </button>
              </div>
            </div>
          </div>

          <input
            type="text"
            placeholder="Cari SN (contoh: CIOT16E2E118), Nama ONT (gpon 0/1/1 onu 1), atau Port PON..."
            value={onuSearch}
            onChange={(e) => setOnuSearch(e.target.value)}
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
              {filteredOnus.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    {onus.length === 0
                      ? 'Belum ada data ONT di database. Klik Sinkronisasi SNMP Sekarang atau tunggu scheduler 5 menit.'
                      : 'Tidak ada ONT yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                filteredOnus.map((onu) => (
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

      {/* KARTU 4: Riwayat Telemetry Redaman Optik Terbaru */}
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
  );
}