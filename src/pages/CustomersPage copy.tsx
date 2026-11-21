import { useEffect, useState } from 'react';
import {
  customersApi,
  plansApi,
  networkApi,
  type CustomerSummary,
  type ServicePlan,
  type NetworkRouterSummary,
} from '../api/client';

export function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [routers, setRouters] = useState<NetworkRouterSummary[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [pppoeUsername, setPppoeUsername] = useState('');
  const [pppoePassword, setPppoePassword] = useState('');
  const [planId, setPlanId] = useState('');
  const [networkRouterId, setNetworkRouterId] = useState('');
  const [address, setAddress] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await customersApi.list({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        limit: 20,
      });
      setCustomers(res.data);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pelanggan');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    void loadPlansAndRouters();
  }, [statusFilter]);

  const loadPlansAndRouters = async () => {
    try {
      const [pRes, rRes] = await Promise.all([
        plansApi.list({ isActive: true }),
        networkApi.listRouters(),
      ]);
      setPlans(pRes);
      setRouters(rRes.data);
      if (pRes.length > 0 && !planId) {
        setPlanId(pRes[0]!.id);
      }
      if (rRes.data.length > 0 && !networkRouterId) {
        setNetworkRouterId(rRes.data[0]!.id);
      }
    } catch {
      // ignore initial dropdown fetch error
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !phone || !planId) {
      setError('Nama lengkap, nomor telepon, dan paket layanan wajib diisi.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      const res = await customersApi.create({
        fullName,
        phone,
        email: email.trim() || undefined,
        planId,
        pppoeUsername: pppoeUsername.trim() || undefined,
        pppoePassword: pppoePassword.trim() || undefined,
        networkRouterId: networkRouterId || undefined,
        address: address.trim() || undefined,
      });

      setSuccessMsg(`Pelanggan '${fullName}' (${res.customerCode}) berhasil didaftarkan! Akun PPPoE otomatis diprovisioning ke MikroTik.`);
      setShowModal(false);
      setFullName('');
      setPhone('');
      setEmail('');
      setPppoeUsername('');
      setPppoePassword('');
      setAddress('');
      setTimeout(() => setSuccessMsg(null), 5000);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadData();
  };

  const renderStatusBadge = (status: string) => {
    const normalized = status.toLowerCase();
    if (normalized === 'active') {
      return <span className="badge-success capitalize">Active</span>;
    }
    if (normalized === 'suspended') {
      return <span className="badge-warning capitalize">Suspended</span>;
    }
    if (normalized === 'terminated') {
      return <span className="badge-danger capitalize">Terminated</span>;
    }
    return <span className="badge-neutral capitalize">{status}</span>;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Manajemen Pelanggan FTTH</h2>
          <p className="page-subtitle">
            Total terdaftar: <span className="font-medium text-ink-700 dark:text-ink-200 tabular-nums">{total}</span> pelanggan
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="btn-primary inline-flex items-center justify-center gap-1.5"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4v16m8-8H4" />
          </svg>
          <span>Tambah Pelanggan (PPPoE)</span>
        </button>
      </div>

      {/* Alert Success */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-xl flex items-center gap-2.5 text-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
          <span>{successMsg}</span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
          <input
            type="text"
            placeholder="Cari nama, kode pelanggan, username..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="field flex-1"
          />
          <button type="submit" className="btn-primary px-5">
            Cari
          </button>
        </form>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="field sm:w-44"
        >
          <option value="">Semua Status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="pending">Pending</option>
          <option value="terminated">Terminated</option>
        </select>
      </div>

      {/* Alert Error */}
      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0"></span>
          <span>{error}</span>
        </div>
      )}

      {/* Table */}
      <div className="surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Pelanggan</th>
                <th className="py-3.5 px-4 font-medium">PPPoE</th>
                <th className="py-3.5 px-4 font-medium">Paket</th>
                <th className="py-3.5 px-4 font-medium">Masa Aktif</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    Memuat data pelanggan...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    Tidak ada pelanggan terdaftar.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-ink-800 dark:text-ink-100">{c.fullName}</div>
                      <div className="text-[11px] font-mono text-ink-400 dark:text-ink-500 mt-0.5">
                        {c.customerCode}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-ink-600 dark:text-ink-300">
                      {c.pppoeUsername || <span className="text-ink-400">-</span>}
                    </td>
                    <td className="py-3.5 px-4 text-ink-700 dark:text-ink-200">
                      {c.planNama ? (
                        <span className="badge-brand">{c.planNama}</span>
                      ) : (
                        <span className="text-ink-400">-</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-ink-600 dark:text-ink-300 tabular-nums">
                      {c.subscriptionEndDate || <span className="text-ink-400">-</span>}
                    </td>
                    <td className="py-3.5 px-4">
                      {renderStatusBadge(c.customerStatus)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah Pelanggan */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/40 backdrop-blur-xs">
          <div className="w-full max-w-lg surface p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700 pb-3.5">
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand-500"></span>
                Pendaftaran Pelanggan & Akun PPPoE Baru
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

            <form onSubmit={handleCreateCustomer} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Nama Lengkap <span className="text-accent-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Budi Santoso"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    No. WhatsApp / HP <span className="text-accent-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="Contoh: 08123456789"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="field tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Username PPPoE (MikroTik)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: budi_net"
                    value={pppoeUsername}
                    onChange={(e) => setPppoeUsername(e.target.value)}
                    className="field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Password PPPoE
                  </label>
                  <input
                    type="password"
                    placeholder="Contoh: budi123"
                    value={pppoePassword}
                    onChange={(e) => setPppoePassword(e.target.value)}
                    className="field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Pilih Paket Layanan <span className="text-accent-500">*</span>
                  </label>
                  <select
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value)}
                    required
                    className="field"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama} ({p.mikrotikProfileName}) - Rp {Number(p.monthlyPriceIdr).toLocaleString('id-ID')}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Router MikroTik BNG
                  </label>
                  <select
                    value={networkRouterId}
                    onChange={(e) => setNetworkRouterId(e.target.value)}
                    className="field"
                  >
                    <option value="">-- Pilih Router --</option>
                    {routers.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nama} ({r.host})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Alamat Pemasangan
                </label>
                <textarea
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Contoh: Jl. Mawar RT 02 / RW 05 No. 12"
                  rows={2}
                  className="field resize-none"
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
                  {submitting ? 'Menyimpan & Meprovisioning...' : 'Simpan & Buat di MikroTik'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}