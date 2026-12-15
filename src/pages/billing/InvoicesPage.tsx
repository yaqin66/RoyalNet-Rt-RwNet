import { useCallback, useEffect, useState } from 'react';
import {
  customersApi,
  invoicesApi,
  paymentsApi,
  type InvoiceSummary,
} from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { CustomSelect } from '../../components/CustomSelect';

const PAYMENT_METHOD_OPTIONS = [
  {
    value: 'manual_cash',
    label: 'Tunai di Kantor (Cash)',
    subLabel: 'Pembayaran langsung diterima kasir',
  },
  {
    value: 'manual_bank',
    label: 'Transfer Bank (Manual)',
    subLabel: 'Verifikasi bukti transfer rekening',
  },
] as const;

const INVOICE_STATUS_OPTIONS = [
  { value: '', label: 'Semua Belum Lunas' },
  { value: 'issued', label: 'Issued (Terbit)' },
  { value: 'partial', label: 'Partial (Sebagian)' },
  { value: 'cancelled', label: 'Cancelled (Dibatalkan)' },
] as const;

export function InvoicesPage() {
  const { can } = useAuth();
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showPayPanel, setShowPayPanel] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceSummary | null>(null);
  const [invoiceNumberInput, setInvoiceNumberInput] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [amountIdr, setAmountIdr] = useState('');
  const [provider, setProvider] = useState<'manual_cash' | 'manual_bank'>('manual_cash');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const isPaidStatus = (status: string) => {
    const normalized = status.toLowerCase();
    return normalized === 'paid' || normalized === 'overpaid';
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await invoicesApi.list({
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        limit: 100,
      });
      const unpaidOnly = res.data.filter((inv) => !isPaidStatus(inv.invoiceStatus));
      setInvoices(unpaidOnly);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat tagihan');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedSearch(search.trim());
  };

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setStatusFilter('');
  };

  const hasActiveFilter = Boolean(search.trim() || statusFilter);

  const fetchCustomerPhone = async (customerCode: string): Promise<string> => {
    try {
      const res = await customersApi.list({ search: customerCode, limit: 5 });
      const matched = res.data.find(
        (c) => c.customerCode.toUpperCase() === customerCode.toUpperCase(),
      );
      return matched?.phone ?? '-';
    } catch {
      return '-';
    }
  };

  const populatePaymentForm = async (inv: InvoiceSummary) => {
    setSelectedInvoice(inv);
    setInvoiceNumberInput(inv.invoiceNumber);
    setCustomerName(inv.customerNameSnapshot);

    const remaining = Math.max(
      Number(inv.totalIdr) - Number(inv.paidAmountIdr || 0),
      0,
    );
    setAmountIdr(String(remaining > 0 ? remaining : Number(inv.totalIdr)));
    setProvider('manual_cash');
    setCustomerPhone('Memuat...');

    const phone = await fetchCustomerPhone(inv.customerCode);
    setCustomerPhone(phone);
  };

  const handleOpenPayFromRow = async (inv: InvoiceSummary) => {
    setError(null);
    setSuccessMsg(null);
    setShowPayPanel(true);
    await populatePaymentForm(inv);
  };

  const handleInvoiceNumberChange = async (rawVal: string) => {
    const normalized = rawVal.toUpperCase();
    setInvoiceNumberInput(normalized);

    const trimmed = normalized.trim();
    if (trimmed.length < 10) {
      setSelectedInvoice(null);
      setCustomerName('');
      setCustomerPhone('');
      setAmountIdr('');
      return;
    }

    const localMatch = invoices.find(
      (i) => i.invoiceNumber.toUpperCase() === trimmed,
    );
    if (localMatch) {
      await populatePaymentForm(localMatch);
      return;
    }

    try {
      setLookupLoading(true);
      const found = await invoicesApi.getByNumber(trimmed);
      if (found) {
        if (isPaidStatus(found.invoiceStatus)) {
          setError(`Invoice ${found.invoiceNumber} sudah lunas dan tercatat di Riwayat Pembayaran.`);
          setSelectedInvoice(null);
          setCustomerName('');
          setCustomerPhone('');
          setAmountIdr('');
          return;
        }
        setError(null);
        await populatePaymentForm(found);
      }
    } catch {
      setSelectedInvoice(null);
      setCustomerName('');
      setCustomerPhone('');
      setAmountIdr('');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleClosePayPanel = () => {
    setShowPayPanel(false);
    setSelectedInvoice(null);
    setInvoiceNumberInput('');
    setCustomerName('');
    setCustomerPhone('');
    setAmountIdr('');
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceNumberInput.trim() || !amountIdr) return;

    try {
      setSubmitting(true);
      setError(null);
      setSuccessMsg(null);

      const out = await paymentsApi.recordManual({
        invoiceNumber: invoiceNumberInput.trim(),
        amountIdr: amountIdr.trim(),
        provider,
        senderName: customerName.trim() || undefined,
      });

      setSuccessMsg(
        `Pembayaran ${invoiceNumberInput.trim()} (${customerName || '-'}) berhasil lunas — dipindahkan ke Riwayat Pembayaran. Masa Aktif: ${
          out.renewalApplied ? 'Diperpanjang +1 Bulan' : 'Aktif'
        }, Un-isolir: ${out.unisolated ? 'Ya' : 'Tidak'}`,
      );
      handleClosePayPanel();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses pembayaran');
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusBadge = (status: string) => {
    const normalized = status.toLowerCase();
    if (normalized === 'partial') {
      return <span className="badge-warning capitalize">Partial</span>;
    }
    if (normalized === 'cancelled') {
      return <span className="badge-danger capitalize">Cancelled</span>;
    }
    return <span className="badge-brand capitalize">{status}</span>;
  };

  const isPayable = (status: string) => {
    const s = status.toLowerCase();
    return s === 'issued' || s === 'pending' || s === 'partial' || s === 'unpaid';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Billing & Tagihan</h2>
          <p className="page-subtitle">
            Daftar tagihan aktif belum lunas (Total:{' '}
            <span className="font-medium text-ink-700 dark:text-ink-200 tabular-nums">
              {invoices.length}
            </span>
            )
          </p>
        </div>

        {can('payment:write') && (
          <button
            type="button"
            onClick={() => {
              if (showPayPanel) {
                handleClosePayPanel();
              } else {
                setError(null);
                setSuccessMsg(null);
                setShowPayPanel(true);
              }
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white shadow-sm shadow-emerald-600/15 transition inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.8}
                d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"
              />
            </svg>
            <span>Bayar Tagihan di Kantor</span>
          </button>
        )}
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2.5">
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

      {showPayPanel && (
        <form onSubmit={handlePaymentSubmit} className="surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700/80 pb-3">
            <div className="text-sm font-semibold text-ink-800 dark:text-ink-100 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Pembayaran Tagihan Langsung di Kantor</span>
              {lookupLoading && (
                <span className="text-[11px] font-normal text-ink-400">
                  (Mencari invoice...)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleClosePayPanel}
              className="text-ink-400 hover:text-ink-600 dark:hover:text-ink-200 text-xs transition"
            >
              ✕
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Nomor Invoice <span className="text-accent-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="INV-20261118-XXXXXX"
                value={invoiceNumberInput}
                onChange={(e) => void handleInvoiceNumberChange(e.target.value)}
                className="field font-mono uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Nama Pelanggan
              </label>
              <input
                type="text"
                readOnly
                placeholder="Otomatis terisi"
                value={customerName}
                className="field bg-ink-50/70 dark:bg-ink-800/60 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                No. Telepon / WA
              </label>
              <input
                type="text"
                readOnly
                placeholder="Otomatis terisi"
                value={customerPhone}
                className="field font-mono bg-ink-50/70 dark:bg-ink-800/60 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Total Dibayar (Rp) <span className="text-accent-500">*</span>
              </label>
              <input
                type="number"
                required
                min={1}
                placeholder="Otomatis terisi"
                value={amountIdr}
                onChange={(e) => setAmountIdr(e.target.value)}
                className="field font-semibold tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Metode Pembayaran <span className="text-accent-500">*</span>
              </label>
              <CustomSelect
                value={provider}
                onChange={(val) => setProvider(val as 'manual_cash' | 'manual_bank')}
                options={PAYMENT_METHOD_OPTIONS}
              />
            </div>
          </div>

          {selectedInvoice && (
            <div className="text-[11px] text-ink-500 dark:text-ink-400 flex flex-wrap items-center gap-3 bg-ink-50/60 dark:bg-ink-800/40 px-3 py-2 rounded-lg">
              <span>
                Kode Pelanggan:{' '}
                <strong className="font-mono text-ink-700 dark:text-ink-200">
                  {selectedInvoice.customerCode}
                </strong>
              </span>
              <span>•</span>
              <span>
                Periode Tagihan:{' '}
                <strong className="text-ink-700 dark:text-ink-200">
                  {selectedInvoice.billingPeriodStart || '-'} s/d{' '}
                  {selectedInvoice.billingPeriodEnd || '-'}
                </strong>
              </span>
              <span>•</span>
              <span>
                Status Saat Ini:{' '}
                <strong className="uppercase text-brand-600 dark:text-brand-400">
                  {selectedInvoice.invoiceStatus}
                </strong>
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2 border-t border-ink-100 dark:border-ink-700/80">
            <button type="button" onClick={handleClosePayPanel} className="btn-ghost">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !invoiceNumberInput.trim() || !amountIdr}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white shadow-sm transition disabled:opacity-50"
            >
              {submitting ? 'Memproses...' : 'Proses & Settle Pembayaran'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Instan */}
      <div className="flex flex-col sm:flex-row gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
          <input
            type="text"
            placeholder="Ketik nomor invoice, kode pelanggan, atau nama..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="field flex-1"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Hapus kata kunci pencarian"
              className="btn-ghost px-3"
            >
              ✕
            </button>
          )}
          <button type="submit" className="btn-primary px-5">
            Cari
          </button>
        </form>

        <CustomSelect
          value={statusFilter}
          onChange={setStatusFilter}
          options={INVOICE_STATUS_OPTIONS}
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

      {/* Table */}
      <div className="surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Invoice</th>
                <th className="py-3.5 px-4 font-medium">Pelanggan</th>
                <th className="py-3.5 px-4 font-medium">Periode</th>
                <th className="py-3.5 px-4 font-medium">Total</th>
                <th className="py-3.5 px-4 font-medium">Metode</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
                <th className="py-3.5 px-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    Memuat data tagihan...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    {hasActiveFilter
                      ? 'Tidak ada tagihan yang cocok dengan filter.'
                      : 'Tidak ada tagihan yang belum lunas.'}
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-3.5 px-4">
                      <span className="font-mono tabular-nums font-medium text-brand-600 dark:text-brand-400">
                        {inv.invoiceNumber}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-ink-800 dark:text-ink-100">
                        {inv.customerNameSnapshot}
                      </div>
                      <div className="text-[11px] font-mono text-ink-400 dark:text-ink-500 mt-0.5">
                        {inv.customerCode}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-ink-600 dark:text-ink-300 tabular-nums">
                      {inv.billingPeriodStart || '-'}{' '}
                      <span className="text-ink-400 mx-0.5">s/d</span>{' '}
                      {inv.billingPeriodEnd || '-'}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-ink-800 dark:text-ink-100 tabular-nums">
                      Rp {Number(inv.totalIdr).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-ink-700 dark:text-ink-200">
                        {inv.paymentMethod || <span className="text-ink-400">-</span>}
                      </div>
                      {inv.uniqueCode && (
                        <span className="text-[11px] font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5 inline-block">
                          +{inv.uniqueCode}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">{renderStatusBadge(inv.invoiceStatus)}</td>
                    <td className="py-3.5 px-4 text-right">
                      {can('payment:write') && isPayable(inv.invoiceStatus) ? (
                        <button
                          type="button"
                          onClick={() => void handleOpenPayFromRow(inv)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium shadow-xs transition inline-flex items-center gap-1"
                        >
                          <span>Bayar</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-ink-400 dark:text-ink-500">-</span>
                      )}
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