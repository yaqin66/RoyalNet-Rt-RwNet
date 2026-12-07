import { useEffect, useMemo, useRef, useState } from 'react';
import { inventoryStockApi, type InventoryStockItem } from '../api/client';
import { useAuth } from '../auth/AuthContext';

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
}

interface ModernSelectProps {
  value: string;
  onChange: (nextValue: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  ariaLabel?: string;
}

function ModernSelect({
  value,
  onChange,
  options,
  placeholder = 'Pilih opsi...',
  className = '',
  buttonClassName = '',
  ariaLabel,
}: ModernSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`field w-full flex items-center justify-between gap-2 text-left transition-all duration-150 cursor-pointer select-none ${
          open
            ? 'ring-2 ring-brand-500/25 border-brand-500 dark:border-brand-400'
            : 'hover:border-ink-300 dark:hover:border-ink-600'
        } ${buttonClassName}`}
      >
        <span
          className={`truncate ${
            selectedOption
              ? 'text-ink-800 dark:text-ink-100 font-medium'
              : 'text-ink-400 dark:text-ink-500'
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>

        <svg
          className={`w-4 h-4 shrink-0 text-ink-400 transition-transform duration-200 ${
            open ? 'rotate-180 text-brand-600 dark:text-brand-400' : ''
          }`}
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1.5 rounded-xl bg-white dark:bg-ink-800 border border-ink-200/90 dark:border-ink-700 shadow-xl ring-1 ring-black/5 py-1.5 max-h-64 overflow-y-auto"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left flex items-start justify-between gap-2.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-brand-50/90 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                    : 'text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-ink-700/60'
                }`}
              >
                <div className="min-w-0">
                  <div className={`text-xs truncate ${isSelected ? 'font-semibold' : 'font-medium'}`}>
                    {opt.label}
                  </div>
                  {opt.description && (
                    <div className="text-[11px] text-ink-400 dark:text-ink-400 truncate mt-0.5">
                      {opt.description}
                    </div>
                  )}
                </div>

