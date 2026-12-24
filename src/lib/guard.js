// ด่านหน้าของ /api ฝั่ง server: รหัสผ่านเข้าแอป และตัวนับการค้นต่อเดือน (L12)
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import { AI, CAPS } from '../config.js';

const COOKIE = 'pnd', DAYS = 30, MIN_LENGTH = 8;
export const reply = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

// กุญแจเซ็น cookie มาจากรหัสผ่าน เปลี่ยนรหัสแล้วทุกเครื่องต้องใส่ใหม่
const keys = new Map();
const keyOf = password => { if (!keys.has(password)) keys.set(password, scryptSync(password, 'pai-nai-dee', 32)); return keys.get(password); };
const sign = (password, until) => createHmac('sha256', keyOf(password)).update(String(until)).digest('base64url');
const ready = password => typeof password === 'string' && password.length >= MIN_LENGTH;

// คืน null เมื่อเข้าได้ นอกนั้นคืนคำตอบที่ต้องส่งกลับ
export function denied(req, password, now = Date.now()) {
  if (!ready(password)) return reply({ error: 'setup' }, 503);
  const [until, mac = ''] = (req.headers.get('cookie') ?? '').split(/;\s*/).find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1).split('.') ?? [];
  const ok = /^\d+$/.test(until ?? '') && Number(until) > now && same(Buffer.from(mac), Buffer.from(sign(password, until)));
  return ok ? null : reply({ error: 'login' }, 401);
}
export const handleSession = (req, password) => denied(req, password) ?? reply({ ok: true });

export async function handleLogin(req, password, now = Date.now()) {
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  if (!ready(password)) return reply({ error: 'setup' }, 503);
  const given = (await req.json().catch(() => null))?.password;
  if (typeof given !== 'string' || given.length > 200) return reply({ error: 'input' }, 400);
  if (!same(scryptSync(given, 'pai-nai-dee', 32), keyOf(password))) return reply({ error: 'login' }, 401);
  const until = now + DAYS * 86400000;
  return reply({ ok: true }, 200, { 'set-cookie': `${COOKIE}=${until}.${sign(password, until)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict` });
}

export const monthOf = now => new Date(now + 7 * 3600000).toISOString().slice(0, 7); // เดือนตามเวลาไทย

// แก้ตัวนับใน Blobs ใช้ etag กันสองคำขอเขียนทับกัน next คืน null = ไม่ต้องเขียน
// นับไม่ได้ให้ throw จะได้ไม่เรียกของจริงเกินเพดาน
async function edit(store, key, next) {
  for (let i = 0; i < 6; i++) {
    const old = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
    const data = next(old?.data ?? null);
    if (!data) return false;
    const { modified } = await store.setJSON(key, data, old ? { onlyIfMatch: old.etag } : { onlyIfNew: true });
    if (modified) return true;
    await new Promise(r => setTimeout(r, 30 * 2 ** i * Math.random()));
  }
  throw new Error('ตัวนับไม่ว่าง');
}

// จองโควตาก่อนเรียกของจริง
export async function takeQuota(store, sku, now = Date.now()) {
  const cap = CAPS[sku];
  let used;
  const ok = await edit(store, `usage/${monthOf(now)}/${sku}`, old => {
    used = old ? old.count : 0;
    if (!Number.isInteger(used)) throw new Error('ตัวนับเสีย');
    return used >= cap ? null : { count: ++used };
  });
  return { ok, used, cap };
}

// เงินค่า AI เป็นดอลลาร์ต่อเดือน กันวงเงินไว้ก่อนเรียก เสร็จแล้วปรับเป็นค่าจริงด้วย settle(ค่าจริง)
// ไม่ได้ settle (เช่น หมดเวลารอ) จะนับเต็มวงเงินที่กันไว้ เพราะอาจถูกคิดเงินไปแล้ว
export async function holdMoney(store, hold = AI.holdUsd, now = Date.now()) {
  const key = `usage/${monthOf(now)}/ai`, { capUsd: cap } = AI;
  let used;
  const read = old => {
    const { usd = 0, count = 0 } = old ?? {};
    if (!Number.isFinite(usd) || usd < 0 || !Number.isInteger(count)) throw new Error('ตัวนับเสีย');
    return { usd, count };
  };
  const ok = await edit(store, key, old => {
    const { usd, count } = read(old);
    used = usd;
    return usd + hold > cap ? null : { usd: usd + hold, count: count + 1 };
  });
  const settle = real => edit(store, key, old => { const { usd, count } = read(old); return { usd: Math.max(0, usd - hold + real), count }; });
  return { ok, used, cap, settle };
}
