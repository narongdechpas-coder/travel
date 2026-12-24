import { useState } from 'react';

const SAY = { 400: 'ใส่รหัสผ่านก่อน', 401: 'รหัสผ่านไม่ถูก', 429: 'ลองหลายครั้งเกินไป รอ 3 นาทีแล้วลองใหม่', 503: 'ยังไม่ได้ตั้งรหัสผ่านใน Netlify' };

// ยังไม่ผ่านรหัส: ตรวจที่ server ทุกคำขอ หน้านี้แค่รับรหัส
export default function LoginPage({ unset, onDone }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault();
    if (!password) return setError(SAY[400]);
    setBusy(true);
    try {
      const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
      if (r.ok) return onDone();
      setError(SAY[r.status] ?? 'เข้าไม่ได้ ลองใหม่อีกครั้ง');
    } catch { setError('ต่อเน็ตไม่ได้ ลองใหม่อีกครั้ง'); } finally { setBusy(false); }
  };
  if (unset) return (
    <section><h1>ยังไม่ได้ตั้งรหัสผ่าน</h1>
      <p>เพิ่ม environment variable ชื่อ <b>APP_PASSWORD</b> ใน Netlify ยาวอย่างน้อย 8 ตัว แล้ว deploy ใหม่</p></section>);
  return (
    <section><h1>ใส่รหัสผ่าน</h1>
      <p className="note">ใส่ครั้งเดียว เครื่องนี้จำไว้ 30 วัน</p>
      <form onSubmit={submit}>
        <label>รหัสผ่าน<input type="password" autoComplete="current-password" value={password} aria-invalid={!!error} onChange={e => { setPassword(e.target.value); setError(''); }} /></label>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="go" disabled={busy}>{busy ? 'กำลังตรวจ' : 'เข้าใช้'}</button>
      </form></section>);
}
