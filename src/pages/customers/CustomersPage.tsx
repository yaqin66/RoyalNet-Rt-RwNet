import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  agentsApi,
  customersApi,
  plansApi,
  networkApi,
  type AgentSummaryItem,
  type CustomerSummary,
  type ServicePlan,
  type NetworkRouterSummary,
} from '../../api/client';
import { CustomSelect } from '../../components/CustomSelect';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormModal } from '../../components/FormModal';

const CUSTOMER_STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'active', label: 'Active', subLabel: 'Layanan berjalan normal' },
  { value: 'suspended', label: 'Suspended', subLabel: 'Terisolir sementara' },
  { value: 'pending', label: 'Pending', subLabel: 'Menunggu aktivasi' },
  { value: 'terminated', label: 'Terminated', subLabel: 'Berhenti berlangganan' },
] as const;

const CUSTOMER_STATUS_EDIT_OPTIONS = [
  { value: 'active', label: 'Active', subLabel: 'Layanan aktif & dapat dial PPPoE' },
  { value: 'suspended', label: 'Suspended (Isolir)', subLabel: 'Alihkan ke profil isolir' },
  { value: 'pending', label: 'Pending', subLabel: 'Menunggu jadwal aktivasi' },
  { value: 'terminated', label: 'Terminated', subLabel: 'Nonaktifkan layanan permanen' },
] as const;

