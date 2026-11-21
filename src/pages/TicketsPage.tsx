import { useEffect, useState } from 'react';
import {
  customersApi,
  gisApi,
  ticketsApi,
  type CustomerSummary,
  type RegistrationLeadSummary,
  type TroubleTicketItem,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';

export function TicketsPage() {
  const { can } = useAuth();
  const [tickets, setTickets] = useState<TroubleTicketItem[]>([]);
  const [leads, setLeads] = useState<RegistrationLeadSummary[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [activeTab, setActiveTab] = useState<'tickets' | 'leads'>('tickets');
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [ticketJudul, setTicketJudul] = useState('');
  const [ticketDeskripsi, setTicketDeskripsi] = useState('');
  const [ticketPriority, setTicketPriority] = useState('medium');
  const [ticketCustomerId, setTicketCustomerId] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  const [resolveTicketId, setResolveTicketId] = useState<string | null>(null);
  const [resolveNote, setResolveNote] = useState('');

  const loadData = async () => {
    try {
      setError(null);
      const [tRes, lRes, cRes] = await Promise.all([
        ticketsApi.listTickets(),
        gisApi.listLeads(),
        customersApi.list({ limit: 200 }),
      ]);
      setTickets(tRes.data);
      setLeads(lRes.data);
      setCustomers(cRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data tiket & lead');
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmittingTicket(true);
      setInfoMsg(null);
      setError(null);
      const res = await ticketsApi.createTicket({
        judul: ticketJudul.trim(),
        deskripsi: ticketDeskripsi.trim() || undefined,
        priority: ticketPriority,
        customerId: ticketCustomerId || undefined,
      });
      setInfoMsg(`Tiket berhasil dibuat: ${res.ticketNumber}`);
      setShowCreateModal(false);
      setTicketJudul('');
      setTicketDeskripsi('');
      setTicketPriority('medium');
      setTicketCustomerId('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat tiket');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleResolveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTicketId) return;
    try {
      setInfoMsg(null);
      setError(null);
      const res = await ticketsApi.resolveTicket(resolveTicketId, resolveNote.trim());
      setInfoMsg(`Tiket ${res.ticketNumber} berhasil diselesaikan`);
      setResolveTicketId(null);
      setResolveNote('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyelesaikan tiket');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Trouble Tickets & Self-Registration Leads</h2>
          <p className="page-subtitle">
            Dispatch Teknisi, Auto-Ticketing OLT, Registrasi Mandiri & Work Orders
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => void loadData()}
            className="btn-ghost px-3.5 py-2"
          >
            Muat Ulang
          </button>
          {can('ticket:write') && activeTab === 'tickets' && (
            <button
              onClick={() => setShowCreateModal((v) => !v)}
              className="btn-primary inline-flex items-center gap-1.5"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4v16m8-8H4" />
              </svg>
              <span>Buat Tiket Manual</span>
            </button>
          )}
        </div>
      </div>

      {/* Alert Info */}
      {infoMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2.5">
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

      {/* Navigation Tabs */}
      <div className="flex border-b border-ink-200 dark:border-ink-700 gap-6 text-xs font-medium">
        <button
          onClick={() => setActiveTab('tickets')}
          className={`pb-3 transition flex items-center gap-2 ${activeTab === 'tickets' ? 'tab-active' : 'tab-idle'}`}
        >
          <span>Trouble Tickets</span>
          <span className="counter-pill">{tickets.length}</span>
        </button>
        <button
          onClick={() => setActiveTab('leads')}
          className={`pb-3 transition flex items-center gap-2 ${activeTab === 'leads' ? 'tab-active' : 'tab-idle'}`}
        >
          <span>Registrasi Mandiri & Leads</span>
          <span className="counter-pill">{leads.length}</span>
        </button>
      </div>

      {/* Form Buat Tiket */}
      {showCreateModal && (
        <form
          onSubmit={handleCreateTicket}
          className="surface p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700/80 pb-3">
            <div className="text-sm font-semibold text-ink-800 dark:text-ink-100 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand-500"></span>
              <span>Buat Trouble Ticket Baru</span>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="text-ink-400 hover:text-ink-600 dark:hover:text-ink-200 text-xs transition"
            >
              ✕
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Pelanggan Terkait <span className="text-ink-400 font-normal">(Opsional)</span>
              </label>
              <select
                value={ticketCustomerId}
                onChange={(e) => setTicketCustomerId(e.target.value)}
                className="field"
              >
                <option value="">-- Umum / Gangguan Jalur (Tanpa Pelanggan Spesifik) --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.customerCode}{c.pppoeUsername ? ` • ${c.pppoeUsername}` : ''})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
                Prioritas <span className="text-accent-500">*</span>
              </label>
              <select
                value={ticketPriority}
                onChange={(e) => setTicketPriority(e.target.value)}
                className="field"
              >
                <option value="low">Low — Gangguan ringan / permintaan jadwal</option>
                <option value="medium">Medium — Koneksi lambat / intermittent</option>
                <option value="high">High — Koneksi terputus (LOS / Offline)</option>
                <option value="critical">Critical — Gangguan massal ODP / Backbone</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
              Judul Keluhan / Isu <span className="text-accent-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Kabel drop-wire terputus di tiang A3"
              value={ticketJudul}
              onChange={(e) => setTicketJudul(e.target.value)}
              className="field"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
              Deskripsi Detail & Hasil Pengecekan Awal
            </label>
            <textarea
              rows={3}
              placeholder="Contoh: Indikator LOS merah berkedip pada ONT pelanggan sejak pukul 09.30 WIB. Redaman terakhir tercatat -28.4 dBm di OLT."
              value={ticketDeskripsi}
              onChange={(e) => setTicketDeskripsi(e.target.value)}
              className="field resize-none leading-relaxed"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-ink-100 dark:border-ink-700/80">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="btn-ghost"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submittingTicket}
              className="btn-primary disabled:opacity-50"
            >
              {submittingTicket ? 'Menyimpan...' : 'Simpan Tiket'}
            </button>
          </div>
        </form>
      )}

      {/* Form Resolve Tiket */}
      {resolveTicketId && (
        <form
          onSubmit={handleResolveTicket}
          className="surface p-5 space-y-4"
        >
          <div className="text-sm font-semibold text-ink-800 dark:text-ink-100">
            Selesaikan Tiket <span className="font-mono text-brand-600 dark:text-brand-400">#{resolveTicketId}</span>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-600 dark:text-ink-300 mb-1.5">
              Catatan Penyelesaian Staf / Teknisi
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Konektor optik dibersihkan, redaman kembali normal -18.2 dBm"
              value={resolveNote}
              onChange={(e) => setResolveNote(e.target.value)}
              className="field"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setResolveTicketId(null)}
              className="btn-ghost"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white shadow-sm transition"
            >
              Tandai Selesai (Resolved)
            </button>
          </div>
        </form>
      )}

      {/* Table Content */}
      {activeTab === 'tickets' ? (
        <div className="surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="py-3.5 px-4 font-medium">Nomor Tiket</th>
                  <th className="py-3.5 px-4 font-medium">Judul & Pelanggan</th>
                  <th className="py-3.5 px-4 font-medium">Sumber & Rule</th>
                  <th className="py-3.5 px-4 font-medium">Prioritas</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {tickets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-ink-400 dark:text-ink-500">
                      Belum ada trouble ticket.
                    </td>
                  </tr>
                ) : (
                  tickets.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3.5 px-4 font-mono tabular-nums font-medium text-brand-600 dark:text-brand-400">
                        {t.ticketNumber}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-ink-800 dark:text-ink-100">{t.judul}</div>
                        {t.customerName && (
                          <div className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5">
                            {t.customerName}{' '}
                            <span className="font-mono">({t.customerCode})</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-medium text-ink-600 dark:text-ink-300 capitalize">
                          {t.ticketSource}
                        </span>
                        {t.autoCreatedRule && (
                          <div className="text-[11px] font-mono text-ink-400 dark:text-ink-500 mt-0.5">
                            {t.autoCreatedRule}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`capitalize ${
                            t.priority === 'critical'
                              ? 'badge-danger'
                              : t.priority === 'high'
                                ? 'badge-warning'
                                : 'badge-neutral'
                          }`}
                        >
                          {t.priority}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`capitalize ${
                            t.status === 'resolved' || t.status === 'closed'
                              ? 'badge-success'
                              : 'badge-brand'
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {t.status !== 'resolved' && t.status !== 'closed' && can('ticket:write') && (
                          <button
                            onClick={() => setResolveTicketId(t.id)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium transition"
                          >
                            Resolve
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="py-3.5 px-4 font-medium">Nomor Lead</th>
                  <th className="py-3.5 px-4 font-medium">Nama & Telepon</th>
                  <th className="py-3.5 px-4 font-medium">Koordinat Lat/Long</th>
                  <th className="py-3.5 px-4 font-medium">ODP Terdekat</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium">Waktu Daftar</th>
                </tr>
              </thead>
              <tbody>
                {leads.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-ink-400 dark:text-ink-500">
                      Belum ada pendaftaran lead.
                    </td>
                  </tr>
                ) : (
                  leads.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3.5 px-4 font-mono tabular-nums font-medium text-brand-600 dark:text-brand-400">
                        {l.leadNumber}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-ink-800 dark:text-ink-100">{l.fullName}</div>
                        <div className="text-[11px] tabular-nums text-ink-400 dark:text-ink-500 mt-0.5">
                          {l.phone}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-[11px] text-ink-600 dark:text-ink-300">
                        {l.latitude}, {l.longitude}
                      </td>
                      <td className="py-3.5 px-4">
                        {l.odpKode ? (
                          <>
                            <div className="font-medium text-ink-700 dark:text-ink-200">{l.odpKode}</div>
                            <div className="text-[11px] tabular-nums text-ink-400 dark:text-ink-500 mt-0.5">
                              Jarak: {l.distanceToOdpM ?? '-'} m
                            </div>
                          </>
                        ) : (
                          <span className="text-[11px] text-ink-400 dark:text-ink-500">
                            ODP Penuh / Belum Ada
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={
                            l.assignStatus === 'odp_assigned'
                              ? 'badge-success'
                              : 'badge-warning'
                          }
                        >
                          {l.assignStatus.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-ink-500 dark:text-ink-400">
                        {new Date(l.createdAt).toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}