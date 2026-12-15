import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  agentsApi,
  type AgentSummaryItem,
  type AgentWalletDetails,
} from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { CustomSelect, type SelectOption } from '../../components/CustomSelect';
import { ConfirmDialog } from '../../components/ConfirmDialog';

const AGENT_TYPE_OPTIONS: readonly SelectOption[] = [
  { value: 'loket', label: 'Loket Pembayaran / Kasir' },
  { value: 'reseller', label: 'Reseller / Sales Lapangan' },
  { value: 'partner', label: 'Mitra Wilayah' },
];

type PendingAgentAction =
  | { readonly kind: 'release'; readonly agent: AgentSummaryItem }
  | {
      readonly kind: 'withdraw';
      readonly agentId: string;
      readonly amountIdr: number;
      readonly bankName: string;
      readonly bankAccountNumber: string;
      readonly bankAccountName: string;
    }
  | null;

function formatRp(val: number | string | null | undefined): string {
  return `Rp ${Math.round(Number(val) || 0).toLocaleString('id-ID')}`;
}

export function AgentsPage() {
  const { can } = useAuth();
  const [agents, setAgents] = useState<AgentSummaryItem[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');
  const [walletDetails, setWalletDetails] = useState<AgentWalletDetails | null>(null);
  const [loading, setLoading] = useState(true);

  const [showAddModal, setShowAddModal] = useState(false);
  const [namaUsaha, setNamaUsaha] = useState('');
  const [namaPemilik, setNamaPemilik] = useState('');
  const [phone, setPhone] = useState('');
  const [agentType, setAgentType] = useState('loket');
  const [komisiOnetime, setKomisiOnetime] = useState('5000');
  const [saving, setSaving] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');

  const [pendingAction, setPendingAction] = useState<PendingAgentAction>(null);
  const [processingAction, setProcessingAction] = useState(false);

  const [copiedPortal, setCopiedPortal] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadWalletDetail = useCallback(async (agentId: string) => {
    if (!agentId) {
      setWalletDetails(null);
      return;
    }
    try {
      const res = await agentsApi.getWallet(agentId);
      setWalletDetails(res.data);
    } catch {
      setWalletDetails(null);
    }
  }, []);

  const loadData = useCallback(
    async (preferredAgentId?: string) => {
      try {
        setLoading(true);
        setErrorMsg(null);
        const res = await agentsApi.listAgents();
        setAgents(res.data);

        const targetId = preferredAgentId ?? (selectedAgentId || res.data[0]?.id || '');
        if (targetId && res.data.some((a) => a.id === targetId)) {
          setSelectedAgentId(targetId);
          await loadWalletDetail(targetId);
        } else if (res.data[0]) {
          setSelectedAgentId(res.data[0].id);
          await loadWalletDetail(res.data[0].id);
        } else {
          setSelectedAgentId('');
          setWalletDetails(null);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat data mitra & agen',
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedAgentId, loadWalletDetail],
  );

  useEffect(() => {
    void loadData();
  }, []);

  const agentOptions = useMemo<SelectOption[]>(
    () =>
      agents.map((a) => ({
        value: a.id,
        label: a.namaUsaha,
        subLabel: `Pemilik: ${a.namaPemilik}`,
      })),
    [agents],
  );

  const handleSelectAgent = async (agentId: string) => {
    setSelectedAgentId(agentId);
    await loadWalletDetail(agentId);
  };

  const handleCopyPortalLink = () => {
    if (typeof window === 'undefined') return;
    const portalUrl = `${window.location.origin}/#agent`;
    void navigator.clipboard.writeText(portalUrl);
    setCopiedPortal(true);
    window.setTimeout(() => setCopiedPortal(false), 2000);
  };

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setErrorMsg(null);
      const created = await agentsApi.createAgent({
        namaUsaha: namaUsaha.trim(),
        namaPemilik: namaPemilik.trim(),
        phone: phone.trim(),
        agentType,
        komisiOnetimeIdr: Number(komisiOnetime) || 0,
      });
      setInfoMsg(`Mitra agen '${namaUsaha.trim()}' berhasil ditambahkan.`);
      setShowAddModal(false);
      setNamaUsaha('');
      setNamaPemilik('');
      setPhone('');
      setAgentType('loket');
      setKomisiOnetime('5000');
      await loadData(created.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah mitra agen');
    } finally {
      setSaving(false);
    }
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(withdrawAmount);
    if (
      !selectedAgentId ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0 ||
      !bankName.trim() ||
      !bankAccountNumber.trim() ||
      !bankAccountName.trim()
    ) {
      return;
    }
    setPendingAction({
      kind: 'withdraw',
      agentId: selectedAgentId,
      amountIdr: numericAmount,
      bankName: bankName.trim(),
      bankAccountNumber: bankAccountNumber.trim(),
      bankAccountName: bankAccountName.trim(),
    });
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    try {
      setProcessingAction(true);
      setErrorMsg(null);
      if (pendingAction.kind === 'release') {
        const res = await agentsApi.releaseCommissions(pendingAction.agent.id);
        setInfoMsg(
          `Komisi cair untuk ${pendingAction.agent.namaUsaha}: ${res.data.releasedCount} item (${formatRp(res.data.totalReleasedIdr)}).`,
        );
        await loadData(pendingAction.agent.id);
      } else if (pendingAction.kind === 'withdraw') {
        await agentsApi.requestWithdrawal(pendingAction.agentId, {
          amountIdr: pendingAction.amountIdr,
          bankName: pendingAction.bankName,
          bankAccountNumber: pendingAction.bankAccountNumber,
          bankAccountName: pendingAction.bankAccountName,
        });
        setInfoMsg(
          `Pengajuan penarikan saldo ${formatRp(pendingAction.amountIdr)} berhasil dikirim.`,
        );
        setWithdrawAmount('');
        setBankName('');
        setBankAccountNumber('');
        setBankAccountName('');
        await loadData(pendingAction.agentId);
      }
      setPendingAction(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses tindakan');
      setPendingAction(null);
    } finally {
      setProcessingAction(false);
    }
  };

  const wallet = walletDetails?.wallet;
  const activeBalance = wallet?.availableBalanceIdr ?? 0;
  const heldCommission = wallet?.heldBalanceIdr ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Manajemen Mitra, Agen & Komisi</h2>
          <p className="page-subtitle">
            Kelola mitra loket/reseller, pencairan komisi, dompet mitra, dan penarikan saldo
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleCopyPortalLink}
            className="btn-ghost text-xs font-mono"
          >
            {copiedPortal ? 'Link Portal Agen Tersalin' : 'Salin Link Portal Agen (/#agent)'}
          </button>
          {can('wallet:write') && (
            <button
              type="button"
              onClick={() => setShowAddModal((v) => !v)}
              className="btn-primary text-xs"
            >
              + Tambah Mitra Agen
            </button>
          )}
        </div>
      </div>

      {infoMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 text-emerald-700 dark:text-emerald-300 text-xs flex justify-between">
          <span>{infoMsg}</span>
          <button type="button" onClick={() => setInfoMsg(null)}>✕</button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200 text-accent-700 dark:text-accent-300 text-xs flex justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>✕</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface p-4">
          <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
            Total Mitra Terdaftar
          </div>
          <div className="text-xl font-semibold text-ink-800 dark:text-ink-100 tabular-nums mt-1.5">
            {agents.length} Mitra
          </div>
        </div>

        <div className="surface p-4">
          <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
            Saldo Tersedia (Mitra Terpilih)
          </div>
          <div className="text-xl font-semibold text-brand-600 dark:text-brand-400 tabular-nums mt-1.5">
            {formatRp(activeBalance)}
          </div>
        </div>

        <div className="surface p-4">
          <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
            Saldo Tertahan / Komisi (Mitra Terpilih)
          </div>
          <div className="text-xl font-semibold text-amber-600 dark:text-amber-400 tabular-nums mt-1.5">
            {formatRp(heldCommission)}
          </div>
        </div>
      </div>

      {showAddModal && (
        <form onSubmit={(e) => void handleCreateAgent(e)} className="surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700 pb-3">
            <span className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Tambah Mitra / Agen Baru
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Nama Usaha / Loket *</label>
              <input
                type="text"
                required
                placeholder="Loket Berkah Net"
                value={namaUsaha}
                onChange={(e) => setNamaUsaha(e.target.value)}
                className="field"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Nama Pemilik *</label>
              <input
                type="text"
                required
                placeholder="Hendra Wijaya"
                value={namaPemilik}
                onChange={(e) => setNamaPemilik(e.target.value)}
                className="field"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">No. HP / WhatsApp *</label>
              <input
                type="text"
                required
                placeholder="0812xxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="field tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Tipe Mitra</label>
              <CustomSelect
                value={agentType}
                onChange={setAgentType}
                options={AGENT_TYPE_OPTIONS}
              />
            </div>
          </div>

          <div className="max-w-xs">
            <label className="block text-xs font-medium mb-1">Komisi Registrasi (Rp)</label>
            <input
              type="number"
              min={0}
              step={500}
              value={komisiOnetime}
              onChange={(e) => setKomisiOnetime(e.target.value)}
              className="field tabular-nums"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddModal(false)} className="btn-ghost">
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Menyimpan...' : 'Simpan Mitra'}
            </button>
          </div>
        </form>
      )}

      {/* Daftar Mitra Agen */}
      <div className="surface overflow-hidden">
        <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
            Daftar Mitra & Agen Terdaftar
          </h3>
          <span className="counter-pill">{agents.length} mitra</span>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Nama Usaha / Loket</th>
                <th className="py-3.5 px-4 font-medium">Pemilik</th>
                <th className="py-3.5 px-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-ink-400">
                    Memuat data mitra agen...
                  </td>
                </tr>
              ) : agents.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-ink-400">
                    Belum ada mitra agen terdaftar.
                  </td>
                </tr>
              ) : (
                agents.map((ag) => {
                  const isSelected = selectedAgentId === ag.id;
                  return (
                    <tr
                      key={ag.id}
                      onClick={() => void handleSelectAgent(ag.id)}
                      className={`cursor-pointer ${
                        isSelected ? 'bg-brand-50/50 dark:bg-brand-500/10' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-semibold text-ink-800 dark:text-ink-100">
                          {ag.namaUsaha}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-ink-700 dark:text-ink-200">
                        {ag.namaPemilik}
                      </td>
                      <td
                        className="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleSelectAgent(ag.id)}
                            className="btn-ghost px-2.5 py-1 text-[11px]"
                          >
                            Dompet
                          </button>
                          {can('wallet:write') && (
                            <button
                              type="button"
                              onClick={() => setPendingAction({ kind: 'release', agent: ag })}
                              className="btn-primary px-2.5 py-1 text-[11px]"
                            >
                              Cairkan Komisi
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

      {/* Dompet Agen & Penarikan Saldo */}
      {agents.length > 0 && (
        <div className="surface p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-ink-100 dark:border-ink-700 pb-4">
            <div>
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                Ringkasan Dompet & Penarikan Saldo Mitra Agen
              </h3>
              <p className="text-[11px] text-ink-400 mt-0.5">
                Total Ditarik: {formatRp(wallet?.withdrawnTotalIdr)} • Total Pendapatan Sepanjang Masa:{' '}
                {formatRp(wallet?.lifetimeEarnedIdr)}
              </p>
            </div>

            <CustomSelect
              value={selectedAgentId}
              onChange={(val) => void handleSelectAgent(val)}
              options={agentOptions}
              className="w-full sm:w-72"
            />
          </div>

          {can('wallet:write') && (
            <form
              onSubmit={handleWithdrawSubmit}
              className="surface-muted p-4 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
            >
              <input
                type="number"
                required
                min={1000}
                step={1000}
                placeholder="Nominal penarikan (Rp) *"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                className="field tabular-nums"
              />
              <input
                type="text"
                required
                placeholder="Nama Bank (BCA / BRI) *"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="field"
              />
              <input
                type="text"
                required
                placeholder="No. Rekening *"
                value={bankAccountNumber}
                onChange={(e) => setBankAccountNumber(e.target.value)}
                className="field font-mono tabular-nums"
              />
              <input
                type="text"
                required
                placeholder="Atas Nama Rekening *"
                value={bankAccountName}
                onChange={(e) => setBankAccountName(e.target.value)}
                className="field"
              />
              <button type="submit" className="btn-secondary text-xs justify-center">
                Ajukan Penarikan
              </button>
            </form>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingAction)}
        tone="brand"
        title={
          pendingAction?.kind === 'release'
            ? 'Cairkan Komisi Mitra Agen?'
            : 'Ajukan Penarikan Saldo Mitra?'
        }
        description={
          pendingAction?.kind === 'release'
            ? `Cairkan komisi tertahan untuk '${pendingAction.agent.namaUsaha}' ke saldo dompet tersedia?`
            : pendingAction?.kind === 'withdraw'
              ? `Ajukan penarikan saldo sebesar ${formatRp(pendingAction.amountIdr)} ke rekening ${pendingAction.bankName} (${pendingAction.bankAccountNumber} a/n ${pendingAction.bankAccountName})?`
              : ''
        }
        confirmLabel={
          pendingAction?.kind === 'release' ? 'Ya, Cairkan Komisi' : 'Ya, Ajukan Penarikan'
        }
        busy={processingAction}
        onConfirm={() => void executePendingAction()}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}