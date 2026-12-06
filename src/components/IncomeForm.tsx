import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../state';
import { paydaysAround, salaryKey } from '../lib/salary';
import { fmtMD, fmtMDW, parse, yen } from '../lib/dates';
import { TxForm } from './TxForm';

const num = (s: string) => s.replace(/[^\d]/g, '');

/** Income = salary per job and pay date (estimate / actual), counted in the month it is deposited. */
export function IncomeForm() {
  const { data, setData, deposits, todayStr, toast } = useApp();
  const [jobId, setJobId] = useState<string>(data.jobs[0]?.id ?? 'other');
  const job = data.jobs.find((j) => j.id === jobId);
  const options = useMemo(() => (job ? paydaysAround(job, todayStr, 3, 2) : []), [job, todayStr]);

  // default: a recent pay date still missing its actual amount, else the next one
  const pickDefault = () => {
    if (!job) return '';
    const recent = options.filter((o) => o.payDate <= todayStr).reverse()
      .find((o) => data.salaries[salaryKey(job.id, o.payDate)]?.actual == null && deposits.some((d) => d.job.id === job.id && d.payDate === o.payDate && d.amount > 0));
    return recent?.payDate ?? options.find((o) => o.payDate >= todayStr)?.payDate ?? options[options.length - 1]?.payDate ?? '';
  };
  const [payDate, setPayDate] = useState(pickDefault);
  useEffect(() => { setPayDate(pickDefault()); }, [jobId]); // eslint-disable-line react-hooks/exhaustive-deps

  const chipsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = chipsRef.current, on = row?.querySelector<HTMLElement>('.pay-chip.on');
    if (row && on) row.scrollTo({ left: on.offsetLeft - row.clientWidth / 2 + on.clientWidth / 2, behavior: 'smooth' });
  }, [payDate, jobId]);

  const key = job ? salaryKey(job.id, payDate) : '';
  const rec = data.salaries[key];
  const dep = deposits.find((d) => job && d.job.id === job.id && d.payDate === payDate);
  const opt = options.find((o) => o.payDate === payDate);
  const [est, setEst] = useState('');
  const [act, setAct] = useState('');
  useEffect(() => { setEst(rec?.estimate != null ? String(rec.estimate) : ''); setAct(rec?.actual != null ? String(rec.actual) : ''); }, [key, rec?.estimate, rec?.actual]);

  const save = () => {
    if (!job || !payDate) return;
    const next = { estimate: est ? Number(est) : undefined, actual: act ? Number(act) : undefined };
    setData((d) => {
      const s = { ...d.salaries };
      if (next.estimate == null && next.actual == null) delete s[key]; else s[key] = next;
      return { ...d, salaries: s };
    });
    const amount = next.actual ?? next.estimate ?? (job.auto ? dep?.auto ?? 0 : 0);
    toast(`${parse(payDate).m}月の収入に反映：${job.name} ${yen(amount)}`);
  };

  return (
    <div className="form">
      <div className="group glass methods">
        <span className="group-title">どの収入？</span>
        <div className="chips">
          {data.jobs.map((j) => (
            <button key={j.id} className={`chip ${jobId === j.id ? 'on' : ''}`} onClick={() => setJobId(j.id)}>
              <i className="dot" style={{ background: j.color }} />{j.name}
            </button>
          ))}
          <button className={`chip ${jobId === 'other' ? 'on' : ''}`} onClick={() => setJobId('other')}>その他</button>
        </div>
      </div>

      {!job && <TxForm fixedType="income" />}

      {job && (
        <>
          <div className="group glass methods">
            <span className="group-title">振込日</span>
            <div className="chips scroll" ref={chipsRef}>
              {options.map((o) => {
                const d = deposits.find((x) => x.job.id === job.id && x.payDate === o.payDate);
                return (
                  <button key={o.payDate} className={`chip pay-chip ${payDate === o.payDate ? 'on' : ''}`} onClick={() => setPayDate(o.payDate)}>
                    <b>{fmtMDW(o.payDate)}</b>
                    <small>{d?.confirmed ? '実績あり' : d && d.amount ? '見込み' : '未入力'}</small>
                  </button>
                );
              })}
            </div>
            {opt && <p className="pay-preview">{fmtMD(opt.start)}〜{fmtMD(opt.closing)} の勤務分 → <b>{parse(payDate).m}月の収入</b>に入ります</p>}
          </div>

          <div className="group glass">
            <label className="row">
              <span className="row-label">給料見込み</span>
              <input className="row-input money" inputMode="numeric" placeholder={job.auto && dep?.auto ? dep.auto.toLocaleString('ja-JP') : '0'}
                value={est ? Number(est).toLocaleString('ja-JP') : ''} onChange={(e) => setEst(num(e.target.value))} />
              <span className="unit">円</span>
            </label>
            <label className="row">
              <span className="row-label">給料実績</span>
              <input className="row-input money" inputMode="numeric" placeholder="振り込まれた額"
                value={act ? Number(act).toLocaleString('ja-JP') : ''} onChange={(e) => setAct(num(e.target.value))} />
              <span className="unit">円</span>
            </label>
          </div>
          {job.auto && <p className="hint">見込みを空けておくと、勤務ノートの勤務から自動で計算します（{dep?.autoDays ?? 0}日分・{yen(dep?.auto ?? 0)}）。</p>}
          <p className="hint">実績を入れると、見込みの代わりに実績を収入に使います。</p>

          <button className="primary-btn" style={{ ['--btn' as string]: job.color }} onClick={save}>保存</button>
        </>
      )}
    </div>
  );
}
