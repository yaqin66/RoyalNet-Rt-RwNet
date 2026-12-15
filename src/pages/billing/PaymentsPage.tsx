import { useCallback, useEffect, useState } from 'react';
import { paymentsApi, type PaymentSummary } from '../../api/client';
import { CustomSelect } from '../../components/CustomSelect';
import { downloadExcelSpreadsheet } from '../../utils/exportExcel';

const PROVIDER_OPTIONS = [
  { value: '', label: 'Semua Provider' },
  { value: 'midtrans', label: 'Midtrans', subLabel: 'Virtual Account & QRIS' },
  { value: 'moota', label: 'Moota', subLabel: 'Mutasi Bank Otomatis' },
  { value: 'cekmutasi', label: 'Cekmutasi', subLabel: 'Mutasi Bank Otomatis' },
  { value: 'manual_cash', label: 'Kasir Tunai', subLabel: 'Pembayaran langsung di kantor' },
  { value: 'manual_bank', label: 'Transfer Manual', subLabel: 'Konfirmasi transfer admin' },
] as const;

export function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerFilter, setProviderFilter] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadPayments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await paymentsApi.list({
        provider: providerFilter || undefined,
        search: debouncedSearch || undefined,
        limit: 20,
      });
      setPayments(res.data);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat pembayaran');
    } finally {
      setLoading(false);
    }
  }, [providerFilter, debouncedSearch]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setProviderFilter('');
  };

  const hasActiveFilter = Boolean(search.trim() || providerFilter);

  const handleExportExcel = async () => {
    try {
      setExporting(true);
      setError(null);

      const res = await paymentsApi.list({
        provider: providerFilter || undefined,
        search: debouncedSearch || undefined,
        limit: 500,
      });

      const exportRows = res.data;
      if (exportRows.length === 0) {
        setError('Tidak ada data pembayaran untuk diexport.');
        return;
      }

      const totalSettledAmount = exportRows.reduce((acc, item) => {
        const st = item.paymentStatus.toLowerCase();
        if (st === 'settled' || st === 'paid' || st === 'success') {
          return acc + Number(item.amountIdr || 0);
        }
        return acc;
      }, 0);

      const todayStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());

      const filterNote = [
        providerFilter ? `Provider: ${providerFilter}` : 'Semua Provider',
        debouncedSearch ? `Pencarian: "${debouncedSearch}"` : null,
      ]
        .filter(Boolean)
        .join(' | ');

      downloadExcelSpreadsheet<PaymentSummary>({
        fileName: `Riwayat_Pembayaran_RoyalNet_${todayStr}.xls`,
        sheetName: 'Riwayat Pembayaran',
        title: 'LAPORAN RIWAYAT PEMBAYARAN — ROYALNET',
        subtitle: `Dicetak pada ${new Date().toLocaleString('id-ID')} (${filterNote})`,
        columns: [
          { header: 'No', value: (_r, idx) => idx + 1, type: 'Number' },
          { header: 'No. Referensi', value: (r) => r.paymentReference },
          { header: 'ID Transaksi Provider', value: (r) => r.providerTransactionId },
          { header: 'No. Invoice', value: (r) => r.invoiceNumber },
          { header: 'ID Pelanggan', value: (r) => r.customerCode },
          { header: 'Nama Pelanggan', value: (r) => r.customerName },
          { header: 'Provider', value: (r) => r.provider.replace(/_/g, ' ').toUpperCase() },
          { header: 'Metode Bayar', value: (r) => r.paymentMethod },
          { header: 'Bank Pengirim', value: (r) => r.senderBank },
          { header: 'Nominal (Rp)', value: (r) => Number(r.amountIdr || 0), type: 'Number' },
          { header: 'Kode Unik', value: (r) => (r.uniqueCode ? Number(r.uniqueCode) : null), type: 'Number' },
          { header: 'Status', value: (r) => r.paymentStatus.toUpperCase() },
          {
            header: 'Waktu Diterima',
            value: (r) => (r.receivedAt ? new Date(r.receivedAt).toLocaleString('id-ID') : '-'),
          },
          {
            header: 'Waktu Settlement',
            value: (r) => (r.settledAt ? new Date(r.settledAt).toLocaleString('id-ID') : '-'),
          },
        ],
        rows: exportRows,
        summaryRow: [
          { colIndex: 8, value: 'TOTAL LUNAS', type: 'String' },
          { colIndex: 9, value: totalSettledAmount, type: 'Number' },
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengekspor data ke Excel');
    } finally {
      setExporting(false);
    }
  };

  const formatRupiah = (val: string) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(Number(val));

  const renderPaymentStatusBadge = (status: string) => {
    const normalized = status.toLowerCase();
    if (normalized === 'settled' || normalized === 'paid' || normalized === 'success') {
      return <span className="badge-success capitalize">{status}</span>;
    }
    if (normalized === 'pending') {
      return <span className="badge-warning capitalize">{status}</span>;
    }
    if (normalized === 'failed' || normalized === 'expired' || normalized === 'refunded') {
      return <span className="badge-danger capitalize">{status}</span>;
    }
    return <span className="badge-neutral capitalize">{status}</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Pembayaran & Mutasi Webhook</h2>
          <p className="page-subtitle">
            Riwayat settlement Midtrans VA/QRIS, mutasi bank (Moota/Cekmutasi), dan kasir kantor (
            <span className="font-medium text-ink-700 dark:text-ink-200 tabular-nums">{total}</span>{' '}
            transaksi)
          </p>
        </div>

        <button
          type="button"
          disabled={exporting || loading}
          onClick={() => void handleExportExcel()}
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white shadow-sm shadow-emerald-600/15 transition inline-flex items-center gap-1.5 self-start sm:self-auto disabled:opacity-50"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
          <span>{exporting ? 'Menyiapkan Excel...' : 'Export Excel'}</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filter Instan */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 flex gap-2">
          <input
            type="text"
            placeholder="Ketik referensi, nomor invoice, atau nama pelanggan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setDebouncedSearch(search.trim());
              }
            }}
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
          <button
            type="button"
            onClick={() => setDebouncedSearch(search.trim())}
            className="btn-primary px-5"
          >
            Cari
          </button>
        </div>

        <CustomSelect
          value={providerFilter}
          onChange={setProviderFilter}
          options={PROVIDER_OPTIONS}
          className="sm:w-56"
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
                <th className="py-3.5 px-4 font-medium">Referensi</th>
                <th className="py-3.5 px-4 font-medium">Invoice & Pelanggan</th>
                <th className="py-3.5 px-4 font-medium">Provider / Channel</th>
                <th className="py-3.5 px-4 font-medium">Nominal</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
                <th className="py-3.5 px-4 font-medium">Waktu Terima</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    Memuat data pembayaran...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-ink-400 dark:text-ink-500">
                    {hasActiveFilter
                      ? 'Tidak ada transaksi pembayaran yang cocok dengan filter.'
                      : 'Belum ada transaksi pembayaran yang tercatat.'}
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-[11px] text-brand-600 dark:text-brand-400 font-medium">
                      <div>{p.paymentReference}</div>
                      {p.providerTransactionId && (
                        <div className="text-[10px] text-ink-400 dark:text-ink-500 font-normal mt-0.5">
                          TXN: {p.providerTransactionId}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {p.invoiceNumber ? (
                        <>
                          <div className="font-medium text-ink-800 dark:text-ink-100">
                            {p.invoiceNumber}
                          </div>
                          <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                            {p.customerName ?? '-'}{' '}
                            {p.customerCode && (
                              <span className="font-mono">({p.customerCode})</span>
                            )}
                          </div>
                        </>
                      ) : (
                        <span className="badge-warning">
                          Unallocated (Belum Terkait Invoice)
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-ink-700 dark:text-ink-200 capitalize">
                        {p.provider.replace(/_/g, ' ')}
                      </div>
                      <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                        {p.paymentMethod} {p.senderBank ? `• ${p.senderBank}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      <div>{formatRupiah(p.amountIdr)}</div>
                      {p.uniqueCode && (
                        <div className="text-[11px] font-normal text-amber-600 dark:text-amber-400 mt-0.5">
                          Kode Unik: +{p.uniqueCode}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {renderPaymentStatusBadge(p.paymentStatus)}
                    </td>
                    <td className="py-3.5 px-4 text-ink-500 dark:text-ink-400 tabular-nums">
                      {new Date(p.receivedAt).toLocaleString('id-ID')}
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