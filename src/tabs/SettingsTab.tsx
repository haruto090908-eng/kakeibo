import { useRef, useState } from 'react';
import { useApp } from '../state';
import { useAttendance } from '../useAttendance';
import type { AppData, Card, Category, Job, TxType } from '../lib/types';
import { addTakashimaya, CARD_COLORS, CAT_COLORS, defaultData, isAppData, migrateSalary, uid } from '../lib/store';
import { payDateFor } from '../lib/billing';
import { fmtMDW, today, clampDay, parse, ymd } from '../lib/dates';
import { Sheet } from '../components/Sheet';
import { IconChevron } from '../components/Icons';
import { GLASS_DEFAULT, GLASS_PRESETS, THEMES, themeById } from '../lib/themes';

const dayOptions = (withEnd: boolean) => Array.from({ length: withEnd ? 31 : 31 }, (_, i) => i + 1).map((d) => (
  <option key={d} value={d}>{withEnd && d === 31 ? '月末' : `${d}日`}</option>
));
const offsetLabel = (n: number) => (n === 0 ? '当月' : n === 1 ? '翌月' : '翌々月');
const closeLabel = (d: number) => (d >= 31 ? '月末' : `${d}日`);

export function SettingsTab() {
  const { data, setData, toast, saveOk } = useApp();
  const [card, setCard] = useState<Card | null>(null);
  const [cat, setCat] = useState<Category | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [job, setJob] = useState<Job | null>(null);

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kakeibo-backup-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const importData = async (f: File) => {
    try {
      const d = JSON.parse(await f.text());
      if (d && d.kakeiboImport === 1 && Array.isArray(d.transactions)) {
        const incoming = d.transactions as AppData['transactions'];
        const have = new Set(data.transactions.map((t) => t.id));
        const add = incoming.filter((t) => t && typeof t.id === 'string' && typeof t.amount === 'number' && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && !have.has(t.id));
        if (!add.length) { toast('新しく追加する記録はありませんでした'); return; }
        if (!confirm(`${f.name} から記録${add.length}件を追加しますか？（今のデータは残ります）`)) return;
        // old files may carry ステム/カフェ pay as income records: migrateSalary turns them into salary entries
        setData((cur) => migrateSalary({ ...cur, salaryV3: false, transactions: [...cur.transactions, ...add.map((t) => ({ ...t, createdAt: t.createdAt ?? Date.now() }))] }));
        toast(`${add.length}件を追加しました`);
        return;
      }
      if (!isAppData(d)) throw new Error('bad');
      if (!confirm(`バックアップ（記録${d.transactions.length}件）で、今のデータを置き換えますか？`)) return;
      setData(() => migrateSalary({ ...defaultData(), ...addTakashimaya(d), salaryV3: d.salaryV3, jobs: d.jobs ?? [], salaries: d.salaries ?? {}, shopifyDays: d.shopifyDays ?? [] })); toast('バックアップから復元しました');
    } catch { toast('このファイルは読み込めませんでした'); }
  };

  return (
    <div className="page">
      <div className="content settings no-bar">
        <h1 className="page-title">設定</h1>
        {!saveOk && <p className="warn glass">この端末に保存できませんでした。プライベートブラウズを使っていないか確認してください。</p>}

        <h2 className="section-title">テーマカラー</h2>
        <div className="theme-grid glass">
          {THEMES.map((t) => (
            <button key={t.id} className={`theme-swatch ${themeById(data.theme).id === t.id ? 'on' : ''}`} onClick={() => setData((d) => ({ ...d, theme: t.id, themeChosen: true }))} aria-pressed={themeById(data.theme).id === t.id}>
              <span className="theme-chip" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${t.b1} 45%, #fff), #fff 55%, color-mix(in srgb, ${t.b2} 45%, #fff))` }}><i style={{ background: t.cta }} /></span>
              <small>{t.name}</small>
            </button>
          ))}
        </div>

        <GlassSection />

        <AttendanceSection />

        <h2 className="section-title">バイトの締め日・振込日</h2>
        <div className="group glass">
          {data.jobs.map((jb) => (
            <button key={jb.id} className="row" onClick={() => setJob(jb)}>
              <span className="row-label"><i className="dot" style={{ background: jb.color }} />{jb.name}</span>
              <span className="row-value">{closeLabel(jb.closingDay)}締め・{offsetLabel(jb.payMonthOffset)}{closeLabel(jb.payDay)}振込</span>
              <IconChevron />
            </button>
          ))}
          <button className="row add" onClick={() => setJob({ id: '', name: '', color: CARD_COLORS[(data.jobs.length + 3) % CARD_COLORS.length], closingDay: 31, payDay: 25, payMonthOffset: 1 })}>＋ バイトを追加</button>
        </div>
        <p className="hint">給料は 入力 → 収入 で、バイトと振込日を選んで「見込み」と「実績」を入れます。振り込まれる月の収入になります。Shopifyの見込みは勤務ノートから自動で計算します。</p>

        <h2 className="section-title">クレジットカード</h2>
        <div className="group glass">
          {data.cards.map((c) => (
            <button key={c.id} className="row" onClick={() => setCard(c)}>
              <span className="row-label"><i className="dot" style={{ background: c.color }} />{c.name}</span>
              <span className="row-value">{closeLabel(c.closingDay)}締め・{offsetLabel(c.payMonthOffset)}{closeLabel(c.payDay)}払い</span>
              <IconChevron />
            </button>
          ))}
          <button className="row add" onClick={() => setCard({ id: '', name: '', color: CARD_COLORS[data.cards.length % CARD_COLORS.length], closingDay: 31, payDay: 27, payMonthOffset: 1 })}>＋ カードを追加</button>
        </div>
        <p className="hint">支払日が土日祝でも、決めた日付のまま表示します。</p>

        <h2 className="section-title">カテゴリー</h2>
        {(['expense', 'income'] as TxType[]).map((type) => (
          <div key={type} className="group glass">
            <span className="group-title">{type === 'expense' ? '支出' : '収入'}</span>
            {data.categories.filter((c) => c.type === type).map((c) => (
              <button key={c.id} className="row" onClick={() => setCat(c)}>
                <span className="row-label"><i className="dot" style={{ background: c.color }} />{c.name}</span>
                <span className="row-value">{data.transactions.filter((t) => t.categoryId === c.id).length}件</span>
                <IconChevron />
              </button>
            ))}
            <button className="row add" onClick={() => setCat({ id: '', name: '', type, color: CAT_COLORS[data.categories.length % CAT_COLORS.length] })}>＋ カテゴリーを追加</button>
          </div>
        ))}

        <h2 className="section-title">バックアップ</h2>
        <div className="group glass">
          <button className="row" onClick={exportData}><span className="row-label">バックアップを書き出す</span><span className="row-value">JSON</span></button>
          <button className="row" onClick={() => fileRef.current?.click()}><span className="row-label">ファイルから取り込む</span><span className="row-value">追加・復元</span></button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importData(f); e.target.value = ''; }} />
        </div>
        <p className="hint">データはこの端末のブラウザだけに保存されます。ホーム画面に追加して使い、ときどき書き出しておくと安心です。取り込むファイルが明細（追加用）なら今の記録に追加し、バックアップなら置き換えます。</p>
      </div>

      {card && <CardEditor card={card} onClose={() => setCard(null)} />}
      {cat && <CategoryEditor cat={cat} onClose={() => setCat(null)} />}
      {job && <JobEditor job={job} onClose={() => setJob(null)} />}
    </div>
  );
}

