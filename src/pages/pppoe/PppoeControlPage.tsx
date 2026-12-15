import { useEffect, useState } from 'react';
import { SuspensionsPage } from './SuspensionsPage';
import { SpeedBoostPage } from './SpeedBoostPage';

export function PppoeControlPage({
  initialTab = 'suspensions',
}: {
  initialTab?: 'suspensions' | 'boost';
}) {
  const [tab, setTab] = useState<'suspensions' | 'boost'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="space-y-5">
      <div className="flex border-b border-ink-200 dark:border-ink-700 gap-6 text-xs font-medium overflow-x-auto">
        <button
          type="button"
          onClick={() => setTab('suspensions')}
          className={`pb-3 transition whitespace-nowrap ${
            tab === 'suspensions' ? 'tab-active' : 'tab-idle'
          }`}
        >
          Isolir & Dispensasi Tempo
        </button>
        <button
          type="button"
          onClick={() => setTab('boost')}
          className={`pb-3 transition whitespace-nowrap ${
            tab === 'boost' ? 'tab-active' : 'tab-idle'
          }`}
        >
          Speed Boost (On-Demand)
        </button>
      </div>

      {tab === 'suspensions' ? <SuspensionsPage /> : <SpeedBoostPage />}
    </div>
  );
}