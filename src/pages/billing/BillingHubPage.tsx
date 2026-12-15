import { useEffect, useState } from 'react';
import { InvoicesPage } from './InvoicesPage';
import { PaymentsPage } from './PaymentsPage';

export function BillingHubPage({
  initialTab = 'invoices',
}: {
  initialTab?: 'invoices' | 'payments';
}) {
  const [tab, setTab] = useState<'invoices' | 'payments'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="space-y-5">
      <div className="flex border-b border-ink-200 dark:border-ink-700 gap-6 text-xs font-medium overflow-x-auto">
        <button
          type="button"
          onClick={() => setTab('invoices')}
          className={`pb-3 transition whitespace-nowrap ${
            tab === 'invoices' ? 'tab-active' : 'tab-idle'
          }`}
        >
          Daftar Tagihan
        </button>
        <button
          type="button"
          onClick={() => setTab('payments')}
          className={`pb-3 transition whitespace-nowrap ${
            tab === 'payments' ? 'tab-active' : 'tab-idle'
          }`}
        >
          Riwayat Pembayaran
        </button>
      </div>

      {tab === 'invoices' ? <InvoicesPage /> : <PaymentsPage />}
    </div>
  );
}