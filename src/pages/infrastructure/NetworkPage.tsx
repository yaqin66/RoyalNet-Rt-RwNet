import { useCallback, useEffect, useState } from 'react';
import {
  networkApi,
  type NetworkActionJobItem,
  type NetworkRouterSummary,
  type OutboxEventItem,
  type OutboxSummaryCounts,
} from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { CustomSelect } from '../../components/CustomSelect';
import { ConfirmDialog } from '../../components/ConfirmDialog';

const ACTION_TYPE_OPTIONS = [
  { value: 'unisolate', label: 'Un-isolir (Kembalikan ke Profil Paket)' },
  { value: 'isolate', label: 'Isolir (Pindahkan ke Profil ISOLIR)' },
  { value: 'provision', label: 'Provision (Buat/Update Secret PPPoE)' },
  { value: 'mac_bind', label: 'MAC Binding (Kunci Caller-ID)' },
] as const;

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

  const [killSwitchTarget, setKillSwitchTarget] = useState<NetworkRouterSummary | null>(null);
  const [togglingRouter, setTogglingRouter] = useState(false);

  const [showActionModal, setShowActionModal] = useState(false);
  const [targetCustomerId, setTargetCustomerId] = useState('');
  const [actionType, setActionType] = useState<'isolate' | 'unisolate' | 'provision' | 'mac_bind'>('unisolate');
  const [macAddress, setMacAddress] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat status jaringan & outbox');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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

  const executeToggleKillSwitch = async () => {
    if (!killSwitchTarget) return;
    try {
      setTogglingRouter(true);
      setInfoMsg(null);
      setError(null);
      const updated = await networkApi.toggleRouterActive(
        killSwitchTarget.id,
        !killSwitchTarget.isActive,
      );
      setInfoMsg(
        `Router ${updated.kode} sekarang: ${updated.isActive ? 'AKTIF (Worker diizinkan)' : 'NONAKTIF / KILL SWITCH (Worker menahan mutasi)'}`,
      );
      setKillSwitchTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status router');
      setKillSwitchTarget(null);
    } finally {
      setTogglingRouter(false);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">MikroTik Core BNG, Outbox & Antrean Worker</h2>
          <p className="page-subtitle">
            Kontrol eksekusi mutasi RouterOS: Transactional Outbox → BullMQ → Per-Router Rate Limiter & Kill-Switch
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="btn-ghost px-3.5 py-2"
          >
            Muat Ulang
          </button>
          {can('network:write') && (
            <>
              <button
                type="button"
                onClick={() => setShowActionModal((v) => !v)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white shadow-sm transition"
              >
                + Trigger Aksi Jaringan
              </button>
              <button
                type="button"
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
        <form onSubmit={handleActionSubmit} className="surface p-5 space-y-4">
          <div className="text-sm font-semibold text-ink-800 dark:text-ink-100">
            Jadwalkan Aksi MikroTik Pelanggan (via Outbox Events)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-ink-500 dark:text-ink-400 mb-1">
                ID Pelanggan (Numerik DB)
              </label>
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
              <label className="block text-[11px] font-medium text-ink-500 dark:text-ink-400 mb-1">
                Tipe Aksi Jaringan
              </label>
              <CustomSelect
                value={actionType}
                onChange={(val) =>
                  setActionType(val as 'isolate' | 'unisolate' | 'provision' | 'mac_bind')
                }
                options={ACTION_TYPE_OPTIONS}
              />
            </div>
            {actionType === 'mac_bind' && (
              <div>
                <label className="block text-[11px] font-medium text-ink-500 dark:text-ink-400 mb-1">
                  MAC Address (AA:BB:CC:DD:EE:FF)
                </label>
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
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white shadow-sm transition disabled:opacity-50"
            >
              {submittingAction ? 'Menjadwalkan...' : 'Kirim ke Outbox'}
            </button>
          </div>
        </form>
      )}

      {infoMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-300">
          {infoMsg}
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200 dark:border-accent-500/30 text-xs text-accent-700 dark:text-accent-300">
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
            <div className={`text-xl font-bold mt-1 font-mono tabular-nums ${item.color}`}>{item.value}</div>
          </div>
        ))}
      </div>

      <div className="surface p-5 space-y-3">
        <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
          Perangkat RouterOS (Core / BNG)
        </h3>
        {loading ? (
          <div className="text-xs py-4 text-ink-500 dark:text-ink-400">Memuat router...</div>
        ) : routers.length === 0 ? (
          <div className="text-xs py-4 text-ink-500 dark:text-ink-400">Belum ada router terdaftar.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {routers.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-xl bg-ink-50 dark:bg-ink-900 border border-ink-200 dark:border-ink-700 flex items-center justify-between gap-3"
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
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span
                    className={
                      !r.isActive
                        ? 'badge-danger'
                        : r.healthStatus === 'healthy'
                          ? 'badge-success'
                          : 'badge-warning'
                    }
                  >
                    {!r.isActive ? 'KILL-SWITCH' : r.healthStatus}
                  </span>
                  {can('network:write') && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleProbeRouter(r.id)}
                        className="btn-ghost px-2 py-1 text-[10px]"
                      >
                        Probe
                      </button>
                      <button
                        type="button"
                        onClick={() => setKillSwitchTarget(r)}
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface overflow-hidden">
          <div className="px-4 py-3 border-b border-ink-200 dark:border-ink-700 text-xs font-semibold text-ink-800 dark:text-ink-100">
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
          <div className="px-4 py-3 border-b border-ink-200 dark:border-ink-700 text-xs font-semibold text-ink-800 dark:text-ink-100">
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

      <ConfirmDialog
        open={Boolean(killSwitchTarget)}
        tone={killSwitchTarget?.isActive ? 'danger' : 'brand'}
        title={
          killSwitchTarget?.isActive
            ? `Aktifkan Kill-Switch pada ${killSwitchTarget.kode}?`
            : `Aktifkan Kembali Router ${killSwitchTarget?.kode ?? ''}?`
        }
        description={
          killSwitchTarget?.isActive
            ? 'Worker akan menahan seluruh perintah mutasi (isolir/unisolir/provision) ke router ini sampai diaktifkan kembali.'
            : 'Worker akan kembali mengeksekusi antrean mutasi ke router ini.'
        }
        confirmLabel={killSwitchTarget?.isActive ? 'Ya, Aktifkan Kill-Switch' : 'Ya, Aktifkan Router'}
        busy={togglingRouter}
        onConfirm={() => void executeToggleKillSwitch()}
        onCancel={() => setKillSwitchTarget(null)}
      />
    </div>
  );
}