import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Session } from './payroll';

let client: SupabaseClient | null = null;
let clientKey = '';

export function getClient(url: string, key: string): SupabaseClient | null {
  if (!url || !key) return null;
  if (!client || clientKey !== url + key) {
    client = createClient(url, key, { auth: { storageKey: 'kakeibo-attendance-auth', persistSession: true, autoRefreshToken: true } });
    clientKey = url + key;
  }
  return client;
}

/** Read-only: fetch the owner's work sessions from 勤務ノート. */
export async function fetchSessions(c: SupabaseClient): Promise<Session[]> {
  const rows: Session[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await c.from('sessions').select('id,started_at,ended_at,deleted').eq('deleted', false).order('started_at').range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as Session[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}
