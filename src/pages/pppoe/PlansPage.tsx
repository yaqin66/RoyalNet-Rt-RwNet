import { useEffect, useState } from 'react';
import { plansApi, type ServicePlan } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';

function formatSpeedMbps(kbps: number): string {
  const mbps = kbps / 1000;
  return Number.isInteger(mbps) ? String(mbps) : mbps.toFixed(1);
}

export function PlansPage() {
  const { can } = useAuth();
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<ServicePlan | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ServicePlan | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [kode, setKode] = useState('');
  const [nama, setNama] = useState('');
  const [serviceType, setServiceType] = useState('pppoe');
  const [speedMbps, setSpeedMbps] = useState(20);
  const [mikrotikProfileName, setMikrotikProfileName] = useState('');
  const [monthlyPriceIdr, setMonthlyPriceIdr] = useState(150000);

  const loadPlans = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await plansApi.list();
      setPlans(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat paket');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlans();
  }, []);

  const openAddModal = () => {
    setEditingPlan(null);
    setKode('');
    setNama('');
    setServiceType('pppoe');
    setSpeedMbps(20);
    setMikrotikProfileName('default');
    setMonthlyPriceIdr(150000);
    setShowModal(true);
  };

  const openEditModal = (p: ServicePlan) => {
    setEditingPlan(p);
    setKode(p.kode);
    setNama(p.nama);
    setServiceType(p.serviceType);
    setSpeedMbps(p.speedDownKbps / 1000);
    setMikrotikProfileName(p.mikrotikProfileName);
    setMonthlyPriceIdr(Number(p.monthlyPriceIdr));
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setError(null);

      const payload = {
        nama,
        speedDownKbps: speedMbps * 1000,
        speedUpKbps: speedMbps * 1000,
        mikrotikProfileName,
        monthlyPriceIdr,
      };

      if (editingPlan) {
        await plansApi.update(editingPlan.id, payload);
        setSuccessMsg(`Profil paket '${nama}' berhasil diperbarui!`);
      } else {
        await plansApi.create({
          kode,
          serviceType,
          ...payload,
        });
        setSuccessMsg(`Paket baru '${nama}' berhasil ditambahkan ke katalog!`);
      }

      setShowModal(false);
      setTimeout(() => setSuccessMsg(null), 4000);
      await loadPlans();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      setError(null);
      await plansApi.delete(deleteTarget.id);
      setSuccessMsg(`Paket '${deleteTarget.nama}' berhasil dihapus.`);
      setTimeout(() => setSuccessMsg(null), 4000);
      setDeleteTarget(null);
      await loadPlans();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleActive = async (plan: ServicePlan) => {
    try {
      setError(null);
      await plansApi.toggleActive(plan.id, !plan.isActive);
      await loadPlans();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status paket');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Katalog Profil Bandwidth & Paket Layanan</h2>
          <p className="page-subtitle">
            Konfigurasi kecepatan MikroTik, limit upload/download, dan tarif bulanan.
          </p>
        </div>
        {can('customer:write') && (
          <button
            type="button"
            onClick={openAddModal}
            className="btn-primary inline-flex items-center gap-1.5 self-start"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4v16m8-8H4" />
            </svg>
            <span>Tambah Paket Baru</span>
          </button>
        )}
      </div>

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-xl flex items-center gap-2.5 text-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-xs text-ink-400 dark:text-ink-500">
          Memuat data paket...
        </div>
      ) : plans.length === 0 ? (
        <div className="p-12 text-center text-xs text-ink-400 dark:text-ink-500 surface">
          Belum ada paket layanan terdaftar.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {plans.map((p) => (
            <div
              key={p.id}
              className={`surface p-5 flex flex-col justify-between transition ${
                p.isActive
                  ? 'hover:border-brand-300 dark:hover:border-brand-600/50'
                  : 'border-accent-200/80 dark:border-accent-500/30 opacity-65'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="badge-brand">{p.kode}</span>
                  <span className={p.isActive ? 'badge-success' : 'badge-neutral'}>
                    {p.isActive ? 'Aktif' : 'Non-Aktif'}
                  </span>
                </div>

                <h3 className="mt-3.5 text-base font-semibold tracking-tight text-ink-800 dark:text-ink-100">
                  {p.nama}
                </h3>

                <div className="mt-4 space-y-2.5 text-xs">
                  <div className="flex justify-between items-center text-ink-500 dark:text-ink-400">
                    <span>Kecepatan</span>
                    <span className="text-ink-700 dark:text-ink-200 font-medium tabular-nums">
                      {formatSpeedMbps(p.speedDownKbps)} Mbps
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-ink-500 dark:text-ink-400">
                    <span>Tipe Layanan</span>
                    <span className="text-ink-700 dark:text-ink-200 font-medium uppercase">
                      {p.serviceType}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-ink-500 dark:text-ink-400">
                    <span>Profil MikroTik</span>
                    <span className="text-brand-600 dark:text-brand-400 font-medium">
                      {p.mikrotikProfileName}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-ink-100 dark:border-ink-700/80 flex items-end justify-between gap-2">
                <div>
                  <span className="text-[11px] font-normal text-ink-400 dark:text-ink-500 block">
                    Tarif Bulanan
                  </span>
                  <span className="text-lg font-semibold tracking-tight text-ink-800 dark:text-ink-100 tabular-nums">
                    Rp {Number(p.monthlyPriceIdr).toLocaleString('id-ID')}
                  </span>
                </div>

                {can('customer:write') && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      className="btn-ghost px-2.5 py-1.5 text-[11px]"
                      title="Edit paket"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(p)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium transition border ${
                        p.isActive
                          ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-100/80 border-amber-200/80 dark:border-amber-500/30'
                          : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/80 border-emerald-200/80 dark:border-emerald-500/30'
                      }`}
                      title="Ubah status aktif"
                    >
                      {p.isActive ? 'Nonaktif' : 'Aktif'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      className="btn-danger py-1.5 text-[11px]"
                      title="Hapus paket"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/40 backdrop-blur-xs">
          <div className="w-full max-w-md surface p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700 pb-3.5">
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand-500" />
                <span>{editingPlan ? `Edit Profil: ${editingPlan.nama}` : 'Tambah Profil Bandwidth Baru'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-400 hover:text-ink-700 hover:bg-ink-100 dark:hover:text-ink-200 dark:hover:bg-ink-700 transition"
                aria-label="Tutup modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {!editingPlan && (
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Kode Unik Paket <span className="text-accent-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: PLAN_HOME_50M"
                    value={kode}
                    onChange={(e) => setKode(e.target.value.toUpperCase())}
                    className="field uppercase"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Nama Paket <span className="text-accent-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Paket Family 50 Mbps"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  className="field"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Kecepatan (Mbps) <span className="text-accent-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={speedMbps}
                  onChange={(e) => setSpeedMbps(Number(e.target.value))}
                  className="field tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Nama Profil MikroTik (PPP Profile) <span className="text-accent-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: default atau 50M-PROFILE"
                  value={mikrotikProfileName}
                  onChange={(e) => setMikrotikProfileName(e.target.value)}
                  className="field"
                />
                <p className="text-[11px] text-ink-400 dark:text-ink-500 mt-1.5">
                  Harus sama persis dengan nama profile di menu <code className="font-mono text-ink-600 dark:text-ink-300">/ppp/profile</code> MikroTik.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Tarif Bulanan (Rp) <span className="text-accent-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  required
                  value={monthlyPriceIdr}
                  onChange={(e) => setMonthlyPriceIdr(Number(e.target.value))}
                  className="field tabular-nums"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-ink-100 dark:border-ink-700">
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
                  {submitting ? 'Menyimpan...' : editingPlan ? 'Simpan Perubahan' : 'Tambah Paket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Hapus Paket Layanan?"
        description={
          deleteTarget
            ? `Paket '${deleteTarget.nama}' (${deleteTarget.kode}) akan dihapus permanen. Paket yang masih dipakai pelanggan aktif tidak dapat dihapus.`
            : ''
        }
        confirmLabel="Ya, Hapus Paket"
        busy={deleting}
        onConfirm={() => void executeDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}