export function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerSummary | null>(null);
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [routers, setRouters] = useState<NetworkRouterSummary[]>([]);
  const [agents, setAgents] = useState<AgentSummaryItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [planId, setPlanId] = useState('');
  const [networkRouterId, setNetworkRouterId] = useState('');
  const [agentId, setAgentId] = useState('');
  const [subscriptionEndDate, setSubscriptionEndDate] = useState('');
  const [customerStatus, setCustomerStatus] = useState('active');
  const [address, setAddress] = useState('');

  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummary | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [syncingPppoe, setSyncingPppoe] = useState(false);

  const [deletingCustomer, setDeletingCustomer] = useState<CustomerSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const planOptions = useMemo(
    () =>
      plans.map((p) => ({
        value: p.id,
        label: `${p.nama} — Rp ${Number(p.monthlyPriceIdr).toLocaleString('id-ID')}`,
        subLabel: `Profil MikroTik: ${p.mikrotikProfileName}`,
      })),
    [plans],
  );

  const routerOptions = useMemo(
    () => [
      { value: '', label: 'Default Router Master', subLabel: 'Gunakan router utama sistem' },
      ...routers.map((r) => ({
        value: r.id,
        label: r.nama,
        subLabel: `Host: ${r.host}:${r.apiPort}`,
      })),
    ],
    [routers],
  );

  const agentOptions = useMemo(
    () => [
      { value: '', label: '-- Tanpa Mitra Agen (Daftar Langsung) --' },
      ...agents.map((a) => ({
        value: a.id,
        label: `${a.namaUsaha} (${a.kodeAgen})`,
        subLabel: `Pemilik: ${a.namaPemilik} • Fee Daftar: Rp ${Number(
          Number(a.komisiOnetimeIdr) > 0 ? a.komisiOnetimeIdr : 5000,
        ).toLocaleString('id-ID')}`,
      })),
    ],
    [agents],
  );

  const selectedPlanName = useMemo(() => {
    const found = plans.find((p) => p.id === planId);
    return found ? found.nama : '';
  }, [plans, planId]);

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 6000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await customersApi.list({
        search: debouncedSearch || undefined,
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
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const loadPlansAndRouters = useCallback(async () => {
    try {
      const [pRes, rRes, aRes] = await Promise.all([
        plansApi.list({ isActive: true }),
        networkApi.listRouters(),
        agentsApi.listAgents(),
      ]);
      setPlans(pRes);
      setRouters(rRes.data);
      setAgents(aRes.data);
      setPlanId((prev) => prev || pRes[0]?.id || '');
      setNetworkRouterId((prev) => prev || rRes.data[0]?.id || '');
    } catch {
      // abaikan error dropdown awal
    }
  }, []);

  useEffect(() => {
    void loadPlansAndRouters();
  }, [loadPlansAndRouters]);

  const resetForm = () => {
    setFullName('');
    setPhone('');
    setEmail('');
    setPlanId(plans[0]?.id ?? '');
    setNetworkRouterId(routers[0]?.id ?? '');
    setAgentId('');
    setSubscriptionEndDate('');
    setCustomerStatus('active');
    setAddress('');
  };

  const openDetailDrawer = async (customer: CustomerSummary) => {
    setSelectedCustomer(customer);
    try {
      setLoadingDetail(true);
      const detail = await customersApi.getById(customer.publicId);
      setSelectedCustomer(detail);
    } catch {
      // gunakan data ringkasan jika getById gagal
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSyncMikrotik = async () => {
    if (!selectedCustomer) return;
    try {
      setSyncingPppoe(true);
      setError(null);

      const res = await networkApi.enqueueAction({
        customerId: selectedCustomer.id,
        actionType: 'provision',
      });

      showSuccess(
        `Job provisioning PPPoE '${selectedCustomer.pppoeUsername || selectedCustomer.customerCode}' masuk antrean (${res.dedupeKey}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengantrekan sinkronisasi MikroTik');
    } finally {
      setSyncingPppoe(false);
    }
  };

  const openCreateModal = () => {
    setEditingCustomer(null);
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (customer: CustomerSummary) => {
    setSelectedCustomer(null);
    setEditingCustomer(customer);
    setFullName(customer.fullName || '');
    setPhone(customer.phone || '');
    setEmail(customer.email || '');
    setPlanId(customer.planId || plans[0]?.id || '');
    setNetworkRouterId(customer.networkRouterId || routers[0]?.id || '');
    setSubscriptionEndDate(
      customer.subscriptionEndDate ? customer.subscriptionEndDate.slice(0, 10) : '',
    );
    setCustomerStatus(customer.customerStatus || 'active');
    setAddress(customer.address || '');
    setShowModal(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !phone || !planId) {
      setError('Nama lengkap, nomor telepon, dan paket layanan wajib diisi.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      if (editingCustomer) {
        await customersApi.update(editingCustomer.publicId, {
          fullName,
          phone,
          email: email.trim() || undefined,
          planId,
          networkRouterId: networkRouterId || undefined,
          subscriptionEndDate: subscriptionEndDate || undefined,
          address: address.trim() || undefined,
        });

        if (customerStatus !== editingCustomer.customerStatus) {
          await customersApi.updateStatus(editingCustomer.publicId, customerStatus);
        }

        showSuccess(
          `Data pelanggan '${fullName}' (ID: ${editingCustomer.customerCode}) berhasil diperbarui!`,
        );
      } else {
        const res = await customersApi.create({
          fullName,
          phone,
          email: email.trim() || undefined,
          planId,
          networkRouterId: networkRouterId || undefined,
          agentId: agentId || undefined,
          subscriptionEndDate: subscriptionEndDate || undefined,
          address: address.trim() || undefined,
        });

        const selectedAgentObj = agents.find((a) => a.id === agentId);
        const agentNote = selectedAgentObj
          ? ` | Fee Mitra Agen (${selectedAgentObj.namaUsaha}): +Rp 5.000`
          : '';

        showSuccess(
          `Pelanggan '${fullName}' berhasil didaftarkan! ID & PPPoE: ${res.customerCode} | Masa aktif s/d ${res.subscriptionEndDate || '-'
          }${agentNote}.`,
        );
      }

      setShowModal(false);
      setEditingCustomer(null);
      resetForm();
      await loadData();
      await loadPlansAndRouters();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCustomer) return;
    try {
      setDeleting(true);
      setError(null);
      await customersApi.delete(deletingCustomer.publicId);
      showSuccess(
        `Pelanggan '${deletingCustomer.fullName}' (${deletingCustomer.customerCode}) berhasil dihapus.`,
      );
      if (selectedCustomer?.publicId === deletingCustomer.publicId) {
        setSelectedCustomer(null);
      }
      setDeletingCustomer(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pelanggan');
      setDeletingCustomer(null);
    } finally {
      setDeleting(false);
    }
  };

  // const handleSearchSubmit = (e: React.FormEvent) => {
  //   e.preventDefault();
  //   setDebouncedSearch(search.trim());
  // };

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setStatusFilter('');
  };

  const hasActiveFilter = Boolean(search.trim() || statusFilter);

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

  const resolveRouterLabel = (customer: CustomerSummary) => {
    if (customer.networkRouterId) {
      const found = routers.find((r) => r.id === customer.networkRouterId);
      if (found) return `${found.nama} (${found.host})`;
    }
    const master = routers.find((r) => r.isMaster);
    return master ? `${master.nama} (Default)` : '-';
  };

  const computeNextDayLabel = (isoDate: string) => {
    if (!isoDate) return null;
    const parsed = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return null;
    parsed.setUTCDate(parsed.getUTCDate() + 1);
    return parsed.toISOString().slice(0, 10);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Manajemen Pelanggan FTTH</h2>
          <p className="page-subtitle">
            Total terdaftar:{' '}
            <span className="font-medium text-ink-700 dark:text-ink-200 tabular-nums">
              {total}
            </span>{' '}
            pelanggan
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="btn-primary inline-flex items-center justify-center gap-1.5"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M12 4v16m8-8H4"
            />
          </svg>
          <span>Tambah Pelanggan (PPPoE)</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-xl flex items-center gap-2.5 text-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Search & Filter Instan */}
      <div className="flex flex-col sm:flex-row gap-3">
        <FormModal
          open={showModal}
          title={
            editingCustomer
              ? `Edit Pelanggan (ID: ${editingCustomer.customerCode})`
              : 'Pendaftaran Pelanggan & Akun PPPoE Baru'
          }
          maxWidthClass="max-w-lg"
          onClose={() => {
            setShowModal(false);
            setEditingCustomer(null);
          }}
        >
          <form onSubmit={handleSaveCustomer} className="space-y-4">
            {/* Seluruh field form pelanggan tetap sama */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Nama Lengkap (Comment MikroTik) <span className="text-accent-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Muhammad Ainul Yaqin"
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

            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Email (Opsional)
              </label>
              <input
                type="email"
                placeholder="Contoh: budi@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-brand-50/70 dark:bg-brand-500/10 border border-brand-200/80 dark:border-brand-500/25 text-xs space-y-1">
              <div className="font-semibold text-brand-700 dark:text-brand-300 flex items-center justify-between">
                <span>Kredensial PPPoE & ID Pelanggan Otomatis</span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/80 dark:bg-ink-800 text-brand-600 dark:text-brand-400">
                  {editingCustomer ? editingCustomer.customerCode : '8 Digit Angka (Auto)'}
                </span>
              </div>
              <p className="text-[11px] text-ink-600 dark:text-ink-300 leading-relaxed">
                {editingCustomer
                  ? `Username & Password PPPoE terkunci menggunakan ID ${editingCustomer.customerCode}.`
                  : 'Sistem otomatis membuat ID Pelanggan 8 digit sebagai Username & Password PPPoE.'}
                {fullName.trim() && (
                  <>
                    {' '}
                    Comment MikroTik:{' '}
                    <strong className="text-ink-800 dark:text-ink-100">
                      {fullName.trim()}
                      {selectedPlanName ? ` - ${selectedPlanName}` : ''}
                    </strong>
                  </>
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Pilih Paket Layanan <span className="text-accent-500">*</span>
                </label>
                <CustomSelect
                  required
                  value={planId}
                  onChange={setPlanId}
                  options={planOptions}
                  placeholder="-- Pilih Paket Layanan --"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Router MikroTik BNG
                </label>
                <CustomSelect
                  value={networkRouterId}
                  onChange={setNetworkRouterId}
                  options={routerOptions}
                  placeholder="-- Pilih Router --"
                />
              </div>
            </div>

            {!editingCustomer && (
              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Mitra Agen / Sales{' '}
                  <span className="text-ink-400 font-normal">
                    (Opsional — Otomatis Fee Rp 5.000)
                  </span>
                </label>
                <CustomSelect
                  value={agentId}
                  onChange={setAgentId}
                  options={agentOptions}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Masa Aktif s/d{' '}
                  <span className="text-ink-400 font-normal">
                    {editingCustomer ? '(Manual)' : '(Opsional)'}
                  </span>
                </label>
                <input
                  type="date"
                  value={subscriptionEndDate}
                  onChange={(e) => setSubscriptionEndDate(e.target.value)}
                  className="field tabular-nums"
                />
                <p className="text-[11px] text-ink-400 dark:text-ink-500 mt-1">
                  {subscriptionEndDate
                    ? `Otomatis terisolir pada ${computeNextDayLabel(subscriptionEndDate) ?? '-'} (+1 hari)`
                    : 'Kosongkan untuk otomatis +1 bulan dari hari ini'}
                </p>
              </div>

              {editingCustomer && (
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Status Pelanggan
                  </label>
                  <CustomSelect
                    value={customerStatus}
                    onChange={setCustomerStatus}
                    options={CUSTOMER_STATUS_EDIT_OPTIONS}
                  />
                </div>
              )}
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
                onClick={() => {
                  setShowModal(false);
                  setEditingCustomer(null);
                }}
                className="btn-ghost"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary disabled:opacity-50"
              >
                {submitting
                  ? 'Menyimpan...'
                  : editingCustomer
                    ? 'Simpan Perubahan'
                    : 'Simpan & Buat di MikroTik'}
              </button>
            </div>
          </form>
        </FormModal>

        <CustomSelect
          value={statusFilter}
          onChange={setStatusFilter}
          options={CUSTOMER_STATUS_FILTER_OPTIONS}
          className="sm:w-52"
        />

        {hasActiveFilter && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="btn-ghost px-3.5 shrink-0"
          >
            Reset
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Table */}
      <div className="surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Pelanggan (Comment)</th>
                <th className="py-3.5 px-4 font-medium">ID / PPPoE</th>
                <th className="py-3.5 px-4 font-medium">Paket</th>
                <th className="py-3.5 px-4 font-medium">Masa Aktif</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
                <th className="py-3.5 px-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    Memuat data pelanggan...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    {hasActiveFilter
                      ? 'Tidak ada pelanggan yang cocok dengan filter.'
                      : 'Tidak ada pelanggan terdaftar.'}
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => void openDetailDrawer(c)}
                        className="text-left group"
                      >
                        <div className="font-medium text-ink-800 dark:text-ink-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition">
                          {c.fullName}
                        </div>
                        <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                          {c.phone}
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs font-semibold text-brand-600 dark:text-brand-400">
                      {c.pppoeUsername || c.customerCode}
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
                    <td className="py-3.5 px-4">{renderStatusBadge(c.customerStatus)}</td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => void openDetailDrawer(c)}
                          title="Detail & Sinkronisasi PPPoE"
                          aria-label={`Detail ${c.fullName}`}
                          className="p-1.5 rounded-lg text-ink-500 hover:text-ink-800 hover:bg-ink-100 dark:text-ink-400 dark:hover:text-ink-100 dark:hover:bg-ink-700/60 transition"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={1.8}
                              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                            />
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={1.8}
                              d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                            />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          title="Edit Pelanggan"
                          aria-label={`Edit ${c.fullName}`}
                          className="p-1.5 rounded-lg text-ink-500 hover:text-brand-600 hover:bg-brand-50 dark:text-ink-400 dark:hover:text-brand-400 dark:hover:bg-brand-500/10 transition"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={1.8}
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                            />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingCustomer(c)}
                          title="Hapus Pelanggan"
                          aria-label={`Hapus ${c.fullName}`}
                          className="p-1.5 rounded-lg text-ink-500 hover:text-accent-600 hover:bg-accent-50 dark:text-ink-400 dark:hover:text-accent-400 dark:hover:bg-accent-500/10 transition"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={1.8}
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drawer Detail Pelanggan */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-ink-900/40 backdrop-blur-xs">
          <div
            className="flex-1"
            onClick={() => setSelectedCustomer(null)}
            aria-hidden="true"
          />

          <aside className="w-full max-w-md bg-white dark:bg-ink-900 border-l border-ink-200/80 dark:border-ink-700 h-full flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-ink-100 dark:border-ink-800 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                    Detail Pelanggan
                  </h3>
                  {renderStatusBadge(selectedCustomer.customerStatus)}
                </div>
                <p className="text-[11px] font-mono text-ink-400 dark:text-ink-500 mt-0.5">
                  ID: {selectedCustomer.customerCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-400 hover:text-ink-700 hover:bg-ink-100 dark:hover:text-ink-200 dark:hover:bg-ink-800 transition"
                aria-label="Tutup detail"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {loadingDetail ? (
                <div className="py-12 text-center text-xs text-ink-400">
                  Memuat detail pelanggan...
                </div>
              ) : (
                <>
                  <div className="p-4 rounded-xl bg-brand-50/60 dark:bg-brand-500/10 border border-brand-200/70 dark:border-brand-500/25 space-y-3">
                    <div>
                      <div className="text-xs font-semibold text-ink-800 dark:text-ink-100 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-brand-500" />
                        Provisioning PPPoE MikroTik
                      </div>
                      <p className="text-[11px] text-ink-500 dark:text-ink-400 mt-1 leading-relaxed">
                        Username & Password PPPoE memakai ID Pelanggan, dengan nama lengkap sebagai
                        Comment di MikroTik.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                      <div className="p-2.5 rounded-lg bg-white/80 dark:bg-ink-800/80 border border-ink-100 dark:border-ink-700/70">
                        <div className="text-[10px] uppercase tracking-wider text-ink-400">
                          User / Pass PPPoE
                        </div>
                        <div className="font-mono font-semibold text-ink-800 dark:text-ink-100 mt-0.5 truncate">
                          {selectedCustomer.pppoeUsername || selectedCustomer.customerCode}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white/80 dark:bg-ink-800/80 border border-ink-100 dark:border-ink-700/70">
                        <div className="text-[10px] uppercase tracking-wider text-ink-400">
                          Router BNG
                        </div>
                        <div className="font-medium text-ink-800 dark:text-ink-100 mt-0.5 truncate">
                          {resolveRouterLabel(selectedCustomer)}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={syncingPppoe}
                      onClick={() => void handleSyncMikrotik()}
                      className="w-full btn-primary inline-flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <svg
                        className={`w-4 h-4 ${syncingPppoe ? 'animate-spin' : ''}`}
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
                      <span>
                        {syncingPppoe
                          ? 'Mengantrekan ke MikroTik...'
                          : 'Sinkronisasi Ulang Secret PPPoE'}
                      </span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink-400 dark:text-ink-500">
                      Informasi Langganan & Sinyal
                    </h4>
                    <div className="surface divide-y divide-ink-100 dark:divide-ink-800 text-xs">
                      <div className="px-4 py-3 flex justify-between gap-4">
                        <span className="text-ink-500 dark:text-ink-400">Paket Layanan</span>
                        <span className="font-medium text-ink-800 dark:text-ink-100 text-right">
                          {selectedCustomer.planNama || '-'}
                        </span>
                      </div>
                      <div className="px-4 py-3 flex justify-between gap-4">
                        <span className="text-ink-500 dark:text-ink-400">Tarif Bulanan</span>
                        <span className="font-medium text-ink-800 dark:text-ink-100 tabular-nums">
                          Rp {Number(selectedCustomer.planPriceIdr || 0).toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="px-4 py-3 flex justify-between gap-4">
                        <span className="text-ink-500 dark:text-ink-400">Masa Aktif Hingga</span>
                        <span className="font-medium text-ink-800 dark:text-ink-100 tabular-nums">
                          {selectedCustomer.subscriptionEndDate || '-'}
                        </span>
                      </div>
                      <div className="px-4 py-3 flex justify-between gap-4">
                        <span className="text-ink-500 dark:text-ink-400">Status Isolir</span>
                        <span className="font-medium capitalize text-ink-800 dark:text-ink-100">
                          {selectedCustomer.isolateStatus || '-'}
                        </span>
                      </div>
                      <div className="px-4 py-3 flex justify-between gap-4">
                        <span className="text-ink-500 dark:text-ink-400">Redaman Optik (RX)</span>
                        <span className="font-mono font-medium text-ink-800 dark:text-ink-100">
                          {selectedCustomer.lastRxPowerDbm
                            ? `${selectedCustomer.lastRxPowerDbm} dBm (${selectedCustomer.lastOpticalStatus})`
                            : '-'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink-400 dark:text-ink-500">
                      Profil & Lokasi Pemasangan
                    </h4>
                    <div className="surface divide-y divide-ink-100 dark:divide-ink-800 text-xs">
                      <div className="px-4 py-3 flex justify-between gap-4">
                        <span className="text-ink-500 dark:text-ink-400">
                          Nama Lengkap (Comment)
                        </span>
                        <span className="font-medium text-ink-800 dark:text-ink-100 text-right">
                          {selectedCustomer.fullName}
                        </span>
                      </div>
                      <div className="px-4 py-3 flex justify-between gap-4">
                        <span className="text-ink-500 dark:text-ink-400">No. WhatsApp / HP</span>
                        <span className="font-medium text-ink-800 dark:text-ink-100 tabular-nums">
                          {selectedCustomer.phone || '-'}
                        </span>
                      </div>
                      <div className="px-4 py-3 flex justify-between gap-4">
                        <span className="text-ink-500 dark:text-ink-400">Email</span>
                        <span className="font-medium text-ink-800 dark:text-ink-100">
                          {selectedCustomer.email || '-'}
                        </span>
                      </div>
                      <div className="px-4 py-3 space-y-1">
                        <span className="text-ink-500 dark:text-ink-400 block">
                          Alamat Pemasangan
                        </span>
                        <p className="text-ink-800 dark:text-ink-100 leading-relaxed">
                          {selectedCustomer.address || '-'}
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-ink-100 dark:border-ink-800 flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingCustomer(selectedCustomer)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-accent-600 hover:bg-accent-50 dark:text-accent-400 dark:hover:bg-accent-500/10 transition"
              >
                Hapus
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="btn-ghost"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(selectedCustomer)}
                  className="btn-primary"
                >
                  Edit Pelanggan
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Modal Tambah / Edit Pelanggan */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/40 backdrop-blur-xs">
          <div className="w-full max-w-lg surface p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700 pb-3.5">
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand-500" />
                {editingCustomer
                  ? `Edit Pelanggan (ID: ${editingCustomer.customerCode})`
                  : 'Pendaftaran Pelanggan & Akun PPPoE Baru'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  setEditingCustomer(null);
                }}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-400 hover:text-ink-700 hover:bg-ink-100 dark:hover:text-ink-200 dark:hover:bg-ink-700 transition"
                aria-label="Tutup modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Nama Lengkap (Comment MikroTik) <span className="text-accent-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Muhammad Ainul Yaqin"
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

              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Email (Opsional)
                </label>
                <input
                  type="email"
                  placeholder="Contoh: budi@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-brand-50/70 dark:bg-brand-500/10 border border-brand-200/80 dark:border-brand-500/25 text-xs space-y-1">
                <div className="font-semibold text-brand-700 dark:text-brand-300 flex items-center justify-between">
                  <span>Kredensial PPPoE & ID Pelanggan Otomatis</span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/80 dark:bg-ink-800 text-brand-600 dark:text-brand-400">
                    {editingCustomer ? editingCustomer.customerCode : '8 Digit Angka (Auto)'}
                  </span>
                </div>
                <p className="text-[11px] text-ink-600 dark:text-ink-300 leading-relaxed">
                  {editingCustomer
                    ? `Username & Password PPPoE terkunci menggunakan ID ${editingCustomer.customerCode}.`
                    : 'Sistem otomatis membuat ID Pelanggan 8 digit sebagai Username & Password PPPoE.'}
                  {fullName.trim() && (
                    <>
                      {' '}
                      Comment MikroTik:{' '}
                      <strong className="text-ink-800 dark:text-ink-100">
                        {fullName.trim()}
                        {selectedPlanName ? ` - ${selectedPlanName}` : ''}
                      </strong>
                    </>
                  )}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Pilih Paket Layanan <span className="text-accent-500">*</span>
                  </label>
                  <CustomSelect
                    required
                    value={planId}
                    onChange={setPlanId}
                    options={planOptions}
                    placeholder="-- Pilih Paket Layanan --"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Router MikroTik BNG
                  </label>
                  <CustomSelect
                    value={networkRouterId}
                    onChange={setNetworkRouterId}
                    options={routerOptions}
                    placeholder="-- Pilih Router --"
                  />
                </div>
              </div>

              {!editingCustomer && (
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Mitra Agen / Sales{' '}
                    <span className="text-ink-400 font-normal">
                      (Opsional — Otomatis Fee Rp 5.000)
                    </span>
                  </label>
                  <CustomSelect
                    value={agentId}
                    onChange={setAgentId}
                    options={agentOptions}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                    Masa Aktif s/d{' '}
                    <span className="text-ink-400 font-normal">
                      {editingCustomer ? '(Manual)' : '(Opsional)'}
                    </span>
                  </label>
                  <input
                    type="date"
                    value={subscriptionEndDate}
                    onChange={(e) => setSubscriptionEndDate(e.target.value)}
                    className="field tabular-nums"
                  />
                  <p className="text-[11px] text-ink-400 dark:text-ink-500 mt-1">
                    {subscriptionEndDate
                      ? `Otomatis terisolir pada ${computeNextDayLabel(subscriptionEndDate) ?? '-'} (+1 hari)`
                      : 'Kosongkan untuk otomatis +1 bulan dari hari ini'}
                  </p>
                </div>

                {editingCustomer && (
                  <div>
                    <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                      Status Pelanggan
                    </label>
                    <CustomSelect
                      value={customerStatus}
                      onChange={setCustomerStatus}
                      options={CUSTOMER_STATUS_EDIT_OPTIONS}
                    />
                  </div>
                )}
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
                  onClick={() => {
                    setShowModal(false);
                    setEditingCustomer(null);
                  }}
                  className="btn-ghost"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary disabled:opacity-50"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : editingCustomer
                      ? 'Simpan Perubahan'
                      : 'Simpan & Buat di MikroTik'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingCustomer)}
        tone="danger"
        title="Hapus Pelanggan?"
        description={
          deletingCustomer
            ? `Anda yakin ingin menghapus '${deletingCustomer.fullName}' (${deletingCustomer.customerCode})? Tindakan ini akan menghapus data pelanggan dan mencabut akun PPPoE terkait.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeletingCustomer(null)}
      />
    </div>
  );
}