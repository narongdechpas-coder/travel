import { useEffect, useRef, useState } from 'react';
import { AI, BAHT_PER_USD } from '../config.js';
import { SAY } from '../lib/aiErrors.js';
import { spotsOf } from '../lib/checklist.js';
import { skipItem } from '../lib/plan.js';
import { loadChecks, saveChecks } from '../lib/storage.js';
import { fullDate, shortDate } from '../lib/time.js';

const STATUS = { closed: 'ปิดวันที่จะไป', changed: 'มีอะไรเปลี่ยน', unknown: 'ยังยืนยันไม่ได้', ok: 'ตรงกับในแอป' };
const STOP = ['nokey', 'key', 'quota', 'store', 'nosearch']; // เจอแล้วแห่งอื่นก็ไม่ผ่านเหมือนกัน

// เช็กข้อมูลล่าสุดก่อนไป ทีละแห่ง ได้ผลแล้วแสดงเลย
export default function Check({ plan, dest, change, today }) {
  const [checks, setChecks] = useState(loadChecks), [busy, setBusy] = useState(null), [error, setError] = useState(''); // busy = { done, all }
  const alive = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const spots = spotsOf(plan, dest, today), known = spots.filter(s => checks[s.key]), left = spots.filter(s => !checks[s.key]);
  if (!spots.length) return null;

  const run = async list => {
    if (busy) return;
    setError(''); setBusy({ done: 0, all: list.length });
    const queue = [...list], failed = [];
    let stop = '', got = Object.fromEntries(Object.entries(loadChecks()).filter(([k]) => spots.some(s => s.key === k))); // ผลของแผนอื่นไม่เก็บ
    const worker = async () => {
      for (let s; !stop && alive.current && (s = queue.shift());) {
        try {
          const res = await fetch('/api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ destId: dest.id, kind: s.kind, index: s.index, dates: s.dates }) });
          if (res.status === 401) { stop = 'login'; dispatchEvent(new Event('need-login')); return; }
          const data = await res.json().catch(() => ({}));
          if (res.ok) { got = { ...got, [s.key]: { ...data, at: today } }; saveChecks(got); if (alive.current) setChecks(got); }
          else if (STOP.includes(data.error)) stop = data.error;
          else failed.push(s.name);
        } catch { failed.push(s.name); }
        if (alive.current) setBusy(b => ({ ...b, done: b.done + 1 }));
      }
    };
    await Promise.all(Array.from({ length: AI.check.parallel }, worker));
    if (!alive.current) return;
    setBusy(null);
    if (stop) setError(SAY[stop] ?? '');
    else if (failed.length) setError(`เช็กไม่ได้ ${failed.length} แห่ง: ${failed.join(', ')} กดเช็กอีกครั้งได้`);
  };
  const usd = known.reduce((sum, s) => sum + (checks[s.key].usd ?? 0), 0);
  const show = Object.keys(STATUS).flatMap(k => known.filter(s => checks[s.key].status === k));
  return (
    <section className="check-now">
      <h2>เช็กข้อมูลล่าสุดก่อนไป</h2>
      <p className="note">AI ค้นเว็บว่าที่เที่ยวและร้านในแผน {spots.length} แห่งยังเปิดวันที่จะไปไหม กดตอนใกล้ไปราว 1 สัปดาห์ ประมาณการแห่งละ 2 ถึง 4 บาท</p>
      <button className="go" disabled={!!busy} onClick={() => run(left.length ? left : spots)}>
        {busy ? `เช็กแล้ว ${busy.done} จาก ${busy.all} แห่ง` : left.length && known.length ? `เช็กที่เหลือ ${left.length} แห่ง` : known.length ? `เช็กใหม่ทั้ง ${spots.length} แห่ง` : `เช็ก ${spots.length} แห่ง`}</button>
      {busy && <p className="note" role="status">ใช้เวลาแห่งละไม่เกิน 1 นาที เปิดหน้านี้ค้างไว้</p>}
      {error && <p className="err" role="alert">{error}</p>}
      {show.map(s => {
        const c = checks[s.key];
        return (
          <article className={`found ${c.status}`} key={s.key}>
            <h3>{s.name}</h3>
            <p><b>{STATUS[c.status]}</b> <small>ไป {s.dates.map(shortDate).join(', ')}</small></p>
            <p>{c.summary}</p>
            {c.sources.length > 0 && <p className="note">ที่มา {c.sources.map((x, i) => <span key={x.url}>{i > 0 && ', '}<a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a>{x.age && ` (${x.age})`}</span>)}</p>}
            {c.status === 'closed' && s.kind === 'place' && <button onClick={() => change(skipItem(plan, s.index), `ข้าม${s.name}แล้ว`)}>ข้ามที่นี่</button>}
          </article>);
      })}
      {known.length > 0 && <p className="note">AI ค้นเมื่อ {fullDate(checks[known[0].key].at)} อาจพลาดได้ ที่ที่ตั้งใจไปจริงให้โทรเช็ก เวลาในแผนยังคิดจากข้อมูลเดิมในแอป{usd > 0 && ` ใช้ไปราว ${(usd * BAHT_PER_USD).toFixed(1)} บาท`}</p>}
    </section>
  );
}
