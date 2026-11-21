import { useEffect, useMemo, useState } from 'react';
import {
  agentsApi,
  type AgentSummaryItem,
  type AgentWalletDetails,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { CustomSelect } from '../components/CustomSelect';

const AGENT_STATUS_OPTIONS = [
  { value: 'active', label: 'Active', subLabel: 'Mitra aktif & dapat menerima komisi' },
  { value: 'suspended', label: 'Suspended', subLabel: 'Mitra dinonaktifkan sementara' },
] as const;

export function AgentsPage() {
  const { can } = useAuth();
  const [agents, setAgents] = useState<AgentSummaryItem[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');
  const [walletDetails, setWalletDetails] = useState<AgentWalletDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Form Tambah / Edit Mitra Agen
  const [showAgentForm, setShowAgentForm] = useState(false);
  const [editingAgent, setEditingAgent] = useState<AgentSummaryItem | null>(null);
  const [namaUsaha, setNamaUsaha] = useState('');
  const [namaPemilik, setNamaPemilik] = useState('');
  const [agentPhone, setAgentPhone] = useState('');
  const [komisiOnetime, setKomisiOnetime] = useState('5000');
  const [agentStatus, setAgentStatus] = useState('active');
  const [submittingAgent, setSubmittingAgent] = useState(false);

  // Modal Konfirmasi Hapus Mitra Agen
  const [deletingAgent, setDeletingAgent] = useState<AgentSummaryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form Penarikan Saldo
  const [showWdModal, setShowWdModal] = useState(false);
  const [wdAmount, setWdAmount] = useState('');
  const [wdBank, setWdBank] = useState('BCA');
  const [wdAccNumber, setWdAccNumber] = useState('');
  const [wdAccName, setWdAccName] = useState('');
  const [submittingWd, setSubmittingWd] = useState(false);

  const agentSelectOptions = useMemo(
    () =>
      agents.map((a) => ({
        value: a.id,
        label: `${a.namaUsaha} (${a.kodeAgen})`,
        subLabel: `Pemilik: ${a.namaPemilik} • Saldo: Rp ${Number(
          a.availableBalanceIdr || 0,
        ).toLocaleString('id-ID')}`,
      })),
    [agents],
  );

  const loadAgents = async (preferAgentId?: string) => {
    try {
      setError(null);
      const res = await agentsApi.listAgents();
      setAgents(res.data);

      if (preferAgentId) {
        setSelectedAgentId(preferAgentId);
      } else if (res.data.length === 0) {
        setSelectedAgentId('');
        setWalletDetails(null);
      } else if (!selectedAgentId || !res.data.some((a) => a.id === selectedAgentId)) {
        setSelectedAgentId(res.data[0]!.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data agen');
    }
  };

  const loadWallet = async (agentId: string) => {
    try {
      setError(null);
      const res = await agentsApi.getWallet(agentId);
      setWalletDetails(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat dompet agen');
    }
  };

  useEffect(() => {
    void loadAgents();
  }, []);

  useEffect(() => {
    if (selectedAgentId) {
      void loadWallet(selectedAgentId);
    } else {
      setWalletDetails(null);
    }
  }, [selectedAgentId]);

  const openCreateForm = () => {
    setEditingAgent(null);
    setNamaUsaha('');
    setNamaPemilik('');
    setAgentPhone('');
    setKomisiOnetime('5000');
    setAgentStatus('active');
    setError(null);
    setShowAgentForm(true);
  };

  const openEditForm = (agent: AgentSummaryItem) => {
    setEditingAgent(agent);
    setNamaUsaha(agent.namaUsaha);
    setNamaPemilik(agent.namaPemilik);
    setAgentPhone(agent.phone ?? '');
    setKomisiOnetime(agent.komisiOnetimeIdr || '5000');
    setAgentStatus(agent.status || 'active');
    setError(null);
    setShowAgentForm(true);
  };

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaUsaha.trim() || !namaPemilik.trim() || !agentPhone.trim()) return;
    try {
      setSubmittingAgent(true);
      setError(null);
      setInfoMsg(null);

      if (editingAgent) {
        const updated = await agentsApi.updateAgent(editingAgent.id, {
          namaUsaha: namaUsaha.trim(),
          namaPemilik: namaPemilik.trim(),
          phone: agentPhone.trim(),
          komisiOnetimeIdr: komisiOnetime.trim() || '5000',
          status: agentStatus,
        });
        setInfoMsg(
          `Data mitra agen '${updated.namaUsaha}' (${updated.kodeAgen}) berhasil diperbarui.`,
        );
        setShowAgentForm(false);
        setEditingAgent(null);
        await loadAgents(updated.id);
      } else {
        const created = await agentsApi.createAgent({
          namaUsaha: namaUsaha.trim(),
          namaPemilik: namaPemilik.trim(),
          phone: agentPhone.trim(),
          komisiOnetimeIdr: komisiOnetime.trim() || '5000',
        });
        setInfoMsg(
          `Mitra agen '${created.namaUsaha}' berhasil dibuat! Login Portal Agen → Kode: ${created.kodeAgen} | Password: ${created.portalPassword ?? '-'}`,
        );
        setShowAgentForm(false);
        await loadAgents(created.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan mitra agen');
    } finally {
      setSubmittingAgent(false);
    }
  };

  const handleResetPassword = async (agent: AgentSummaryItem) => {
    try {
      setError(null);
      setInfoMsg(null);
      const res = await agentsApi.resetPassword(agent.id);
      setInfoMsg(
        `Password baru untuk ${agent.namaUsaha} → Kode: ${res.kodeAgen} | Password: ${res.newPassword}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mereset password agen');
    }
  };

  const handleConfirmDeleteAgent = async () => {
    if (!deletingAgent) return;
    try {
      setDeleting(true);
      setError(null);
      setInfoMsg(null);
      const res = await agentsApi.deleteAgent(deletingAgent.id);
      setInfoMsg(res.message);
      setDeletingAgent(null);
      await loadAgents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus mitra agen');
      setDeletingAgent(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleRelease = async () => {
    if (!selectedAgentId) return;
    try {
      setInfoMsg(null);
      setError(null);
      const res = await agentsApi.releaseCommissions(selectedAgentId);
      setInfoMsg(
        `Pelepasan komisi selesai: ${res.data.releasedCount} komisi dilepas, total Rp ${Number(res.data.totalReleasedIdr).toLocaleString('id-ID')}`,
      );
      await loadWallet(selectedAgentId);
      await loadAgents(selectedAgentId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal melepas komisi');
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgentId) return;
    try {
      setSubmittingWd(true);
      setInfoMsg(null);
      setError(null);
      await agentsApi.requestWithdrawal(selectedAgentId, {
        amountIdr: wdAmount.trim(),
        bankName: wdBank.trim(),
        bankAccountNumber: wdAccNumber.trim(),
        bankAccountName: wdAccName.trim(),
      });
      setInfoMsg('Permohonan penarikan saldo berhasil diajukan');
      setShowWdModal(false);
      setWdAmount('');
      setWdAccNumber('');
      setWdAccName('');
      await loadWallet(selectedAgentId);
      await loadAgents(selectedAgentId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengajukan penarikan');
    } finally {
      setSubmittingWd(false);
    }
  };

  const formatRupiah = (val: string | number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(Number(val));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Mitra Agen, Komisi & Dompet Wallet</h2>
          <p className="page-subtitle">
            Komisi Pendaftaran Pelanggan (Rp 5.000/pelanggan) • Penarikan Dana • Ledger Append-Only
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/#agent"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost px-3.5 py-2 inline-flex items-center gap-1.5"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.8}
                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
              />
            </svg>
            <span>Portal Mitra Agen</span>
          </a>

          <button
            type="button"
            onClick={() => void loadAgents()}
            className="btn-ghost px-3.5 py-2"
          >
            Muat Ulang
          </button>

          {can('wallet:write') && (
            <button
              type="button"
              onClick={openCreateForm}
              className="btn-primary inline-flex items-center gap-1.5"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4v16m8-8H4" />
              </svg>
              <span>Tambah Mitra Agen</span>
            </button>
          )}

          {can('wallet:write') && selectedAgentId && (
            <>
              <button
                type="button"
                onClick={() => void handleRelease()}
                className="btn-ghost px-3.5 py-2"
              >
                Release Hold Selesai
              </button>
              <button
                type="button"
                onClick={() => setShowWdModal((v) => !v)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white shadow-sm transition inline-flex items-center gap-1.5"
              >
                <span>Tarik Saldo (Withdraw)</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Alert Info */}
      {infoMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2.5 select-all">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
          <span>{infoMsg}</span>
        </div>
      )}

      {/* Alert Error */}
      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0"></span>
          <span>{error}</span>
        </div>
      )}

      {/* Form Tambah / Edit Mitra Agen */}
      {showAgentForm && (
        <form onSubmit={handleSaveAgent} className="surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700/80 pb-3">
            <div className="text-sm font-semibold text-ink-800 dark:text-ink-100 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand-500"></span>
              <span>
                {editingAgent
                  ? `Edit Mitra Agen (${editingAgent.kodeAgen})`
                  : 'Daftarkan Mitra Agen / Sales Baru'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAgentForm(false);
                setEditingAgent(null);
              }}
              className="text-ink-400 hover:text-ink-600 dark:hover:text-ink-200 text-xs transition"
            >
              ✕
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Nama Usaha / Konter <span className="text-accent-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: Sales Gofur"
                value={namaUsaha}
                onChange={(e) => setNamaUsaha(e.target.value)}
                className="field"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Nama Pemilik <span className="text-accent-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: Abdul Gofur"
                value={namaPemilik}
                onChange={(e) => setNamaPemilik(e.target.value)}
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
                placeholder="08123456789"
                value={agentPhone}
                onChange={(e) => setAgentPhone(e.target.value)}
                className="field tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Fee per Pelanggan (Rp)
              </label>
              <input
                type="number"
                required
                min={0}
                value={komisiOnetime}
                onChange={(e) => setKomisiOnetime(e.target.value)}
                className="field font-semibold tabular-nums"
              />
            </div>

            {editingAgent && (
              <div>
                <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                  Status Mitra
                </label>
                <CustomSelect
                  value={agentStatus}
                  onChange={setAgentStatus}
                  options={AGENT_STATUS_OPTIONS}
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-ink-100 dark:border-ink-700/80">
            <button
              type="button"
              onClick={() => {
                setShowAgentForm(false);
                setEditingAgent(null);
              }}
              className="btn-ghost"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submittingAgent}
              className="btn-primary disabled:opacity-50"
            >
              {submittingAgent
                ? 'Menyimpan...'
                : editingAgent
                  ? 'Simpan Perubahan'
                  : 'Simpan Mitra Agen'}
            </button>
          </div>
        </form>
      )}

      {/* Tabel Daftar Mitra Agen (dengan Action Reset Password, Edit & Delete) */}
      <div className="surface overflow-hidden">
        <div className="px-4 py-3.5 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
            Daftar Mitra Agen Terdaftar
          </h3>
          <span className="counter-pill">{agents.length} mitra</span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Kode Agen</th>
                <th className="py-3.5 px-4 font-medium">Nama Usaha & Pemilik</th>
                <th className="py-3.5 px-4 font-medium">No. WhatsApp</th>
                <th className="py-3.5 px-4 font-medium">Fee Daftar</th>
                <th className="py-3.5 px-4 font-medium">Saldo Dompet</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
                <th className="py-3.5 px-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {agents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    Belum ada Mitra Agen terdaftar. Klik tombol{' '}
                    <strong>Tambah Mitra Agen</strong> untuk mendaftarkan mitra baru.
                  </td>
                </tr>
              ) : (
                agents.map((a) => {
                  const isSelected = a.id === selectedAgentId;
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setSelectedAgentId(a.id)}
                      className={`cursor-pointer ${
                        isSelected ? 'bg-brand-50/40 dark:bg-brand-500/5' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-brand-600 dark:text-brand-400">
                        {a.kodeAgen}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-ink-800 dark:text-ink-100">
                          {a.namaUsaha}
                        </div>
                        <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                          {a.namaPemilik}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-ink-600 dark:text-ink-300">
                        {a.phone || '-'}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-medium text-ink-700 dark:text-ink-200">
                        {formatRupiah(Number(a.komisiOnetimeIdr) > 0 ? a.komisiOnetimeIdr : 5000)}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatRupiah(a.availableBalanceIdr)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`capitalize ${
                            a.status === 'active' ? 'badge-success' : 'badge-warning'
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td
                        className="py-3.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {can('wallet:write') && (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => void handleResetPassword(a)}
                              title="Buat / Reset Password Portal Agen"
                              aria-label={`Reset Password ${a.namaUsaha}`}
                              className="p-1.5 rounded-lg text-ink-500 hover:text-amber-600 hover:bg-amber-50 dark:text-ink-400 dark:hover:text-amber-400 dark:hover:bg-amber-500/10 transition"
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
                                  d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"
                                />
                              </svg>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(a)}
                              title="Edit Mitra Agen"
                              aria-label={`Edit ${a.namaUsaha}`}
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
                              onClick={() => setDeletingAgent(a)}
                              title="Hapus Mitra Agen"
                              aria-label={`Hapus ${a.namaUsaha}`}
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

      {/* Agent Selector untuk Detail Dompet */}
      {agents.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <label className="text-xs font-medium text-ink-600 dark:text-ink-300">
            Detail Dompet & Ledger Mutasi untuk:
          </label>
          <CustomSelect
            value={selectedAgentId}
            onChange={setSelectedAgentId}
            options={agentSelectOptions}
            className="sm:w-96"
          />
        </div>
      )}

      {/* Wallet KPI Cards */}
      {walletDetails && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="surface p-4">
            <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Saldo Siap Tarik (Available)
            </div>
            <div className="text-xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums mt-1.5">
              {formatRupiah(walletDetails.wallet.availableBalanceIdr)}
            </div>
          </div>
          <div className="surface p-4">
            <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Saldo Tertahan (Held)
            </div>
            <div className="text-xl font-semibold tracking-tight text-amber-600 dark:text-amber-400 tabular-nums mt-1.5">
              {formatRupiah(walletDetails.wallet.heldBalanceIdr)}
            </div>
          </div>
          <div className="surface p-4">
            <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Total Ditarik (Withdrawn)
            </div>
            <div className="text-xl font-semibold tracking-tight text-ink-800 dark:text-ink-100 tabular-nums mt-1.5">
              {formatRupiah(walletDetails.wallet.withdrawnTotalIdr)}
            </div>
          </div>
          <div className="surface p-4">
            <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Total Komisi Seumur Hidup
            </div>
            <div className="text-xl font-semibold tracking-tight text-brand-600 dark:text-brand-400 tabular-nums mt-1.5">
              {formatRupiah(walletDetails.wallet.lifetimeEarnedIdr)}
            </div>
          </div>
        </div>
      )}

      {/* Withdraw Form */}
      {showWdModal && (
        <form onSubmit={handleWithdrawSubmit} className="surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700/80 pb-3">
            <div className="text-sm font-semibold text-ink-800 dark:text-ink-100 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>Pengajuan Penarikan Saldo Dompet Agen</span>
            </div>
            <button
              type="button"
              onClick={() => setShowWdModal(false)}
              className="text-ink-400 hover:text-ink-600 dark:hover:text-ink-200 text-xs transition"
            >
              ✕
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Nominal (Rp Utuh) <span className="text-accent-500">*</span>
              </label>
              <input
                type="number"
                required
                min={5000}
                placeholder="50000"
                value={wdAmount}
                onChange={(e) => setWdAmount(e.target.value)}
                className="field tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Nama Bank <span className="text-accent-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="BCA / Mandiri / BRI"
                value={wdBank}
                onChange={(e) => setWdBank(e.target.value)}
                className="field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Nomor Rekening <span className="text-accent-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="1234567890"
                value={wdAccNumber}
                onChange={(e) => setWdAccNumber(e.target.value)}
                className="field tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Nama Pemilik Rekening <span className="text-accent-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Budi Santoso"
                value={wdAccName}
                onChange={(e) => setWdAccName(e.target.value)}
                className="field"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-ink-100 dark:border-ink-700/80">
            <button
              type="button"
              onClick={() => setShowWdModal(false)}
              className="btn-ghost"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submittingWd}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white shadow-sm transition disabled:opacity-50"
            >
              {submittingWd ? 'Memproses...' : 'Kirim Permohonan'}
            </button>
          </div>
        </form>
      )}

      {/* Ledger Table */}
      {walletDetails && (
        <div className="surface overflow-hidden">
          <div className="px-4 py-3.5 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Riwayat Ledger Mutasi Dompet (Append-Only)
            </h3>
            {walletDetails.transactions.length > 0 && (
              <span className="counter-pill">{walletDetails.transactions.length} mutasi</span>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="py-3.5 px-4 font-medium">Referensi</th>
                  <th className="py-3.5 px-4 font-medium">Tipe & Keterangan</th>
                  <th className="py-3.5 px-4 font-medium">Nominal</th>
                  <th className="py-3.5 px-4 font-medium">Saldo Setelah</th>
                  <th className="py-3.5 px-4 font-medium">Waktu</th>
                </tr>
              </thead>
              <tbody>
                {walletDetails.transactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-ink-400 dark:text-ink-500">
                      Belum ada transaksi pada dompet ini.
                    </td>
                  </tr>
                ) : (
                  walletDetails.transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3.5 px-4 font-mono tabular-nums font-medium text-brand-600 dark:text-brand-400">
                        {t.referenceNo}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-ink-800 dark:text-ink-100 capitalize">
                          {t.entryType.replace(/_/g, ' ')}
                        </div>
                        {t.description && (
                          <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                            {t.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-semibold">
                        <span
                          className={
                            t.balanceEffect === 'debit'
                              ? 'text-accent-600 dark:text-accent-400'
                              : t.balanceEffect === 'credit'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-ink-600 dark:text-ink-300'
                          }
                        >
                          {t.balanceEffect === 'debit'
                            ? `- ${formatRupiah(t.amountIdr)}`
                            : `+ ${formatRupiah(t.amountIdr)}`}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-ink-600 dark:text-ink-300">
                        <div>Avail: {formatRupiah(t.balanceAfterIdr)}</div>
                        <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                          Held: {formatRupiah(t.heldAfterIdr)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-ink-500 dark:text-ink-400">
                        {new Date(t.occurredAt).toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Mitra Agen */}
      {deletingAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/40 backdrop-blur-xs">
          <div className="w-full max-w-md surface p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-accent-50 dark:bg-accent-500/10 text-accent-600 dark:text-accent-400 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.8}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                  Hapus Mitra Agen?
                </h3>
                <p className="text-xs text-ink-600 dark:text-ink-300 leading-relaxed">
                  Anda yakin ingin menghapus mitra{' '}
                  <span className="font-semibold text-ink-800 dark:text-ink-100">
                    {deletingAgent.namaUsaha}
                  </span>{' '}
                  (<span className="font-mono">{deletingAgent.kodeAgen}</span>)? Akun agen dan
                  dompet terkait akan dinonaktifkan.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-ink-100 dark:border-ink-700">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingAgent(null)}
                className="btn-ghost"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDeleteAgent()}
                className="px-4 py-2 rounded-xl text-xs font-medium bg-accent-600 hover:bg-accent-700 text-white transition disabled:opacity-50"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}