                {isSelected && (
                  <svg
                    className="w-4 h-4 shrink-0 text-brand-600 dark:text-brand-400 mt-0.5"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const CATEGORY_OPTIONS: readonly SelectOption[] = [
  {
    value: 'device',
    label: 'Perangkat Aktif',
    description: 'ONT / Router / OLT / SFP',
  },
  {
    value: 'cable',
    label: 'Kabel Fiber Optic',
    description: 'Dropcore / ADSS',
  },
  {
    value: 'passive',
    label: 'Material Pasif',
    description: 'ODP / ODC / Splitter / Closure',
  },
  {
    value: 'consumable',
    label: 'Consumable',
    description: 'Fast Connector / Patchcord / Pigtail',
  },
];

const CATEGORY_FILTER_OPTIONS: readonly SelectOption[] = [
  { value: 'all', label: 'Semua Kategori' },
  ...CATEGORY_OPTIONS,
];

const UOM_OPTIONS: readonly SelectOption[] = [
  { value: 'Unit', label: 'Unit' },
  { value: 'Pcs', label: 'Pcs' },
  { value: 'Meter', label: 'Meter' },
  { value: 'Roll', label: 'Roll' },
  { value: 'Box', label: 'Box' },
  { value: 'Pack', label: 'Pack' },
  { value: 'Set', label: 'Set' },
];

const STATUS_OPTIONS: readonly SelectOption[] = [
  { value: 'in_stock', label: 'Tersedia (Gudang)' },
  { value: 'deployed', label: 'Terpasang Pelanggan' },
  { value: 'technician', label: 'Dibawa Teknisi' },
  { value: 'faulty', label: 'Rusak / Retur' },
];

const STATUS_FILTER_OPTIONS: readonly SelectOption[] = [
  { value: 'all', label: 'Semua Status' },
  ...STATUS_OPTIONS,
];

function formatRp(val: number): string {
  return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
}

export function InventoryPage() {
  const { can } = useAuth();
  const [items, setItems] = useState<InventoryStockItem[]>([]);
  const [summary, setSummary] = useState({
    totalItems: 0,
    totalUnits: 0,
    totalAssetValue: 0,
  });

  // Filter & Pencarian
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  // Form Tambah / Update Perangkat
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState('device');
  const [itemName, setItemName] = useState('');
  const [brandModel, setBrandModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [macAddress, setMacAddress] = useState('');
  const [qty, setQty] = useState('1');
  const [uom, setUom] = useState('Unit');
  const [unitPrice, setUnitPrice] = useState('');
  const [status, setStatus] = useState('in_stock');
  const [assignedCustomerCode, setAssignedCustomerCode] = useState('');
  const [notes, setNotes] = useState('');

  // Modal Konfirmasi Hapus
  const [deleteTarget, setDeleteTarget] = useState<InventoryStockItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [saving, setSaving] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await inventoryStockApi.list({
        search,
        status: statusFilter,
        category: categoryFilter,
      });
      setItems(data.items);
      setSummary(data.summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data stok & perangkat');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [statusFilter, categoryFilter]);

  // Kalkulasi realtime Harga Total di Form
  const liveTotalPrice = useMemo(() => {
    const q = Number(qty) || 0;
    const p = Number(unitPrice) || 0;
    return q * p;
  }, [qty, unitPrice]);

  const openCreateForm = () => {
    setEditingId(null);
    setCategory('device');
    setItemName('');
    setBrandModel('');
    setSerialNumber('');
    setMacAddress('');
    setQty('1');
    setUom('Unit');
    setUnitPrice('');
    setStatus('in_stock');
    setAssignedCustomerCode('');
    setNotes('');
    setShowForm(true);
  };

  const openEditForm = (item: InventoryStockItem) => {
    setEditingId(item.id);
    setCategory(item.category);
    setItemName(item.item_name);
    setBrandModel(item.brand_model ?? '');
    setSerialNumber(item.serial_number ?? '');
    setMacAddress(item.mac_address ?? '');
    setQty(String(item.qty));
    setUom(item.uom);
    setUnitPrice(String(item.unit_price));
    setStatus(item.status);
    setAssignedCustomerCode(item.assigned_customer_code ?? '');
    setNotes(item.notes ?? '');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setErrorMsg(null);
      const payload = {
        category,
        itemName: itemName.trim(),
        brandModel: brandModel.trim() || undefined,
        serialNumber: serialNumber.trim() || undefined,
        macAddress: macAddress.trim() || undefined,
        qty: Number(qty),
        uom,
        unitPrice: Number(unitPrice),
        status,
        assignedCustomerCode: assignedCustomerCode.trim() || undefined,
        notes: notes.trim() || undefined,
      };
      if (editingId) {
        await inventoryStockApi.update(editingId, payload);
        setInfoMsg(`Data '${itemName}' berhasil diperbarui.`);
      } else {
        await inventoryStockApi.create(payload);
        setInfoMsg(`Perangkat/material '${itemName}' berhasil ditambahkan ke database.`);
      }
      setShowForm(false);
      setEditingId(null);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data perangkat');
    } finally {
      setSaving(false);
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await inventoryStockApi.delete(deleteTarget.id);
      setInfoMsg(`Item '${deleteTarget.item_name}' berhasil dihapus dari stok.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus perangkat');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const statusBadge = (st: string) => {
    switch (st) {
      case 'in_stock':
        return <span className="badge-success">Tersedia (Gudang)</span>;
      case 'deployed':
        return <span className="badge-brand">Terpasang Pelanggan</span>;
      case 'technician':
        return <span className="badge-warning">Dibawa Teknisi</span>;
      case 'faulty':
        return <span className="badge-danger">Rusak / Retur</span>;
      default:
        return <span className="badge-neutral">{st}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Inventaris Perangkat & Stok Consumable</h2>
          <p className="page-subtitle">
            Pencatatan stok perangkat ONT/Router, kabel fiber, ODP, dan material habis pakai beserta valuasi aset
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button type="button" onClick={() => void loadData()} className="btn-ghost text-xs">
            Muat Ulang
          </button>
          {can('inventory:write') && (
            <button type="button" onClick={openCreateForm} className="btn-primary text-xs">
              + Tambah Perangkat / Stok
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

      {/* Ringkasan KPI Stok & Valuasi */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface p-4">
          <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
            Total Jenis Item Terdaftar
          </div>
          <div className="text-xl font-semibold text-ink-800 dark:text-ink-100 tabular-nums mt-1.5">
            {summary.totalItems}{' '}
            <span className="text-xs font-normal text-ink-400">SKU / Item</span>
          </div>
        </div>

        <div className="surface p-4">
          <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
            Akumulasi Kuantitas (Qty)
          </div>
          <div className="text-xl font-semibold text-brand-600 dark:text-brand-400 tabular-nums mt-1.5">
            {summary.totalUnits.toLocaleString('id-ID')}{' '}
            <span className="text-xs font-normal text-ink-400">Total Qty</span>
          </div>
        </div>

        <div className="surface p-4">
          <div className="text-xs font-medium text-ink-500 dark:text-ink-400">
            Total Valuasi Aset & Stok
          </div>
          <div className="text-xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1.5">
            {formatRp(summary.totalAssetValue)}
          </div>
        </div>
      </div>

      {/* Form Tambah / Edit Perangkat */}
      {showForm && (
        <form onSubmit={(e) => void handleSave(e)} className="surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700/80 pb-3">
            <span className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              {editingId ? 'Edit Data Perangkat / Stok' : 'Tambah Perangkat atau Material Baru'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Nama Perangkat / Material *</label>
              <input
                type="text"
                required
                placeholder="Contoh: ONT ZTE F609 V3 / Kabel Dropcore 1 Core 1000m"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="field"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Kategori *</label>
              <ModernSelect
                ariaLabel="Kategori"
                value={category}
                onChange={setCategory}
                options={CATEGORY_OPTIONS}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Merk / Tipe Model</label>
              <input
                type="text"
                placeholder="Contoh: ZTE / Huawei / C-Data"
                value={brandModel}
                onChange={(e) => setBrandModel(e.target.value)}
                className="field"
              />
            </div>
          </div>

          {/* Baris Qty, UoM, Harga Satuan & Harga Total Otomatis */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Qty (Jumlah) *</label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="field tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">UoM (Satuan) *</label>
              <ModernSelect
                ariaLabel="UoM (Satuan)"
                value={uom}
                onChange={setUom}
                options={UOM_OPTIONS}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Harga Satuan (Rp) *</label>
              <input
                type="number"
                min={0}
                step="100"
                required
                placeholder="185000"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="field tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Harga Total (Otomatis)</label>
              <div className="field bg-ink-50 dark:bg-ink-900/90 font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums flex items-center">
                {formatRp(liveTotalPrice)}
              </div>
            </div>
          </div>

          {/* Serial Number, MAC Address & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Serial Number (Opsional)</label>
              <input
                type="text"
                placeholder="ZTEGC8A12345"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                className="field font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">MAC Address (Opsional)</label>
              <input
                type="text"
                placeholder="AA:BB:CC:11:22:33"
                value={macAddress}
                onChange={(e) => setMacAddress(e.target.value)}
                className="field font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Status Stok</label>
              <ModernSelect
                ariaLabel="Status Stok"
                value={status}
                onChange={setStatus}
                options={STATUS_OPTIONS}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Kode Pelanggan Terpasang</label>
              <input
                type="text"
                placeholder="RN-0001 (jika terpasang)"
                value={assignedCustomerCode}
                onChange={(e) => setAssignedCustomerCode(e.target.value)}
                className="field"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Catatan</label>
            <input
              type="text"
              placeholder="Supplier pembelian, lokasi rak gudang, atau keterangan garansi..."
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
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan ke Database'}
            </button>
          </div>
        </form>
      )}

      {/* Tabel Daftar Stok & Perangkat */}
      <div className="surface overflow-hidden">
        <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Daftar Inventaris Perangkat & Material
            </h3>
            <span className="counter-pill">{items.length} item</span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadData();
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama perangkat, kode, Serial Number, MAC Address, atau kode pelanggan..."
              className="field sm:col-span-6 text-xs"
            />
            <ModernSelect
              ariaLabel="Filter Kategori"
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={CATEGORY_FILTER_OPTIONS}
              className="sm:col-span-3"
              buttonClassName="text-xs"
            />
            <ModernSelect
              ariaLabel="Filter Status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={STATUS_FILTER_OPTIONS}
              className="sm:col-span-3"
              buttonClassName="text-xs"
            />
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Nama Perangkat / Material</th>
                <th className="py-3.5 px-4 font-medium">SN / MAC & Pelanggan</th>
                <th className="py-3.5 px-4 font-medium text-right">Qty & UoM</th>
                <th className="py-3.5 px-4 font-medium text-right">Harga Satuan</th>
                <th className="py-3.5 px-4 font-medium text-right">Harga Total</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
                <th className="py-3.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink-400">
                    Memuat data stok & perangkat...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink-400">
                    Belum ada perangkat terdaftar. Klik "+ Tambah Perangkat / Stok" di atas.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-xs text-ink-800 dark:text-ink-100">
                        {item.item_name}
                      </div>
                      <div className="text-[11px] text-ink-400">
                        <span className="font-mono">{item.item_code}</span>
                        {item.brand_model ? ` • ${item.brand_model}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      {item.serial_number || item.mac_address ? (
                        <div className="font-mono text-[11px] text-ink-700 dark:text-ink-300">
                          {item.serial_number ? `SN: ${item.serial_number}` : ''}
                          {item.serial_number && item.mac_address ? ' • ' : ''}
                          {item.mac_address ? `MAC: ${item.mac_address}` : ''}
                        </div>
                      ) : (
                        <span className="text-[11px] text-ink-400">Non-Serial / Material</span>
                      )}
                      {item.assigned_customer_code && (
                        <div className="text-[11px] text-brand-600 font-medium mt-0.5">
                          Pelanggan: {item.assigned_customer_code}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums">
                      <span className="font-semibold text-xs text-ink-800 dark:text-ink-100">
                        {item.qty.toLocaleString('id-ID')}
                      </span>{' '}
                      <span className="text-[11px] text-ink-500">{item.uom}</span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap text-xs tabular-nums text-ink-600 dark:text-ink-300">
                      {formatRp(item.unit_price)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatRp(item.total_price)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">{statusBadge(item.status)}</td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {can('inventory:write') && (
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

      {/* Modal Konfirmasi Hapus */}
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
                  Hapus Perangkat / Stok Ini?
                </h3>
                <p className="text-xs text-ink-500 mt-1">
                  Data item dan total valuasinya akan dihapus permanen dari database inventaris.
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
                {deleteTarget.item_name}
              </div>
              <div className="text-[11px] text-ink-500">
                {deleteTarget.qty} {deleteTarget.uom} × {formatRp(deleteTarget.unit_price)} ={' '}
                <span className="font-semibold text-ink-700 dark:text-ink-200">
                  {formatRp(deleteTarget.total_price)}
                </span>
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
                onClick={() => void executeDelete()}
                className="btn-danger text-xs"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Item'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}