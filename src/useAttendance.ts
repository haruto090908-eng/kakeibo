import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from './state';
import { fetchSessions, getClient } from './lib/attendance';
import { payrollDays } from './lib/payroll';
import { mergeAttendance } from './lib/sync';

/** Login state and import of 勤務ノート pay. Runs once automatically when the app opens. */
export function useAttendance(auto = false) {
  const { data, setData, toast } = useApp();
  const { url, anonKey } = data.attendance;
  const client = getClient(url, anonKey);
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ran = useRef(false);
  const latest = useRef(data);
  latest.current = data;

  useEffect(() => {
    if (!client) { setEmail(null); return; }
    client.auth.getSession().then(({ data: s }) => setEmail(s.session?.user.email ?? null));
    const { data: sub } = client.auth.onAuthStateChange((_e, s) => setEmail(s?.user.email ?? null));
    return () => sub.subscription.unsubscribe();
  }, [client]);

  const sync = useCallback(async (quiet = false) => {
    if (!client) return;
    setBusy(true);
    try {
      const rows = await fetchSessions(client);
      const days = payrollDays(rows);
      const r = mergeAttendance(latest.current.transactions, days, latest.current.payroll.categoryId);
      setData((d) => ({ ...d, transactions: mergeAttendance(d.transactions, days, d.payroll.categoryId).txs, attendance: { ...d.attendance, lastSync: Date.now(), lastError: undefined } }));
      if (!quiet) toast(`勤務ノートから取り込みました（追加${r.added}・更新${r.updated}・削除${r.removed}）`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setData((d) => ({ ...d, attendance: { ...d.attendance, lastError: msg } }));
      if (!quiet) toast('取り込みに失敗しました');
    } finally { setBusy(false); }
  }, [client, setData, toast]);

  useEffect(() => {
    if (auto && email && !ran.current) { ran.current = true; sync(true); }
  }, [auto, email, sync]);

  const login = async (mail: string, password: string) => {
    if (!client) return '接続先が設定されていません';
    const r = await client.auth.signInWithPassword({ email: mail, password });
    if (r.error) return 'ログインできませんでした。メールアドレスとパスワードを確認してください。';
    await sync();
    return null;
  };
  const logout = async () => { await client?.auth.signOut(); };

  return { configured: !!client, email, busy, sync, login, logout };
}
