import { useEffect, useState } from 'react';
import { invoicesApi, networkApi, type SuspensionCustomerSummary } from '../../api/client';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function SuspensionsPage() {
  const [suspensions, setSuspensions] = useState<SuspensionCustomerSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [runningAutoIsolir, setRunningAutoIsolir] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [selectedCust, setSelectedCust] = useState<SuspensionCustomerSummary | null>(null);
  const [promiseDate, setPromiseDate] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const [isolateTarget, setIsolateTarget] = useState<SuspensionCustomerSummary | null>(null);
  const [isolating, setIsolating] = useState(false);

  useEffect(() => {
    void loadData();
    const d = new Date();
    d.setDate(d.getDate() + 3);
    setPromiseDate(d.toISOString().slice(0, 10));
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await networkApi.listSuspensions();
      setSuspensions(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRunAutoIsolirNow = async () => {
    try {
      setRunningAutoIsolir(true);
      setError(null);
      const res = await invoicesApi.runAutoIsolir();
      setSuccessMsg(
        `Pengecekan jatuh tempo selesai: ${res.checked} diperiksa, ${res.suspendedCount} pelanggan otomatis di-suspend & di-disable di MikroTik.`,
      );
      setTimeout(() => setSuccessMsg(null), 5000);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningAutoIsolir(false);
    }
  };

  const handleGrantPromise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCust || !promiseDate) return;
    try {
      setSubmitting(true);
      setError(null);
      await networkApi.grantPromiseToPay({
        customerId: selectedCust.id,
        promiseDate,
        notes,
      });
      setSuccessMsg(`Dispensasi berhasil diberikan ke '${selectedCust.fullName}' hingga ${promiseDate}.`);
      setSelectedCust(null);
      setNotes('');
      setTimeout(() => setSuccessMsg(null), 4000);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const executeManualIsolate = async () => {
    if (!isolateTarget) return;
    try {
      setIsolating(true);
      setError(null);
      await networkApi.manualIsolate({
        customerId: isolateTarget.id,
        reason: 'Manual suspend oleh staf',
      });
      setSuccessMsg(`Pelanggan '${isolateTarget.fullName}' berhasil diisolir!`);
      setTimeout(() => setSuccessMsg(null), 4000);
      setIsolateTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setIsolateTarget(null);
    } finally {
      setIsolating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title flex items-center gap-2">
            <svg className="w-5 h-5 text-amber-500 dark:text-amber-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>Isolir & Dispensasi Tempo</span>
          </h2>
          <p className="page-subtitle">
            Kelola pelanggan terisolir karena jatuh tempo dan berikan dispensasi janji bayar (Promise to Pay).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void handleRunAutoIsolirNow()}
            disabled={runningAutoIsolir || loading}
            className="btn-primary px-3.5 py-2 inline-flex items-center gap-1.5 text-xs disabled:opacity-50"
          >
            <span>{runningAutoIsolir ? 'Memproses Isolir...' : 'Cek & Isolir Jatuh Tempo'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="btn-ghost px-3.5 py-2 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <svg className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>Refresh Data</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="surface overflow-hidden">
        <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
            Daftar Pelanggan Terisolir & Masa Tenggang
          </h3>
          <span className="counter-pill">{suspensions.length} Pelanggan</span>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Pelanggan</th>
                <th className="py-3.5 px-4 font-medium">Username PPPoE</th>
                <th className="py-3.5 px-4 font-medium">Paket</th>
                <th className="py-3.5 px-4 font-medium">Status Isolir</th>
                <th className="py-3.5 px-4 font-medium">Janji Bayar (Dispensasi)</th>
                <th className="py-3.5 px-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {suspensions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    {loading
                      ? 'Memuat data...'
                      : 'Tidak ada pelanggan yang sedang terisolir atau dalam masa dispensasi.'}
                  </td>
                </tr>
              ) : (
                suspensions.map((cust) => {
                  const isNormal = cust.isolateStatus === 'normal';
                  const hasPromise = !!cust.promiseToPayUntil;
                  return (
                    <tr key={cust.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-ink-800 dark:text-ink-100">
                          {cust.fullName}
                        </div>
                        <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5 tabular-nums">
                          <span className="font-mono">{cust.customerCode}</span> • {cust.phone || '-'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-ink-600 dark:text-ink-300">
                        {cust.pppoeUsername || <span className="text-ink-400">-</span>}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-ink-700 dark:text-ink-200 font-medium">
                          {cust.planName || '-'}
                        </div>
                        <div className="text-[11px] text-ink-400 dark:text-ink-500 tabular-nums mt-0.5">
                          Rp {Number(cust.planPrice || 0).toLocaleString('id-ID')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {isNormal ? (
                          <span className="badge-success">Aktif (Dispensasi)</span>
                        ) : (
                          <span className="badge-danger">Terisolir</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {hasPromise ? (
                          <div>
                            <span className="badge-warning tabular-nums">
                              Tempo: {cust.promiseToPayDate}
                            </span>
                            <div className="text-[11px] text-ink-400 dark:text-ink-500 tabular-nums mt-1">
                              Pernah minta: {cust.promiseToPayCount}x
                            </div>
                          </div>
                        ) : (
                          <span className="text-ink-400 dark:text-ink-500">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCust(cust)}
                            className="px-2.5 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 dark:bg-brand-600/15 dark:hover:bg-brand-600/25 border border-brand-200/80 dark:border-brand-600/40 text-brand-700 dark:text-brand-300 text-[11px] font-medium transition"
                          >
                            Beri Dispensasi
                          </button>
                          {isNormal && (
                            <button
                              type="button"
                              onClick={() => setIsolateTarget(cust)}
                              className="btn-danger py-1.5 text-[11px]"
                            >
                              Isolir
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedCust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/45 backdrop-blur-xs">
          <div className="w-full max-w-md surface p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700/80 pb-3.5">
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand-500" />
                <span>Beri Dispensasi Janji Bayar</span>
              </h3>
              <button
                type="button"
                onClick={() => setSelectedCust(null)}
                aria-label="Tutup modal"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-400 hover:text-ink-700 hover:bg-ink-100 dark:hover:text-ink-200 dark:hover:bg-ink-700 transition"
              >
                ✕
              </button>
            </div>

            <div className="surface-muted p-3.5 text-xs space-y-1">
              <div className="font-medium text-ink-800 dark:text-ink-100">
                {selectedCust.fullName}{' '}
                {selectedCust.pppoeUsername && (
                  <span className="text-ink-500 dark:text-ink-400">({selectedCust.pppoeUsername})</span>
                )}
              </div>
              <div className="text-amber-600 dark:text-amber-400 tabular-nums">
                Sudah pernah dispensasi: {selectedCust.promiseToPayCount} kali
              </div>
            </div>

            <form onSubmit={handleGrantPromise} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Batas Akhir Janji Bayar <span className="text-accent-500">*</span>
                </label>
                <input
                  type="date"
                  value={promiseDate}
                  onChange={(e) => setPromiseDate(e.target.value)}
                  required
                  className="field tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Catatan
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Janji bayar hari Senin..."
                  rows={2}
                  className="field resize-none leading-relaxed"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-ink-100 dark:border-ink-700/80">
                <button
                  type="button"
                  onClick={() => setSelectedCust(null)}
                  className="btn-ghost"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Buka Isolir Sementara'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(isolateTarget)}
        tone="danger"
        title="Isolir Pelanggan Manual?"
        description={
          isolateTarget
            ? `Pelanggan '${isolateTarget.fullName}' (${isolateTarget.customerCode}) akan diisolir dan profil/status koneksi PPPoE-nya akan dialihkan.`
            : ''
        }
        confirmLabel="Ya, Isolir Sekarang"
        busy={isolating}
        onConfirm={() => void executeManualIsolate()}
        onCancel={() => setIsolateTarget(null)}
      />
    </div>
  );
}