function AttendanceSection() {
  const { data, setData } = useApp();
  const { configured, email, busy, sync, login, logout } = useAttendance();
  const [mail, setMail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [adv, setAdv] = useState(false);
  const a = data.attendance;
  const attCount = data.shopifyDays.length;

  return (
    <>
      <h2 className="section-title">勤務ノートとの連携</h2>
      <div className="group glass pad">
        {!configured ? <p className="hint">接続先が未設定です。下の「接続先」から設定してください。</p> : email ? (
          <>
            <p className="status-line"><i className="dot ok" />{email} で連携中</p>
            <p className="hint">最終取り込み：{a.lastSync ? new Date(a.lastSync).toLocaleString('ja-JP') : 'まだ'}・登録済み {attCount}日分{a.lastError ? `・エラー：${a.lastError}` : ''}</p>
            <div className="btn-row">
              <button className="primary-btn small" disabled={busy} onClick={() => sync()}>{busy ? '取り込み中…' : '今すぐ取り込む'}</button>
              <button className="glass-btn" onClick={logout}>ログアウト</button>
            </div>
          </>
        ) : (
          <form className="login" onSubmit={async (e) => { e.preventDefault(); setErr(null); const r = await login(mail, pw); if (r) setErr(r); else setPw(''); }}>
            <p className="hint">勤務ノートと同じアカウントでログインすると、勤務した日ごとのShopifyの給料が取り込まれ、給料日の見込みとして収入に入ります。勤務ノートのデータは読み取るだけです。</p>
            <input type="email" autoComplete="username" placeholder="メールアドレス" value={mail} onChange={(e) => setMail(e.target.value)} required />
            <input type="password" autoComplete="current-password" placeholder="パスワード" value={pw} onChange={(e) => setPw(e.target.value)} required />
            {err && <p className="err">{err}</p>}
            <button className="primary-btn small" disabled={busy}>ログイン</button>
          </form>
        )}
        <button className="link-btn" onClick={() => setAdv((v) => !v)}>接続先 {adv ? '▲' : '▼'}</button>
        {adv && (
          <div className="login">
            <input placeholder="Supabase Project URL" value={a.url} onChange={(e) => setData((d) => ({ ...d, attendance: { ...d.attendance, url: e.target.value.trim() } }))} />
            <input placeholder="公開用キー（anon key）" value={a.anonKey} onChange={(e) => setData((d) => ({ ...d, attendance: { ...d.attendance, anonKey: e.target.value.trim() } }))} />
            <p className="hint">勤務ノートの .env.local と同じ値です。</p>
          </div>
        )}
      </div>
    </>
  );
}

/** Re-key typed bills from today on when the card's pay day changes (same month, new day). */
function moveBills(inputs: AppData['billInputs'], c: Card): AppData['billInputs'] {
  return inputs && Object.fromEntries(Object.entries(inputs).map(([k, v]) => {
    const [id, date] = k.split('|');
    if (id !== c.id || date < today()) return [k, v];
    const { y, m } = parse(date);
    return [`${id}|${ymd(y, m, clampDay(y, m, c.payDay))}`, v];
  }));
}

function CardEditor({ card, onClose }: { card: Card; onClose: () => void }) {
  const { data, setData, toast } = useApp();
  const [c, setC] = useState(card);
  const isNew = !card.id;
  const used = data.transactions.filter((t) => t.method === card.id).length;
  const sample = payDateFor(c, today());
  const saveCard = () => {
    if (!c.name.trim()) return;
    setData((d) => ({ ...d, billInputs: isNew ? d.billInputs : moveBills(d.billInputs, c), cards: isNew ? [...d.cards, { ...c, id: uid(), name: c.name.trim() }] : d.cards.map((x) => (x.id === c.id ? { ...c, name: c.name.trim() } : x)) }));
    onClose();
  };
  const remove = () => {
    if (!confirm(used ? `このカードの支出${used}件は「現金」に変わります。削除しますか？` : 'このカードを削除しますか？')) return;
    setData((d) => ({ ...d, cards: d.cards.filter((x) => x.id !== card.id), transactions: d.transactions.map((t) => (t.method === card.id ? { ...t, method: 'cash' } : t)) }));
    toast('カードを削除しました'); onClose();
  };
  return (
    <Sheet open onClose={onClose} title={isNew ? 'カードを追加' : 'カードを編集'} actions={<button className="glass-btn" disabled={!c.name.trim()} onClick={saveCard}>保存</button>}>
      <div className="group glass">
        <label className="row"><span className="row-label">名前</span><input className="row-input" placeholder="〇〇カード" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></label>
        <label className="row"><span className="row-label">締め日</span><select className="row-input" value={c.closingDay} onChange={(e) => setC({ ...c, closingDay: +e.target.value })}>{dayOptions(true)}</select></label>
        <label className="row"><span className="row-label">支払日</span>
          <span className="row-pair">
            <select className="row-input" value={c.payMonthOffset} onChange={(e) => setC({ ...c, payMonthOffset: +e.target.value })}>{[0, 1, 2].map((n) => <option key={n} value={n}>{offsetLabel(n)}</option>)}</select>
            <select className="row-input" value={c.payDay} onChange={(e) => setC({ ...c, payDay: +e.target.value })}>{dayOptions(true)}</select>
          </span></label>
      </div>
      <div className="swatches">{CARD_COLORS.map((col) => <button key={col} aria-label={col} className={c.color === col ? 'on' : ''} style={{ background: col }} onClick={() => setC({ ...c, color: col })} />)}</div>
      <p className="hint">例：今日使うと {fmtMDW(sample)} に引き落とし</p>
      {!isNew && <button className="danger-btn" onClick={remove}>このカードを削除</button>}
    </Sheet>
  );
}

function CategoryEditor({ cat, onClose }: { cat: Category; onClose: () => void }) {
  const { data, setData, toast } = useApp();
  const [c, setC] = useState(cat);
  const isNew = !cat.id;
  const used = data.transactions.filter((t) => t.categoryId === cat.id).length;
  const fixed = ['kyuryo', 'kyuryo-adj'].includes(cat.id);
  const fallback = data.categories.find((x) => x.type === cat.type && x.id !== cat.id && !['kyuryo', 'kyuryo-adj'].includes(x.id));
  const saveCat = () => {
    if (!c.name.trim()) return;
    setData((d) => ({ ...d, categories: isNew ? [...d.categories, { ...c, id: uid(), name: c.name.trim() }] : d.categories.map((x) => (x.id === c.id ? { ...c, name: c.name.trim() } : x)) }));
    onClose();
  };
  const remove = () => {
    if (!fallback) return;
    if (!confirm(used ? `このカテゴリーの記録${used}件は「${fallback.name}」に移ります。削除しますか？` : 'このカテゴリーを削除しますか？')) return;
    setData((d) => ({ ...d, categories: d.categories.filter((x) => x.id !== cat.id), transactions: d.transactions.map((t) => (t.categoryId === cat.id ? { ...t, categoryId: fallback.id } : t)) }));
    toast('カテゴリーを削除しました'); onClose();
  };
  return (
    <Sheet open onClose={onClose} title={isNew ? 'カテゴリーを追加' : 'カテゴリーを編集'} actions={<button className="glass-btn" disabled={!c.name.trim()} onClick={saveCat}>保存</button>}>
      <div className="group glass">
        <label className="row"><span className="row-label">名前</span><input className="row-input" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} autoFocus={isNew} /></label>
      </div>
      <div className="swatches">{CAT_COLORS.map((col) => <button key={col} aria-label={col} className={c.color === col ? 'on' : ''} style={{ background: col }} onClick={() => setC({ ...c, color: col })} />)}</div>
      {!isNew && !fixed && fallback && <button className="danger-btn" onClick={remove}>このカテゴリーを削除</button>}
      {fixed && <p className="hint">勤務ノートの給料で使うため削除できません（名前と色は変えられます）。</p>}
    </Sheet>
  );
}

