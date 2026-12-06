import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppData, Transaction } from './lib/types';
import { load, save, uid } from './lib/store';
import { buildBills, type Bill } from './lib/billing';
import { buildDeposits, type Deposit } from './lib/salary';
import { today } from './lib/dates';

type Ctx = {
  data: AppData;
  setData: (fn: (d: AppData) => AppData) => void;
  bills: Bill[];
  deposits: Deposit[];
  todayStr: string;
  upsertTx: (t: Omit<Transaction, 'id' | 'createdAt'> & { id?: string }) => Transaction;
  deleteTx: (id: string) => void;
  toast: (msg: string) => void;
  toastMsg: string | null;
  saveOk: boolean;
  editTx: Transaction | null;
  openEdit: (t: Transaction | null) => void;
  billFocus: string | null;              // `${cardId}|${payDate}` to open on the payments tab
  focusBill: (key: string | null) => void;
  tab: TabId;
  setTab: (t: TabId) => void;
};

export type TabId = 'input' | 'calendar' | 'payments' | 'graph' | 'settings';
const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setDataRaw] = useState<AppData>(load);
  const [saveOk, setSaveOk] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [editTx, setEditTx] = useState<Transaction | null>(null);
  const [billFocus, setBillFocus] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>(() => {
    try { return (localStorage.getItem('kakeibo:tab') as TabId) || 'input'; } catch { return 'input'; }
  });
  const timer = useRef<number>(0);
  const [todayStr, setToday] = useState(today);

  useEffect(() => { setSaveOk(save(data)); }, [data]);
  useEffect(() => { try { localStorage.setItem('kakeibo:tab', tab); } catch { /* ignore */ } }, [tab]);
  useEffect(() => {
    const f = () => setToday(today());
    document.addEventListener('visibilitychange', f);
    const i = window.setInterval(f, 60000);
    return () => { document.removeEventListener('visibilitychange', f); clearInterval(i); };
  }, []);

  const setData = useCallback((fn: (d: AppData) => AppData) => setDataRaw(fn), []);
  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const upsertTx: Ctx['upsertTx'] = useCallback((t) => {
    const full: Transaction = { createdAt: Date.now(), ...t, id: t.id ?? uid() } as Transaction;
    setDataRaw((d) => {
      const i = d.transactions.findIndex((x) => x.id === full.id);
      const txs = [...d.transactions];
      if (i >= 0) txs[i] = { ...txs[i], ...full, createdAt: txs[i].createdAt }; else txs.push(full);
      return { ...d, transactions: txs };
    });
    return full;
  }, []);
  const deleteTx = useCallback((id: string) => setDataRaw((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== id) })), []);

  const bills = useMemo(() => buildBills(data.cards, data.transactions, todayStr), [data.cards, data.transactions, todayStr]);
  const deposits = useMemo(() => buildDeposits(data.jobs, data.salaries, data.shopifyDays), [data.jobs, data.salaries, data.shopifyDays]);

  const value: Ctx = { data, setData, bills, deposits, todayStr, upsertTx, deleteTx, toast, toastMsg, saveOk, editTx, openEdit: setEditTx, billFocus, focusBill: setBillFocus, tab, setTab };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('AppProvider missing');
  return c;
}
