import { useEffect, useMemo, useState } from 'react';
import {
  financeApi,
  systemApi,
  type ExpenseCategory,
  type OperationalExpenseItem,
  type ProfitLossReportData,
  type SystemMetricsResponse,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  bandwidth: 'Bandwidth Upstream / IX / Transit',
  electricity: 'Listrik POP, Server & OLT',
  material: 'Material Fiber, ONT, ODP & Patchcord',
  salary: 'Gaji Teknisi & Operasional Staf',
  maintenance: 'Perawatan Jaringan & Perbaikan',
  other: 'Biaya Operasional Lainnya',
};

function formatRp(val: number): string {
  return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
}

export function ProfitLossPage() {
  const { can } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    new Date().toISOString().slice(0, 7),
  );
  const [report, setReport] = useState<ProfitLossReportData | null>(null);
  const [expenses, setExpenses] = useState<OperationalExpenseItem[]>([]);
  const [sysMetrics, setSysMetrics] = useState<SystemMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Form Tambah / Edit OPEX
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<ExpenseCategory>('bandwidth');
  const [title, setTitle] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('transfer');
  const [notes, setNotes] = useState('');

  // Modal Konfirmasi Hapus OPEX
  const [deleteTarget, setDeleteTarget] = useState<OperationalExpenseItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [saving, setSaving] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = async (month: string) => {
    try {
      setLoading(true);
      const [plData, expList, metricsRes] = await Promise.all([
        financeApi.getProfitLoss(month),
        financeApi.listExpenses(month),
        systemApi.getMetrics().catch(() => null),
      ]);
      setReport(plData);
      setExpenses(expList);
      if (metricsRes?.data) {
        setSysMetrics(metricsRes.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat laporan keuangan');
    } finally {
      setLoading(false);
    }
  };

  const currentYm = new Date().toISOString().slice(0, 7);

  const mergedSummary = useMemo(() => {
    if (!report) return null;
    const dashboardRev =
      selectedMonth === currentYm
        ? (sysMetrics?.financial?.monthlyRevenue ?? 0)
        : 0;

    const grossRevenue =
      report.summary.grossRevenue > 0 ? report.summary.grossRevenue : dashboardRev;
    const activeCustomers =
      report.summary.activeCustomers > 0
        ? report.summary.activeCustomers
        : (sysMetrics?.counts.customersActive ?? 0);
    const unpaidInvoiceCount =
      report.summary.unpaidInvoiceCount > 0
        ? report.summary.unpaidInvoiceCount
        : (sysMetrics?.counts.invoicesUnpaid ?? 0);

    const netProfit = grossRevenue - report.summary.totalExpenses;
    const profitMarginPct =
      grossRevenue > 0 ? Number(((netProfit / grossRevenue) * 100).toFixed(1)) : 0;
    const arpu = activeCustomers > 0 ? Math.round(grossRevenue / activeCustomers) : 0;

    return {
      ...report.summary,
      grossRevenue,
      activeCustomers,
      unpaidInvoiceCount,
      netProfit,
      profitMarginPct,
      arpu,
    };
  }, [report, sysMetrics, selectedMonth, currentYm]);

  const mergedTrend = useMemo(() => {
    if (!report) return [];
    if (report.monthlyTrend.length > 0 && report.monthlyTrend.some((t) => t.revenue > 0)) {
      return report.monthlyTrend;
    }
    const dashHistory = sysMetrics?.financial?.history ?? [];
    return dashHistory.map((item) => {
      const opexMatch =
        item.month === selectedMonth || item.month.endsWith(selectedMonth.slice(5))
          ? report.summary.totalOpex
          : 0;
      return {
        month: item.month,
        revenue: item.revenue,
        opex: opexMatch,
        netProfit: item.revenue - opexMatch,
      };
    });
  }, [report, sysMetrics, selectedMonth]);

  useEffect(() => {
    void loadData(selectedMonth);
  }, [selectedMonth]);

  const openCreateForm = () => {
    setEditingId(null);
    setExpenseDate(`${selectedMonth}-01`);
    setCategory('bandwidth');
    setTitle('');
    setVendorName('');
    setAmount('');
    setPaymentMethod('transfer');
    setNotes('');
    setShowForm(true);
  };

  const openEditForm = (item: OperationalExpenseItem) => {
    setEditingId(item.id);
    setExpenseDate(item.expense_date);
    setCategory(item.category);
    setTitle(item.title);
    setVendorName(item.vendor_name ?? '');
    setAmount(String(item.amount));
    setPaymentMethod(item.payment_method);
    setNotes(item.notes ?? '');
    setShowForm(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setErrorMsg(null);
      const payload = {
        expenseDate,
        category,
        title: title.trim(),
        vendorName: vendorName.trim() || undefined,
        amount: Number(amount),
        paymentMethod,
        notes: notes.trim() || undefined,
      };
      if (editingId) {
        await financeApi.updateExpense(editingId, payload);
        setInfoMsg('Data pengeluaran operasional berhasil diperbarui.');
      } else {
        await financeApi.createExpense(payload);
        setInfoMsg('Pengeluaran operasional (OPEX) baru berhasil dicatat.');
      }
      setShowForm(false);
      setEditingId(null);
      await loadData(selectedMonth);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran');
    } finally {
      setSaving(false);
    }
  };

  const executeDeleteExpense = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await financeApi.deleteExpense(deleteTarget.id);
      setInfoMsg(`Pengeluaran '${deleteTarget.title}' berhasil dihapus.`);
      setDeleteTarget(null);
      await loadData(selectedMonth);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (!mergedSummary) return;
    const lines = [
      ['LAPORAN LABA RUGI & OPEX ROYALNET', selectedMonth],
      [],
      ['RINGKASAN KEUANGAN', 'NOMINAL (IDR)'],
      ['Pendapatan Tagihan Lunas', String(mergedSummary.grossRevenue)],
      ['Piutang Belum Terbayar', String(mergedSummary.unpaidReceivable)],
      ['Total Biaya Operasional (OPEX)', String(mergedSummary.totalOpex)],
      ['Total Komisi Mitra / Agen', String(mergedSummary.agentCommissionTotal)],
      ['Laba Bersih (Net Profit)', String(mergedSummary.netProfit)],
      ['Margin Laba (%)', `${mergedSummary.profitMarginPct}%`],
      ['ARPU Pelanggan Aktif', String(mergedSummary.arpu)],
      [],
      ['KODE', 'TANGGAL', 'KATEGORI', 'KETERANGAN', 'VENDOR', 'METODE', 'NOMINAL'],
      ...expenses.map((e) => [
        e.expense_code,
        e.expense_date,
        CATEGORY_LABELS[e.category],
        `"${e.title.replace(/"/g, '""')}"`,
        `"${(e.vendor_name ?? '-').replace(/"/g, '""')}"`,
        e.payment_method,
        String(e.amount),
      ]),
    ];
    const csvContent = lines.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan-Laba-Rugi-RoyalNet-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxTrendValue = useMemo(() => {
    if (mergedTrend.length === 0) return 1;
    return Math.max(
      1,
      ...mergedTrend.map((t) => Math.max(t.revenue, t.opex)),
    );
  }, [mergedTrend]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Laporan Laba Rugi & Biaya Operasional (OPEX)</h2>
          <p className="page-subtitle">
            Rekap otomatis pendapatan tagihan lunas, potongan komisi mitra, pengeluaran ISP, dan ARPU bulanan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="field w-40 text-xs"
          />
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!mergedSummary}
            className="btn-ghost text-xs"
          >
            Export Excel (CSV)
          </button>
          {can('billing:write') && (
            <button type="button" onClick={openCreateForm} className="btn-primary text-xs">
              + Catat Pengeluaran OPEX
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

      {/* KPI Laba Rugi & ARPU */}
      {mergedSummary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="surface p-4">
            <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Pendapatan Lunas ({selectedMonth})
            </div>
            <div className="text-xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1.5">
              {formatRp(mergedSummary.grossRevenue)}
            </div>
            <div className="text-[11px] text-ink-400 mt-1">
              {mergedSummary.paidInvoiceCount} invoice lunas • Belum lunas:{' '}
              {mergedSummary.unpaidInvoiceCount} invoice
            </div>
          </div>

          <div className="surface p-4">
            <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Total OPEX & Komisi Mitra
            </div>
            <div className="text-xl font-semibold text-rose-600 dark:text-rose-400 tabular-nums mt-1.5">
              {formatRp(mergedSummary.totalExpenses)}
            </div>
            <div className="text-[11px] text-ink-400 mt-1">
              OPEX: {formatRp(mergedSummary.totalOpex)} • Komisi:{' '}
              {formatRp(mergedSummary.agentCommissionTotal)}
            </div>
          </div>

          <div className="surface p-4">
            <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
              Laba Bersih (Net Profit)
            </div>
            <div
              className={`text-xl font-semibold tabular-nums mt-1.5 ${
                mergedSummary.netProfit >= 0
                  ? 'text-brand-600 dark:text-brand-400'
                  : 'text-rose-600'
              }`}
            >
              {formatRp(mergedSummary.netProfit)}
            </div>
            <div className="text-[11px] text-ink-400 mt-1">
              Margin Bersih: <span className="font-semibold">{mergedSummary.profitMarginPct}%</span>
            </div>
          </div>

          <div className="surface p-4">
            <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
              ARPU & Pelanggan Aktif
            </div>
            <div className="text-xl font-semibold text-ink-800 dark:text-ink-100 tabular-nums mt-1.5">
              {formatRp(mergedSummary.arpu)}
            </div>
            <div className="text-[11px] text-ink-400 mt-1">
              Rata-rata per user dari {mergedSummary.activeCustomers} pelanggan aktif
            </div>
          </div>
        </div>
      )}

      {/* Form Catat / Edit Pengeluaran OPEX */}
      {showForm && (
        <form onSubmit={(e) => void handleSaveExpense(e)} className="surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700/80 pb-3">
            <span className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              {editingId ? 'Edit Pengeluaran Operasional (OPEX)' : 'Catat Pengeluaran Operasional Baru'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Tanggal Transaksi *</label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="field"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Kategori Biaya *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="field"
              >
                {(Object.keys(CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Nominal (Rp) *</label>
              <input
                type="number"
                min={0}
                step="100"
                required
                placeholder="1500000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="field tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Metode Pembayaran</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="field"
              >
                <option value="transfer">Transfer Bank</option>
                <option value="cash">Tunai / Kas Kecil</option>
                <option value="qris">QRIS / E-Wallet</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Keterangan Pengeluaran *</label>
              <input
                type="text"
                required
                placeholder="Contoh: Sewa Bandwidth Dedicated 200 Mbps Bulan Ini"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="field"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Vendor / Supplier / Penerima</label>
              <input
                type="text"
                placeholder="Contoh: PT Telkom / PLN / Toko Fiber"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                className="field"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Catatan Tambahan</label>
            <input
              type="text"
              placeholder="Nomor referensi transfer atau detail item..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="field"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="btn-ghost"
            >
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Pengeluaran'}
            </button>
          </div>
        </form>
      )}

      {/* Grafik Tren 6 Bulan & Komposisi OPEX */}
      {report && mergedSummary && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="surface p-6 lg:col-span-2 flex flex-col justify-between space-y-5">
            {/* Header Kartu & Legend */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-ink-900 dark:text-ink-100">
                    Tren Arus Kas 6 Bulan Terakhir
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 border border-brand-200/70 dark:border-brand-500/30">
                    Cashflow Analytics
                  </span>
                </div>
                <p className="text-xs text-ink-400 mt-0.5">
                  Perbandingan realisasi pendapatan masuk vs pengeluaran operasional (OPEX)
                </p>
              </div>

              <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-ink-50/80 dark:bg-ink-900/80 border border-ink-100 dark:border-ink-800 text-[11px] font-medium">
                <span className="inline-flex items-center gap-1.5 text-ink-700 dark:text-ink-200">
                  <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-t from-emerald-600 to-emerald-400 shadow-xs" />
                  Pendapatan
                </span>
                <span className="text-ink-300 dark:text-ink-700">|</span>
                <span className="inline-flex items-center gap-1.5 text-ink-700 dark:text-ink-200">
                  <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-t from-rose-600 to-rose-400 shadow-xs" />
                  OPEX
                </span>
              </div>
            </div>

            {/* Area Grafik Modern */}
            {mergedTrend.length === 0 ? (
              <div className="h-56 flex items-center justify-center rounded-2xl border border-dashed border-ink-200 dark:border-ink-700 text-xs text-ink-400">
                Belum ada data arus kas untuk ditampilkan.
              </div>
            ) : (
              <div className="relative pt-4 pb-1">
                {/* Gridlines Horizontal + Label Sumbu Y */}
                <div className="absolute inset-x-0 top-4 bottom-9 flex flex-col justify-between pointer-events-none">
                  {[1, 0.66, 0.33, 0].map((step) => {
                    const tickVal = maxTrendValue * step;
                    const label =
                      tickVal <= 0
                        ? 'Rp 0'
                        : tickVal >= 1_000_000
                          ? `Rp ${(tickVal / 1_000_000).toFixed(1).replace(/\.0$/, '')} jt`
                          : `Rp ${Math.round(tickVal / 1_000)} rb`;
                    return (
                      <div key={step} className="flex items-center gap-3 w-full">
                        <span className="w-14 text-right text-[10px] font-mono text-ink-400 shrink-0">
                          {label}
                        </span>
                        <div
                          className={`flex-1 border-b ${
                            step === 0
                              ? 'border-ink-200 dark:border-ink-700'
                              : 'border-dashed border-ink-100 dark:border-ink-800'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Kolom Batang */}
                <div
                  className="relative z-10 pl-16 pr-2 grid gap-4 items-end h-56"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(mergedTrend.length, 1)}, minmax(0, 1fr))`,
                  }}
                >
                  {mergedTrend.map((item) => {
                    const revPct =
                      item.revenue > 0
                        ? Math.max(8, Math.round((item.revenue / maxTrendValue) * 100))
                        : 3;
                    const expPct =
                      item.opex > 0
                        ? Math.max(8, Math.round((item.opex / maxTrendValue) * 100))
                        : 3;
                    const isSelected = item.month === selectedMonth;
                    const net = item.revenue - item.opex;

                    return (
                      <div
                        key={item.month}
                        className="flex flex-col items-center gap-2.5 h-full justify-end group"
                      >
                        {/* Track Batang dengan Hover Highlight */}
                        <div className="w-full max-w-[84px] flex items-end justify-center gap-2 h-40 px-2 pt-2 rounded-xl group-hover:bg-ink-50/90 dark:group-hover:bg-ink-800/40 transition-colors relative">
                          {/* Tooltip Glassmorphism */}
                          <div className="opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all duration-200 pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 bg-ink-900/95 dark:bg-ink-800/95 backdrop-blur-md text-white border border-white/10 text-[11px] px-3 py-2 rounded-xl shadow-xl whitespace-nowrap z-30 space-y-0.5">
                            <div className="text-[10px] font-mono text-ink-300 border-b border-white/10 pb-1 mb-1">
                              Periode {item.month}
                            </div>
                            <div className="flex items-center justify-between gap-4 text-emerald-300">
                              <span>Masuk:</span>
                              <span className="font-semibold tabular-nums">
                                {formatRp(item.revenue)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4 text-rose-300">
                              <span>OPEX:</span>
                              <span className="font-semibold tabular-nums">
                                {formatRp(item.opex)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4 text-white border-t border-white/10 pt-1 mt-1">
                              <span>Selisih:</span>
                              <span
                                className={`font-semibold tabular-nums ${
                                  net >= 0 ? 'text-emerald-300' : 'text-rose-300'
                                }`}
                              >
                                {formatRp(net)}
                              </span>
                            </div>
                          </div>

                          {/* Bar Pendapatan */}
                          <div className="flex flex-col items-center justify-end h-full flex-1">
                            <div
                              className={`w-full max-w-[18px] rounded-t-lg transition-all duration-500 ${
                                item.revenue > 0
                                  ? 'bg-gradient-to-t from-emerald-600 to-emerald-400 shadow-sm shadow-emerald-500/20 group-hover:brightness-110'
                                  : 'bg-ink-100 dark:bg-ink-800'
                              }`}
                              style={{ height: `${revPct}%` }}
                            />
                          </div>

                          {/* Bar OPEX */}
                          <div className="flex flex-col items-center justify-end h-full flex-1">
                            <div
                              className={`w-full max-w-[18px] rounded-t-lg transition-all duration-500 ${
                                item.opex > 0
                                  ? 'bg-gradient-to-t from-rose-600 to-rose-400 shadow-sm shadow-rose-500/20 group-hover:brightness-110'
                                  : 'bg-ink-100 dark:bg-ink-800'
                              }`}
                              style={{ height: `${expPct}%` }}
                            />
                          </div>
                        </div>

                        {/* Pill Label Bulan */}
                        <span
                          className={`text-[11px] font-mono px-2.5 py-0.5 rounded-full transition-colors ${
                            isSelected
                              ? 'bg-brand-600 text-white font-semibold shadow-xs shadow-brand-500/30'
                              : 'text-ink-500 dark:text-ink-400 group-hover:text-ink-800 dark:group-hover:text-ink-200'
                          }`}
                        >
                          {item.month}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Strip Ringkasan Bawah */}
            {mergedTrend.length > 0 && (
              <div className="pt-3 border-t border-ink-100 dark:border-ink-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-500">
                <span>
                  Arahkan kursor ke kolom bulan untuk rincian pemasukan, pengeluaran, dan selisih kas.
                </span>
                <span className="font-medium text-ink-700 dark:text-ink-300 tabular-nums">
                  Puncak Arus Kas: {formatRp(maxTrendValue)}
                </span>
              </div>
            )}
          </div>

          <div className="surface p-5 space-y-3.5">
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Komposisi Pengeluaran ({selectedMonth})
            </h3>
            {report.categoryBreakdown.length === 0 ? (
              <p className="text-xs text-ink-400 py-6 text-center">
                Belum ada pengeluaran tercatat pada bulan ini.
              </p>
            ) : (
              <div className="space-y-3">
                {report.categoryBreakdown.map((cat) => {
                  const pct =
                    mergedSummary.totalOpex > 0
                      ? Math.round((cat.total / mergedSummary.totalOpex) * 100)
                      : 0;
                  return (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-ink-700 dark:text-ink-200 truncate pr-2">
                          {CATEGORY_LABELS[cat.category]}
                        </span>
                        <span className="font-medium tabular-nums shrink-0">
                          {formatRp(cat.total)} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-ink-100 dark:bg-ink-800 overflow-hidden">
                        <div
                          className="h-full bg-brand-600 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tabel Rincian Pengeluaran OPEX */}
      <div className="surface overflow-hidden">
        <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
            Rincian Pengeluaran Operasional ({selectedMonth})
          </h3>
          <span className="counter-pill">{expenses.length} transaksi</span>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Tanggal & Kode</th>
                <th className="py-3.5 px-4 font-medium">Kategori</th>
                <th className="py-3.5 px-4 font-medium">Keterangan & Vendor</th>
                <th className="py-3.5 px-4 font-medium">Nominal</th>
                <th className="py-3.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-ink-400">
                    Memuat rincian pengeluaran...
                  </td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-ink-400">
                    Belum ada catatan pengeluaran operasional untuk periode {selectedMonth}.
                  </td>
                </tr>
              ) : (
                expenses.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-xs font-medium tabular-nums">{item.expense_date}</div>
                      <div className="text-[11px] font-mono text-ink-400">{item.expense_code}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="badge-neutral">{CATEGORY_LABELS[item.category]}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-xs text-ink-800 dark:text-ink-100">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-ink-400">
                        {item.vendor_name ?? 'Internal'} • {item.payment_method.toUpperCase()}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-xs text-rose-600 dark:text-rose-400 tabular-nums">
                      {formatRp(item.amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {can('billing:write') && (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 text-[11px] font-medium"
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="btn-danger py-1 px-2.5 text-[11px]"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Konfirmasi Hapus Modern */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/55 backdrop-blur-xs"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md surface p-6 shadow-2xl border border-ink-200/80 dark:border-ink-700/80 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-ink-900 dark:text-ink-100">
                  Hapus Catatan Pengeluaran OPEX?
                </h3>
                <p className="text-xs text-ink-500 mt-1">
                  Pengeluaran ini akan dihapus dan perhitungan Laba Bersih bulan {selectedMonth} akan dihitung ulang otomatis.
                </p>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="text-ink-400 hover:text-ink-700"
              >
                ✕
              </button>
            </div>

            <div className="surface-muted p-3.5 rounded-xl border border-ink-200/70 dark:border-ink-700/70 space-y-1">
              <div className="font-semibold text-xs text-ink-800 dark:text-ink-100">
                {deleteTarget.title}
              </div>
              <div className="text-[11px] text-ink-500">
                {deleteTarget.expense_date} • {formatRp(deleteTarget.amount)}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-100 dark:border-ink-700/80">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="btn-ghost text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void executeDeleteExpense()}
                className="btn-danger text-xs"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Pengeluaran'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}