function JobEditor({ job, onClose }: { job: Job; onClose: () => void }) {
  const { data, setData, toast } = useApp();
  const [j, setJ] = useState(job);
  const isNew = !job.id;
  const used = Object.keys(data.salaries).filter((k) => k.startsWith(job.id + '|')).length;
  const saveJob = () => {
    if (!j.name.trim()) return;
    setData((d) => ({ ...d, jobs: isNew ? [...d.jobs, { ...j, id: uid(), name: j.name.trim() }] : d.jobs.map((x) => (x.id === j.id ? { ...j, name: j.name.trim() } : x)) }));
    onClose();
  };
  const remove = () => {
    if (!confirm(used ? `このバイトの給料の記録${used}件も消えます。削除しますか？` : 'このバイトを削除しますか？')) return;
    setData((d) => ({ ...d, jobs: d.jobs.filter((x) => x.id !== job.id), salaries: Object.fromEntries(Object.entries(d.salaries).filter(([k]) => !k.startsWith(job.id + '|'))) }));
    toast('削除しました'); onClose();
  };
  return (
    <Sheet open onClose={onClose} title={isNew ? 'バイトを追加' : 'バイトを編集'} actions={<button className="glass-btn" disabled={!j.name.trim()} onClick={saveJob}>保存</button>}>
      <div className="group glass">
        <label className="row"><span className="row-label">名前</span><input className="row-input" value={j.name} onChange={(e) => setJ({ ...j, name: e.target.value })} autoFocus={isNew} /></label>
        <label className="row"><span className="row-label">締め日</span><select className="row-input" value={j.closingDay} onChange={(e) => setJ({ ...j, closingDay: +e.target.value })}>{dayOptions(true)}</select></label>
        <label className="row"><span className="row-label">振込日</span>
          <span className="row-pair">
            <select className="row-input" value={j.payMonthOffset} onChange={(e) => setJ({ ...j, payMonthOffset: +e.target.value })}>{[0, 1, 2].map((n) => <option key={n} value={n}>{offsetLabel(n)}</option>)}</select>
            <select className="row-input" value={j.payDay} onChange={(e) => setJ({ ...j, payDay: +e.target.value })}>{dayOptions(true)}</select>
          </span></label>
      </div>
      <div className="swatches">{CARD_COLORS.map((col) => <button key={col} aria-label={col} className={j.color === col ? 'on' : ''} style={{ background: col }} onClick={() => setJ({ ...j, color: col })} />)}</div>
      {j.auto && <p className="hint">勤務ノートの勤務から見込みを自動で計算するバイトです。</p>}
      {!isNew && !j.auto && <button className="danger-btn" onClick={remove}>このバイトを削除</button>}
    </Sheet>
  );
}

