import { useEffect, useRef, useState } from 'react';
import { AI } from '../config.js';
import { applyMoves, askBody } from '../lib/adjust.js';

const SAY = {
  nokey: 'ยังไม่ได้ใส่ ANTHROPIC_API_KEY ใน Netlify', key: 'Claude ไม่รับ key นี้ ตรวจ ANTHROPIC_API_KEY ใน Netlify',
  quota: `ใช้ AI ครบ ${AI.capUsd} ดอลลาร์ของเดือนนี้แล้ว แก้เองที่ปุ่ม "แก้แผน" ของแต่ละวันได้`, busy: 'Claude มีคนใช้เยอะ รอสักครู่แล้วลองใหม่',
  store: 'ตัวนับเงินใช้ไม่ได้ชั่วคราว จึงยังไม่เรียก AI ลองใหม่อีกครั้ง',
};
const EXAMPLES = ['ขอเดินน้อยลง', 'วันแรกขอสบายๆ'];

// พิมพ์บอกให้ปรับแผน AI เสนอ โค้ดเป็นคนใส่แผน
export default function Adjust({ plan, dest, change }) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [result, setResult] = useState(null);
  const now = useRef(), alive = useRef(false);
  useEffect(() => { now.current = { plan, change }; }); // แผนอาจถูกแก้ระหว่างรอ ให้ใส่ลงแผนล่าสุด
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const submit = async e => {
    e.preventDefault();
    if (busy) return;
    setResult(null);
    if (!text.trim()) return setError('พิมพ์สิ่งที่อยากให้ปรับก่อน');
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/adjust', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(askBody(plan, dest, text.trim())) });
      if (res.status === 401) { dispatchEvent(new Event('need-login')); return; }
      const data = await res.json().catch(() => ({}));
      if (!alive.current) return;
      if (!res.ok) return setError(SAY[data.error] ?? 'AI ตอบไม่ได้ตอนนี้ แผนยังเหมือนเดิม ลองใหม่อีกครั้ง');
      const next = applyMoves(now.current.plan, dest, data.moves);
      if (next.done.length) { now.current.change(next.plan, 'ปรับแผนแล้ว'); setText(''); }
      setResult({ ...next, reply: data.reply });
    } catch { if (alive.current) setError('ต่อเน็ตไม่ได้ แผนยังเหมือนเดิม'); } finally { if (alive.current) setBusy(false); }
  };
  return (
    <form className="adjust" onSubmit={submit}>
      <label>พิมพ์บอกให้ปรับแผน<input type="text" value={text} maxLength={AI.textMax} placeholder={`เช่น ${EXAMPLES[0]}`} aria-invalid={!!error} disabled={busy}
        onChange={e => { setText(e.target.value); setError(''); }} /></label>
      <div className="acts">
        <button className="go" disabled={busy}>{busy ? 'กำลังปรับ' : 'ปรับแผน'}</button>
        {EXAMPLES.map(t => <button type="button" key={t} disabled={busy} onClick={() => { setText(t); setError(''); }}>{t}</button>)}
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {result?.plan.items === plan.items && <div role="status">
        <p><b>{result.done.length ? 'ปรับแล้ว' : 'แผนยังเหมือนเดิม'}</b></p>
        {result.done.length > 0 && <ul>{result.done.map(t => <li key={t}>{t}</li>)}</ul>}
        {result.undone.map(t => <p className="hot" key={t}>{t}</p>)}
        <p className="note">AI บอกว่า: {result.reply}</p></div>}
    </form>
  );
}
