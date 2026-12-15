import { useEffect, useMemo, useState } from 'react';
import {
  networkApi,
  customersApi,
  plansApi,
  type SpeedBoostSummary,
  type CustomerSummary,
  type ServicePlan,
} from '../../api/client';
import { CustomSelect } from '../../components/CustomSelect';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormModal } from '../../components/FormModal';

export function SpeedBoostPage() {
  const [boosts, setBoosts] = useState<SpeedBoostSummary[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [plans, setPlans] = useState<ServicePlan[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [boostProfileName, setBoostProfileName] = useState('');
  const [durationHours, setDurationHours] = useState(24);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<SpeedBoostSummary | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    void loadData();
    void loadCustomersAndPlans();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await networkApi.listSpeedBoosts();
      setBoosts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const loadCustomersAndPlans = async () => {
    try {
      const [cRes, pRes] = await Promise.all([
        customersApi.list({ limit: 100 }),
        plansApi.list(),
      ]);
      setCustomers(cRes.data);
      setPlans(pRes);
      if (pRes.length > 0) {
        setBoostProfileName(pRes[0]!.mikrotikProfileName);
      }
    } catch {
      // ignore initial dropdown fetch error
    }
  };

  const customerOptions = useMemo(
    () => [
      { value: '', label: '-- Pilih Pelanggan --' },
      ...customers.map((c) => ({
        value: c.id,
        label: `${c.fullName} (${c.pppoeUsername || c.customerCode})`,
        subLabel: c.planNama || undefined,
      })),
    ],
    [customers],
  );

  const planProfileOptions = useMemo(
    () =>
      plans.map((p) => ({
        value: p.mikrotikProfileName,
        label: `${p.nama} (${p.mikrotikProfileName})`,
        subLabel: `${p.speedDownKbps / 1000} Mbps`,
      })),
    [plans],
  );

  const handleCreateBoost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId || !boostProfileName) return;
    try {
      setSubmitting(true);
      setError(null);
      await networkApi.createSpeedBoost({
        customerId: selectedCustomerId,
        boostProfileName,
        durationHours,
        notes,
      });
      setSuccessMsg(`Speed Boost (${boostProfileName}) berhasil diaktifkan selama ${durationHours} jam!`);
      setShowModal(false);
      setNotes('');
      setTimeout(() => setSuccessMsg(null), 5000);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const executeCancelBoost = async () => {
    if (!cancelTarget) return;
    try {
      setCancelling(true);
      setError(null);
      await networkApi.cancelSpeedBoost(cancelTarget.id);
      setSuccessMsg(`Speed Boost '${cancelTarget.fullName}' dibatalkan. Profil kembali normal!`);
      setTimeout(() => setSuccessMsg(null), 4000);
      setCancelTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title flex items-center gap-2">
            <svg className="w-5 h-5 text-brand-500 dark:text-brand-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            <span>Speed Boost (Turbo Bandwidth)</span>
          </h2>
          <p className="page-subtitle">
            Tingkatkan profil kecepatan pelanggan secara temporer dan otomatis kembali ke profil dasar setelah masa aktif habis.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="btn-ghost px-3.5 py-2 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <svg className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="btn-primary inline-flex items-center gap-1.5"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4v16m8-8H4" />
            </svg>
            <span>Aktifkan Turbo Boost</span>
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
            Riwayat & Status Speed Boost
          </h3>
          <span className="counter-pill">{boosts.length} Entri</span>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Pelanggan</th>
                <th className="py-3.5 px-4 font-medium">Profil Dasar → Target Turbo</th>
                <th className="py-3.5 px-4 font-medium">Periode Mulai & Selesai</th>
                <th className="py-3.5 px-4 font-medium">Status Booster</th>
                <th className="py-3.5 px-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {boosts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    {loading ? 'Memuat data...' : 'Belum ada riwayat Speed Boost.'}
                  </td>
                </tr>
              ) : (
                boosts.map((b) => {
                  const isActive = b.boostStatus === 'active';
                  return (
                    <tr key={b.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-ink-800 dark:text-ink-100">
                          {b.fullName}
                        </div>
                        <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                          <span className="font-mono">{b.customerCode}</span> • {b.pppoeUsername || '-'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="badge-neutral">{b.baseProfileName}</span>
                          <span className="text-ink-300 dark:text-ink-600">→</span>
                          <span className="badge-brand">{b.boostProfileName}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-xs">
                        <div className="text-ink-600 dark:text-ink-300">
                          Mulai: {new Date(b.startsAt).toLocaleString('id-ID')}
                        </div>
                        <div className="text-amber-600 dark:text-amber-400 font-medium mt-0.5">
                          Selesai: {new Date(b.endsAt).toLocaleString('id-ID')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {isActive ? (
                          <span className="badge-success inline-flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>Sedang Aktif</span>
                          </span>
                        ) : (
                          <span className="badge-neutral capitalize">{b.boostStatus}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {isActive && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(b)}
                            className="btn-danger py-1.5 text-[11px]"
                          >
                            Batalkan
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <FormModal
        open={showModal}
        title="Aktifkan Turbo Speed Boost"
        subtitle="Profil bandwidth akan kembali otomatis ke paket dasar setelah durasi selesai"
        maxWidthClass="max-w-md"
        onClose={() => setShowModal(false)}
      >
        <form onSubmit={handleCreateBoost} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
              Pilih Pelanggan <span className="text-accent-500">*</span>
            </label>
            <CustomSelect
              required
              value={selectedCustomerId}
              onChange={setSelectedCustomerId}
              options={customerOptions}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
              Profil Target Turbo (MikroTik) <span className="text-accent-500">*</span>
            </label>
            <CustomSelect
              required
              value={boostProfileName}
              onChange={setBoostProfileName}
              options={planProfileOptions}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
              Durasi Turbo Aktif
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[6, 12, 24, 72].map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => setDurationHours(hrs)}
                  className={`py-2 rounded-xl text-xs font-medium tabular-nums transition border ${durationHours === hrs
                      ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                      : 'bg-ink-50 dark:bg-ink-800/80 text-ink-600 dark:text-ink-300 border-ink-200/80 dark:border-ink-700 hover:border-brand-300 dark:hover:border-brand-500/50'
                    }`}
                >
                  {hrs < 24 ? `${hrs} Jam` : `${hrs / 24} Hari`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
              Catatan
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Permintaan hajatan keluarga..."
              rows={2}
              className="field resize-none leading-relaxed"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-ink-100 dark:border-ink-700/80">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="btn-ghost"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary disabled:opacity-50"
            >
              {submitting ? 'Mengaktifkan...' : 'Aktifkan Turbo'}
            </button>
          </div>
        </form>
      </FormModal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        tone="warning"
        title="Batalkan Speed Boost?"
        description={
          cancelTarget
            ? `Turbo Speed Boost untuk '${cancelTarget.fullName}' akan dihentikan lebih awal dan profil PPPoE dikembalikan ke '${cancelTarget.baseProfileName}'.`
            : ''
        }
        confirmLabel="Ya, Batalkan Boost"
        busy={cancelling}
        onConfirm={() => void executeCancelBoost()}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}