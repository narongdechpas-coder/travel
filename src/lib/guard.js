// ด่านหน้าของ /api ฝั่ง server: รหัสผ่านเข้าแอป และตัวนับการค้นต่อเดือน (L12)
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import { CAPS } from '../config.js';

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

// จองโควตาก่อนเรียกของจริง ใช้ etag กันสองคำขอนับทับกัน นับไม่ได้ให้ throw จะได้ไม่ค้นเกินเพดาน
export async function takeQuota(store, sku, now = Date.now()) {
  const cap = CAPS[sku], key = `usage/${monthOf(now)}/${sku}`;
  for (let i = 0; i < 6; i++) {
    const old = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
    const used = old?.data?.count ?? 0;
    if (!Number.isInteger(used)) throw new Error('ตัวนับเสีย');
    if (used >= cap) return { ok: false, used, cap };
    const { modified } = await store.setJSON(key, { count: used + 1 }, old ? { onlyIfMatch: old.etag } : { onlyIfNew: true });
    if (modified) return { ok: true, used: used + 1, cap };
    await new Promise(r => setTimeout(r, 30 * 2 ** i * Math.random()));
  }
  throw new Error('ตัวนับไม่ว่าง');
}