function GlassSection() {
  const { data, setData } = useApp();
  const g = { ...GLASS_DEFAULT, ...data.glass };
  const set = (patch: Partial<typeof g>) => setData((d) => ({ ...d, glass: { ...GLASS_DEFAULT, ...d.glass, ...patch } }));
  const rows: { key: keyof typeof g; label: string; min: number; max: number; step: number; show: (v: number) => string }[] = [
    { key: 'opacity', label: '不透明度', min: 0.1, max: 0.95, step: 0.01, show: (v) => `${Math.round(v * 100)}%` },
    { key: 'blur', label: 'ぼかし', min: 0, max: 48, step: 1, show: (v) => `${v}` },
    { key: 'shine', label: '光沢', min: 0, max: 1.6, step: 0.05, show: (v) => `${Math.round(v * 100)}%` },
    { key: 'wash', label: '背景の色', min: 0, max: 2, step: 0.05, show: (v) => `${Math.round(v * 100)}%` },
  ];
  const same = (a: typeof g, b: typeof g) => (Object.keys(a) as (keyof typeof g)[]).every((k) => Math.abs(a[k] - b[k]) < 1e-6);
  return (
    <>
      <h2 className="section-title">リキッドグラス</h2>
      <div className="glass glass-tune">
        <div className="tune-presets">
          {GLASS_PRESETS.map((p) => (
            <button key={p.name} className={`chip ${same(g, p.g) ? 'on' : ''}`} onClick={() => set(p.g)}>{p.name}</button>
          ))}
        </div>
        {rows.map((r) => (
          <label key={r.key} className="tune-row">
            <span>{r.label}</span>
            <input type="range" min={r.min} max={r.max} step={r.step} value={g[r.key]} onChange={(e) => set({ [r.key]: Number(e.target.value) })} />
            <output>{r.show(g[r.key])}</output>
          </label>
        ))}
      </div>
      <p className="hint">動かすとすぐ、この画面のカードにも反映されます。「不透明度」を下げると背景が透け、「ぼかし」を上げるとすりガラスのようになります。</p>
    </>
  );
}
