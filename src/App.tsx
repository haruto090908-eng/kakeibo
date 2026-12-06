import type React from 'react';
import { AppProvider, useApp, type TabId } from './state';
import { InputTab } from './tabs/InputTab';
import { CalendarTab } from './tabs/CalendarTab';
import { PaymentsTab } from './tabs/PaymentsTab';
import { GraphTab } from './tabs/GraphTab';
import { SettingsTab } from './tabs/SettingsTab';
import { IconCal, IconCard, IconChart, IconGear, IconPen } from './components/Icons';
import { Sheet } from './components/Sheet';
import { TxForm } from './components/TxForm';
import { useAttendance } from './useAttendance';
import { useEffect } from 'react';
import { applyGlass, applyTheme } from './lib/themes';

const TABS: { id: TabId; label: string; icon: () => React.JSX.Element }[] = [
  { id: 'input', label: '入力', icon: IconPen },
  { id: 'calendar', label: 'カレンダー', icon: IconCal },
  { id: 'payments', label: '支払い', icon: IconCard },
  { id: 'graph', label: 'グラフ', icon: IconChart },
  { id: 'settings', label: '設定', icon: IconGear },
];

function Shell() {
  const { tab, setTab, toastMsg, editTx, openEdit, data } = useApp();
  useAttendance(true);
  useEffect(() => applyTheme(data.theme), [data.theme]);
  useEffect(() => applyGlass(data.glass), [data.glass]);
  const idx = TABS.findIndex((t) => t.id === tab);
  return (
    <div className="app">
      <div className="backdrop" aria-hidden><i className="b1" /><i className="b2" /><i className="b3" /></div>
      <div className="top-blend" aria-hidden />
      <main>
        {tab === 'input' && <InputTab />}
        {tab === 'calendar' && <CalendarTab />}
        {tab === 'payments' && <PaymentsTab />}
        {tab === 'graph' && <GraphTab />}
        {tab === 'settings' && <SettingsTab />}
      </main>
      <nav className="tabbar glass" style={{ ['--i' as string]: idx, ['--n' as string]: TABS.length }}>
        <span className="tab-thumb" />
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <t.icon /><span>{t.label}</span>
          </button>
        ))}
      </nav>
      {toastMsg && <div className="toast glass" role="status">{toastMsg}</div>}
      <Sheet open={!!editTx} onClose={() => openEdit(null)} title="記録を編集">
        {editTx && <TxForm key={editTx.id} initial={editTx} onDone={() => openEdit(null)} />}
      </Sheet>
    </div>
  );
}

export default function App() {
  return <AppProvider><Shell /></AppProvider>;
}
