import { useEffect, useMemo, useState } from 'react';
import {
  networkApi,
  type NetworkRouterSummary,
  type PppActiveSessionSummary,
  type PppSecretSummary,
  type InterfaceTrafficSummary,
} from '../../api/client';
import { CustomSelect } from '../../components/CustomSelect';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function PppoePage({
  initialTab = 'active',
}: {
  initialTab?: 'active' | 'secrets' | 'traffic';
}) {
  const [routers, setRouters] = useState<NetworkRouterSummary[]>([]);
  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'active' | 'secrets' | 'traffic'>(initialTab);
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const handleVisibility = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const [activeSessions, setActiveSessions] = useState<PppActiveSessionSummary[]>([]);
  const [secrets, setSecrets] = useState<PppSecretSummary[]>([]);

  const [monitoredUser, setMonitoredUser] = useState<string | null>(null);
  const [trafficData, setTrafficData] = useState<InterfaceTrafficSummary | null>(null);
  const [trafficLoading, setTrafficLoading] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [kickTargetUser, setKickTargetUser] = useState<string | null>(null);
  const [kickingUser, setKickingUser] = useState<string | null>(null);

  useEffect(() => {
    void loadRouters();
  }, []);

  useEffect(() => {
    if (selectedRouterId) {
      if (activeTab === 'active') {
        void loadActiveSessions(selectedRouterId);
      } else if (activeTab === 'secrets') {
        void loadSecrets(selectedRouterId);
      }
    }
  }, [selectedRouterId, activeTab]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    if (activeTab === 'traffic' && monitoredUser && selectedRouterId && isPageVisible) {
      void fetchTraffic(selectedRouterId, monitoredUser);
      timer = setInterval(() => {
        void fetchTraffic(selectedRouterId, monitoredUser);
      }, 2000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [activeTab, monitoredUser, selectedRouterId, isPageVisible]);

  const routerOptions = useMemo(
    () =>
      routers.map((r) => ({
        value: r.id,
        label: `${r.nama} (${r.host})`,
        subLabel: `${r.kode} • ${r.isActive ? 'Aktif' : 'Nonaktif'}`,
      })),
    [routers],
  );

  const monitoredUserOptions = useMemo(
    () => [
      { value: '', label: '-- Pilih Sesi Aktif --' },
      ...activeSessions.map((s) => ({
        value: s.username,
        label: s.username,
        subLabel: s.address || 'No IP',
      })),
    ],
    [activeSessions],
  );

  const fetchTraffic = async (rId: string, username: string) => {
    try {
      setTrafficLoading(true);
      const iface = `<pppoe-${username}>`;
      const res = await networkApi.getInterfaceTraffic(rId, iface);
      setTrafficData(res.data);
    } catch {
      setTrafficData({ interfaceName: `<pppoe-${username}>`, rxBps: '0', txBps: '0' });
    } finally {
      setTrafficLoading(false);
    }
  };

  const loadRouters = async () => {
    try {
      setLoading(true);
      const res = await networkApi.listRouters();
      setRouters(res.data);
      if (res.data.length > 0 && !selectedRouterId) {
        setSelectedRouterId(res.data[0]!.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const loadActiveSessions = async (rId: string) => {
    try {
      setLoading(true);
      setError(null);
      const data = await networkApi.listPppActive(rId);
      setActiveSessions(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const loadSecrets = async (rId: string) => {
    try {
      setLoading(true);
      setError(null);
      const data = await networkApi.listPppSecrets(rId);
      setSecrets(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const executeKick = async () => {
    if (!kickTargetUser) return;
    const username = kickTargetUser;
    try {
      setKickingUser(username);
      setError(null);
      const res = await networkApi.kickPppActive(selectedRouterId, username);
      if (res.kicked) {
        setSuccessMsg(`Sesi '${username}' berhasil ditendang dari MikroTik!`);
      } else {
        setSuccessMsg(`Perintah kick terkirim untuk '${username}'.`);
      }
      setTimeout(() => setSuccessMsg(null), 4000);
      setKickTargetUser(null);
      await loadActiveSessions(selectedRouterId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setKickTargetUser(null);
    } finally {
      setKickingUser(null);
    }
  };

  const formatBytes = (bytesStr: string) => {
    const bytes = Number(bytesStr);
    if (!bytes || isNaN(bytes)) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  return (
    <div className="space-y-6 antialiased text-slate-700 dark:text-slate-200">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight flex items-center gap-2 text-slate-800 dark:text-slate-100">
            <svg className="w-5 h-5 text-indigo-500 dark:text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            PPPoE Manager & Sesi Aktif
          </h2>
          <p className="text-xs mt-1 text-slate-500 dark:text-slate-400 leading-relaxed">
            Monitoring langsung sesi aktif pelanggan dan akun PPPoE dari router fisik MikroTik.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-xs font-medium whitespace-nowrap text-ink-600 dark:text-ink-300">
            Pilih Router:
          </label>
          <CustomSelect
            value={selectedRouterId}
            onChange={setSelectedRouterId}
            options={routerOptions}
            className="w-56"
          />
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'active') void loadActiveSessions(selectedRouterId);
              else if (activeTab === 'secrets') void loadSecrets(selectedRouterId);
              else if (monitoredUser) void fetchTraffic(selectedRouterId, monitoredUser);
            }}
            disabled={loading || !selectedRouterId}
            className="btn-ghost text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
          >
            <svg className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-accent-50 dark:bg-accent-500/10 border border-accent-200 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 rounded-xl flex items-center gap-2 text-xs font-normal">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-xl flex items-center gap-2 text-xs font-normal">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="flex border-b border-ink-200 dark:border-ink-700 gap-6 text-xs font-medium overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('active')}
          className={`pb-3 transition flex items-center gap-2 whitespace-nowrap ${activeTab === 'active' ? 'tab-active' : 'tab-idle'}`}
        >
          <span>Sesi Aktif Online</span>
          <span className="counter-pill font-medium tabular-nums">
            {activeSessions.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('secrets')}
          className={`pb-3 transition flex items-center gap-2 whitespace-nowrap ${activeTab === 'secrets' ? 'tab-active' : 'tab-idle'}`}
        >
          <span>PPPoE Secrets (Akun Terdaftar)</span>
          <span className="counter-pill font-medium tabular-nums">
            {secrets.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('traffic')}
          className={`pb-3 transition flex items-center gap-2 whitespace-nowrap ${activeTab === 'traffic' ? 'tab-active' : 'tab-idle'}`}
        >
          <span>Live Traffic Rate (Kbps/Mbps)</span>
          {monitoredUser && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
              {monitoredUser}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'active' && (
        <div className="surface overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Daftar Klien PPPoE Sedang Terhubung
            </h3>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              Live query RouterOS: <code className="font-mono text-slate-500 dark:text-slate-400">/ppp/active/print</code>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-medium border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="p-3.5 font-medium">Username</th>
                  <th className="p-3.5 font-medium">IP Address</th>
                  <th className="p-3.5 font-medium">Caller ID (MAC)</th>
                  <th className="p-3.5 font-medium">Uptime</th>
                  <th className="p-3.5 font-medium">Download / Upload</th>
                  <th className="p-3.5 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-normal">
                {activeSessions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 dark:text-slate-500">
                      {loading ? 'Memuat sesi aktif dari MikroTik...' : 'Tidak ada sesi PPPoE yang sedang aktif saat ini.'}
                    </td>
                  </tr>
                ) : (
                  activeSessions.map((s) => (
                    <tr key={s.id} className="hover:bg-ink-50/70 dark:hover:bg-ink-800/50 transition">
                      <td className="p-3.5 font-medium text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span>{s.username}</span>
                      </td>
                      <td className="p-3.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {s.address || '-'}
                      </td>
                      <td className="p-3.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {s.callerIdMac || '-'}
                      </td>
                      <td className="p-3.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {s.uptime}
                      </td>
                      <td className="p-3.5 font-mono tabular-nums text-[11px]">
                        <span className="text-emerald-600 dark:text-emerald-400">↓ {formatBytes(s.bytesOut)}</span>
                        <span className="text-slate-300 dark:text-slate-600 mx-1.5">|</span>
                        <span className="text-blue-600 dark:text-blue-400">↑ {formatBytes(s.bytesIn)}</span>
                      </td>
                      <td className="p-3.5 text-right flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setMonitoredUser(s.username);
                            setActiveTab('traffic');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-300 font-medium transition inline-flex items-center gap-1"
                          title="Monitor kecepatan real-time user ini"
                        >
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                          </svg>
                          <span>Live Rate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setKickTargetUser(s.username)}
                          disabled={kickingUser === s.username}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-300 font-medium transition inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <span>{kickingUser === s.username ? 'Memproses...' : 'Kick'}</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'secrets' && (
        <div className="surface overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Daftar Akun PPPoE di RouterOS
            </h3>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              Live query RouterOS: <code className="font-mono text-slate-500 dark:text-slate-400">/ppp/secret/print</code>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-medium border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="p-3.5 font-medium">Username</th>
                  <th className="p-3.5 font-medium">Profile (Paket)</th>
                  <th className="p-3.5 font-medium">Caller ID Lock</th>
                  <th className="p-3.5 font-medium">Status Akun</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-normal">
                {secrets.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-400 dark:text-slate-500">
                      {loading ? 'Memuat akun dari MikroTik...' : 'Belum ada secret PPPoE terdaftar di router ini.'}
                    </td>
                  </tr>
                ) : (
                  secrets.map((sc) => (
                    <tr key={sc.username} className="hover:bg-ink-50/70 dark:hover:bg-ink-800/50 transition">
                      <td className="p-3.5 font-medium text-slate-800 dark:text-slate-100">
                        {sc.username}
                      </td>
                      <td className="p-3.5">
                        <span className="badge-brand font-medium">
                          {sc.profile}
                        </span>
                      </td>
                      <td className="p-3.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {sc.callerIdMac || <span className="font-sans text-slate-400 dark:text-slate-500">Bebas (Tidak Terkunci)</span>}
                      </td>
                      <td className="p-3.5">
                        {sc.disabled ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
                            Nonaktif (Disabled)
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                            Aktif
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'traffic' && (
        <div className="bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${isPageVisible && monitoredUser ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'}`} />
                Monitoring Bandwidth Real-Time (Live Traffic)
              </h3>
              <p className="text-xs mt-1 text-slate-500 dark:text-slate-400">
                {isPageVisible
                  ? 'Mengukur transfer rate download & upload interface PPPoE secara langsung per 2 detik.'
                  : 'Polling dijeda otomatis karena tab browser sedang tidak terlihat.'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Pilih Klien Aktif:</label>
              <CustomSelect
                value={monitoredUser || ''}
                onChange={(val) => setMonitoredUser(val || null)}
                options={monitoredUserOptions}
                className="w-52"
              />
            </div>
          </div>

          {!monitoredUser ? (
            <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40 rounded-xl border border-slate-200/70 dark:border-slate-800">
              Pilih klien aktif di atas atau klik tombol <strong className="font-semibold text-slate-700 dark:text-slate-200">"Live Rate"</strong> pada tab Sesi Aktif untuk memantau kecepatan.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50/90 to-teal-50/40 dark:from-emerald-950/40 dark:to-slate-900 border border-emerald-200/80 dark:border-emerald-800/40">
                  <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      Kecepatan Download (Rx Rate)
                    </span>
                    <span className="text-[11px] font-medium text-emerald-600/80 dark:text-emerald-400/80">
                      Klien Menerima
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2 text-slate-800 dark:text-white">
                    <span className="text-3xl font-bold tracking-tight tabular-nums">
                      {(Number(trafficData?.rxBps ?? '0') / 1000000).toFixed(2)}
                    </span>
                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">Mbps</span>
                  </div>
                  <div className="mt-1.5 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    ≈ {(Number(trafficData?.rxBps ?? '0') / 1000).toFixed(0)} Kbps
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-gradient-to-br from-blue-50/90 to-indigo-50/40 dark:from-blue-950/40 dark:to-slate-900 border border-blue-200/80 dark:border-blue-800/40">
                  <div className="flex items-center justify-between text-blue-700 dark:text-blue-300">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      Kecepatan Upload (Tx Rate)
                    </span>
                    <span className="text-[11px] font-medium text-blue-600/80 dark:text-blue-400/80">
                      Klien Mengirim
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2 text-slate-800 dark:text-white">
                    <span className="text-3xl font-bold tracking-tight tabular-nums">
                      {(Number(trafficData?.txBps ?? '0') / 1000000).toFixed(2)}
                    </span>
                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">Mbps</span>
                  </div>
                  <div className="mt-1.5 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    ≈ {(Number(trafficData?.txBps ?? '0') / 1000).toFixed(0)} Kbps
                  </div>
                </div>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <span>
                    Interface:{' '}
                    <code className="font-mono text-slate-700 dark:text-slate-300">
                      {'<pppoe-' + monitoredUser + '>'}
                    </code>
                  </span>
                  {trafficLoading && <span className="text-indigo-500 dark:text-indigo-400 animate-pulse">(Polling...)</span>}
                </div>
                <div className="text-[11px]">
                  Perintah RouterOS: <code className="font-mono">/interface/monitor-traffic =once</code>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(kickTargetUser)}
        tone="danger"
        title="Tendang (Kick) Sesi PPPoE?"
        description={
          kickTargetUser
            ? `Sesi PPPoE aktif untuk user '${kickTargetUser}' akan diputus dari router dan perangkat pelanggan akan mencoba reconnect otomatis.`
            : ''
        }
        confirmLabel="Ya, Kick Sesi"
        busy={Boolean(kickingUser)}
        onConfirm={() => void executeKick()}
        onCancel={() => setKickTargetUser(null)}
      />
    </div>
  );
}