import { useEffect, useState } from 'react';
import {
  whatsappApi,
  type WaGatewayConfig,
  type WaOutboxLogItem,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';

export function WhatsAppGatewayPage() {
  const { can } = useAuth();
  const [config, setConfig] = useState<WaGatewayConfig | null>(null);
  const [logs, setLogs] = useState<WaOutboxLogItem[]>([]);

  const [testPhone, setTestPhone] = useState('');
  const [testMsg, setTestMsg] = useState(
    'Halo! Ini pesan uji coba dari WhatsApp Gateway RoyalNet.',
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [runningBatch, setRunningBatch] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      setLoading(true);
      const [cfgData, logData] = await Promise.all([
        whatsappApi.getConfig(),
        whatsappApi.listLogs(),
      ]);
      setConfig(cfgData);
      setLogs(logData);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat konfigurasi WhatsApp Gateway',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleProviderChange = (nextProvider: string) => {
    if (!config) return;
    let defaultUrl = config.api_url;
    if (nextProvider === 'fonnte') defaultUrl = 'https://api.fonnte.com/send';
    else if (nextProvider === 'wablas') defaultUrl = 'https://pati.wablas.com/api/send-message';
    else if (nextProvider === 'waha') defaultUrl = 'http://localhost:3001/api/sendText';
    else if (nextProvider === 'gowa') defaultUrl = 'http://localhost:3002/send/message';

    setConfig({
      ...config,
      provider: nextProvider,
      api_url: defaultUrl,
    });
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    try {
      setSaving(true);
      setErrorMsg(null);
      const updated = await whatsappApi.saveConfig(config);
      setConfig(updated);
      setInfoMsg('Pengaturan koneksi & template pesan WhatsApp berhasil disimpan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan WhatsApp');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhone.trim() || !testMsg.trim()) return;
    try {
      setTesting(true);
      setErrorMsg(null);
      const res = await whatsappApi.sendTest(testPhone.trim(), testMsg.trim());
      if (res.sent) {
        setInfoMsg(`Pesan tes berhasil dikirim ke ${testPhone}.`);
      } else {
        setErrorMsg(`Pengiriman pesan tes gagal: ${res.detail}`);
      }
      const updatedLogs = await whatsappApi.listLogs();
      setLogs(updatedLogs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim pesan tes');
    } finally {
      setTesting(false);
    }
  };

  const handleRunRemindersNow = async () => {
    try {
      setRunningBatch(true);
      setErrorMsg(null);
      const summary = await whatsappApi.runRemindersNow();
      setInfoMsg(
        `Eksekusi selesai: ${summary.h3Sent} pesan reminder H-3 dan ${summary.dueSent} pesan jatuh tempo (H-0) terkirim.`,
      );
      const updatedLogs = await whatsappApi.listLogs();
      setLogs(updatedLogs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menjalankan pengiriman otomatis');
    } finally {
      setRunningBatch(false);
    }
  };

  const formatEventBadge = (eventType: string) => {
    switch (eventType) {
      case 'reminder_h3':
        return <span className="badge-brand">Reminder H-3</span>;
      case 'reminder_due':
        return <span className="badge-warning">Jatuh Tempo (H-0)</span>;
      case 'payment_paid':
        return <span className="badge-success">Bukti Lunas</span>;
      case 'isolated':
        return <span className="badge-danger">Notifikasi Isolir</span>;
      default:
        return <span className="badge-neutral">{eventType}</span>;
    }
  };

  if (loading && !config) {
    return (
      <div className="surface p-8 text-center text-xs text-ink-400">
        Memuat konfigurasi WhatsApp Gateway & Auto-Reminder...
      </div>
    );
  }

  if (!config) {
    return (
      <div className="surface p-6 text-xs text-accent-600">
        {errorMsg ?? 'Konfigurasi WhatsApp Gateway tidak tersedia.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">WhatsApp Gateway & Auto-Reminder Tagihan</h2>
          <p className="page-subtitle">
            Kirim pengingat tagihan H-3 & jatuh tempo (link QRIS), bukti bayar lunas, dan peringatan isolir otomatis
          </p>
        </div>

        {can('billing:write') && (
          <button
            type="button"
            disabled={runningBatch}
            onClick={() => void handleRunRemindersNow()}
            className="btn-primary inline-flex items-center gap-2 text-xs self-start sm:self-auto"
          >
            {runningBatch ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                <span>Memproses Tagihan...</span>
              </>
            ) : (
              <span>Kirim Reminder H-3 & Jatuh Tempo Sekarang</span>
            )}
          </button>
        )}
      </div>

      {infoMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between gap-2.5">
          <span>{infoMsg}</span>
          <button type="button" onClick={() => setInfoMsg(null)} className="text-xs">
            ✕
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center justify-between gap-2.5">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-xs">
            ✕
          </button>
        </div>
      )}

      {/* Form Pengaturan Gateway & Template */}
      <form onSubmit={(e) => void handleSaveConfig(e)} className="surface p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 dark:border-ink-700/80 pb-3.5">
          <div>
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Konfigurasi Gateway & Pemicu Otomatis
            </h3>
            <p className="text-[11px] text-ink-400 mt-0.5">
              Mendukung Fonnte, Wablas, WAHA, dan Go-WhatsApp (GOWA)
            </p>
          </div>

          <label className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-ink-50 dark:bg-ink-900 border border-ink-200/80 dark:border-ink-700 cursor-pointer text-xs font-medium">
            <input
              type="checkbox"
              checked={config.is_enabled}
              onChange={(e) => setConfig({ ...config, is_enabled: e.target.checked })}
              className="rounded border-ink-300 text-brand-600 focus:ring-brand-500"
            />
            <span className={config.is_enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink-500'}>
              {config.is_enabled ? 'Gateway Aktif (Otomatis Berjalan)' : 'Gateway Nonaktif'}
            </span>
          </label>
        </div>

        {/* Koneksi API */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Provider WhatsApp</label>
            <select
              value={config.provider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className="field"
            >
              <option value="fonnte">Fonnte</option>
              <option value="wablas">Wablas</option>
              <option value="waha">WAHA (WhatsApp HTTP API)</option>
              <option value="gowa">GOWA (Go-WhatsApp)</option>
              <option value="custom">Custom Webhook</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Endpoint URL API *</label>
            <input
              type="url"
              required
              value={config.api_url}
              onChange={(e) => setConfig({ ...config, api_url: e.target.value })}
              placeholder="https://api.fonnte.com/send"
              className="field"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">API Token / Auth Key</label>
            <input
              type="password"
              value={config.api_token}
              onChange={(e) => setConfig({ ...config, api_token: e.target.value })}
              placeholder="Token dari provider gateway"
              className="field"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Jam Kirim Otomatis (WIB)</label>
            <select
              value={config.reminder_hour}
              onChange={(e) => setConfig({ ...config, reminder_hour: Number(e.target.value) })}
              className="field"
            >
              {Array.from({ length: 24 }, (_, hour) => (
                <option key={hour} value={hour}>
                  Pukul {String(hour).padStart(2, '0')}:00 WIB
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* URL Portal Pembayaran QRIS */}
        <div>
          <label className="block text-xs font-medium mb-1">
            URL Dasar Portal Pembayaran / QRIS Pelanggan
          </label>
          <input
            type="url"
            required
            value={config.portal_base_url}
            onChange={(e) => setConfig({ ...config, portal_base_url: e.target.value })}
            placeholder="https://portal.royalnet.id"
            className="field"
          />
          <p className="text-[11px] text-ink-400 mt-1">
            Digunakan untuk membentuk variabel <code>{'{{link_bayar}}'}</code> yang mengarah langsung ke halaman tagihan & QRIS pelanggan.
          </p>
        </div>

        {/* Toggle Jenis Notifikasi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="surface-muted p-3 rounded-xl border border-ink-200/60 dark:border-ink-700/60 flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={config.auto_remind_h3}
              onChange={(e) => setConfig({ ...config, auto_remind_h3: e.target.checked })}
              className="rounded border-ink-300 text-brand-600"
            />
            <span>Reminder H-3 Jatuh Tempo</span>
          </label>

          <label className="surface-muted p-3 rounded-xl border border-ink-200/60 dark:border-ink-700/60 flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={config.auto_remind_due}
              onChange={(e) => setConfig({ ...config, auto_remind_due: e.target.checked })}
              className="rounded border-ink-300 text-brand-600"
            />
            <span>Reminder Jatuh Tempo (H-0)</span>
          </label>

          <label className="surface-muted p-3 rounded-xl border border-ink-200/60 dark:border-ink-700/60 flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={config.auto_notify_paid}
              onChange={(e) => setConfig({ ...config, auto_notify_paid: e.target.checked })}
              className="rounded border-ink-300 text-brand-600"
            />
            <span>Bukti Pembayaran Lunas</span>
          </label>

          <label className="surface-muted p-3 rounded-xl border border-ink-200/60 dark:border-ink-700/60 flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={config.auto_notify_isolate}
              onChange={(e) => setConfig({ ...config, auto_notify_isolate: e.target.checked })}
              className="rounded border-ink-300 text-brand-600"
            />
            <span>Notifikasi Isolir / Auto-Suspend</span>
          </label>
        </div>

        {/* Info Variabel Template */}
        <div className="p-3 rounded-xl bg-brand-50/70 dark:bg-brand-500/10 border border-brand-200/70 dark:border-brand-500/25 text-[11px] text-ink-600 dark:text-ink-300 leading-relaxed">
          <span className="font-semibold text-brand-700 dark:text-brand-300">Variabel Dinamis:</span>{' '}
          <code>{'{{nama}}'}</code>, <code>{'{{kode_pelanggan}}'}</code>,{' '}
          <code>{'{{no_invoice}}'}</code>, <code>{'{{periode}}'}</code>,{' '}
          <code>{'{{nominal}}'}</code>, <code>{'{{jatuh_tempo}}'}</code>,{' '}
          <code>{'{{link_bayar}}'}</code>, <code>{'{{waktu_bayar}}'}</code>,{' '}
          <code>{'{{metode_bayar}}'}</code>
        </div>

        {/* Editor 4 Template Pesan */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">1. Template Reminder H-3</label>
            <textarea
              rows={5}
              value={config.tpl_reminder_h3}
              onChange={(e) => setConfig({ ...config, tpl_reminder_h3: e.target.value })}
              className="field font-mono text-xs leading-relaxed"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              2. Template Hari Jatuh Tempo (H-0)
            </label>
            <textarea
              rows={5}
              value={config.tpl_reminder_due}
              onChange={(e) => setConfig({ ...config, tpl_reminder_due: e.target.value })}
              className="field font-mono text-xs leading-relaxed"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              3. Template Bukti Pembayaran Lunas
            </label>
            <textarea
              rows={5}
              value={config.tpl_payment_paid}
              onChange={(e) => setConfig({ ...config, tpl_payment_paid: e.target.value })}
              className="field font-mono text-xs leading-relaxed"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              4. Template Peringatan Isolir / Auto-Suspend
            </label>
            <textarea
              rows={5}
              value={config.tpl_isolated}
              onChange={(e) => setConfig({ ...config, tpl_isolated: e.target.value })}
              className="field font-mono text-xs leading-relaxed"
            />
          </div>
        </div>

        {can('billing:write') && (
          <div className="flex justify-end pt-2 border-t border-ink-100 dark:border-ink-700/80">
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan & Template'}
            </button>
          </div>
        )}
      </form>

      {/* Panel Uji Kirim Pesan Manual */}
      {can('billing:write') && (
        <form onSubmit={(e) => void handleSendTest(e)} className="surface p-5 space-y-3.5">
          <div>
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Uji Koneksi WhatsApp Gateway
            </h3>
            <p className="text-[11px] text-ink-400 mt-0.5">
              Pastikan pengaturan API sudah disimpan terlebih dahulu sebelum mengirim pesan tes
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Nomor WA tujuan (0812xxx)"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              className="field"
            />
            <input
              type="text"
              required
              placeholder="Isi pesan uji coba..."
              value={testMsg}
              onChange={(e) => setTestMsg(e.target.value)}
              className="field sm:col-span-2"
            />
            <button type="submit" disabled={testing} className="btn-secondary">
              {testing ? 'Mengirim...' : 'Kirim Pesan Tes'}
            </button>
          </div>
        </form>
      )}

      {/* Tabel Riwayat Outbox WhatsApp */}
      <div className="surface overflow-hidden">
        <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Riwayat Pengiriman WhatsApp (Outbox Log)
            </h3>
            <p className="text-[11px] text-ink-400 mt-0.5">
              Catatan otomatis pengingat tagihan, bukti lunas, dan notifikasi isolir
            </p>
          </div>
          <span className="counter-pill">{logs.length} pesan</span>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Waktu Kirim</th>
                <th className="py-3.5 px-4 font-medium">Pelanggan / Nomor WA</th>
                <th className="py-3.5 px-4 font-medium">Kategori</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
                <th className="py-3.5 px-4 font-medium">Isi Pesan</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-ink-400">
                    Belum ada riwayat pengiriman pesan WhatsApp.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3.5 px-4 text-[11px] tabular-nums text-ink-500 whitespace-nowrap">
                      {new Date(log.sent_at).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-xs text-ink-800 dark:text-ink-100">
                        {log.recipient_name}
                      </div>
                      <div className="text-[11px] font-mono text-ink-400">
                        {log.recipient_phone}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">{formatEventBadge(log.event_type)}</td>
                    <td className="py-3.5 px-4">
                      {log.status === 'sent' ? (
                        <span className="badge-success">TERKIRIM</span>
                      ) : (
                        <span className="badge-danger" title={log.provider_response ?? undefined}>
                          GAGAL
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-ink-600 dark:text-ink-300 max-w-md">
                      <div className="line-clamp-2 whitespace-pre-line">{log.message_body}</div>
                      {log.status !== 'sent' && log.provider_response && (
                        <div className="text-[11px] text-accent-600 mt-1">
                          Error: {log.provider_response}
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
    </div>
  );
}