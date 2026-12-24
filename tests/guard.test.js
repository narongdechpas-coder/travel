import { afterEach, expect, test, vi } from 'vitest';
import { CAPS } from '../src/config.js';
import { handleFlights } from '../src/lib/api.js';
import { denied, handleLogin, handleSession, monthOf, takeQuota } from '../src/lib/guard.js';
import { cookie, env, memory, PASSWORD, signed } from './env.js';

const URL_OK = 'http://x/api/flights?to=KBV&start=2027-02-12&end=2027-02-16&dep=เช้า&ret=ค่ำ';
const never = () => { throw new Error('ห้ามเรียก'); };
const post = body => new Request('http://x/api/login', { method: 'POST', body });
afterEach(() => vi.restoreAllMocks());

test('ไม่มีรหัสหรือ cookie ปลอม เข้าไม่ได้ และไม่แตะตัวนับ', async () => {
  const [name, value] = cookie.split('='), [until, mac] = value.split('.');
  const bad = ['', `${name}=`, `${name}=${until}`, `${name}=${until}.x`, `${name}=${Number(until) + 1}.${mac}`, `${name}=abc.${mac}`];
  for (const c of bad) {
    const r = await handleFlights(new Request(URL_OK, { headers: { cookie: c } }), { password: PASSWORD, store: never }, never);
    expect(r.status, c).toBe(401);
  }
  expect(denied(signed(URL_OK), PASSWORD)).toBeNull();
  expect(denied(signed(URL_OK), 'เปลี่ยนรหัสแล้ว').status).toBe(401);
  expect(denied(signed(URL_OK), PASSWORD, Date.now() + 31 * 86400000).status).toBe(401);
});

test('ยังไม่ตั้งรหัส หรือสั้นกว่า 8 ตัว ปิดไว้ก่อน', async () => {
  for (const p of [undefined, '', '1234567']) {
    expect(handleSession(signed('http://x/'), p).status).toBe(503);
    expect((await handleLogin(post(JSON.stringify({ password: p ?? '' })), p)).status).toBe(503);
  }
});

test('ล็อกอิน: ผิดได้ 401 ถูกได้ cookie ที่ script อ่านไม่ได้', async () => {
  expect((await handleLogin(post('{"password":"ผิดแน่นอน"}'), PASSWORD)).status).toBe(401);
  for (const b of ['', 'null', '{}', '{"password":1}']) expect((await handleLogin(post(b), PASSWORD)).status).toBe(400);
  expect((await handleLogin(new Request('http://x/api/login'), PASSWORD)).status).toBe(405);
  const r = await handleLogin(post(JSON.stringify({ password: PASSWORD })), PASSWORD);
  expect(r.headers.get('set-cookie')).toMatch(/^pnd=\d+\.[\w-]+; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict$/);
});

test('L12 ถึงเพดานแล้วหยุด ไม่เรียกแหล่งข้อมูล เดือนใหม่นับใหม่', async () => {
  const store = memory(), now = Date.parse('2026-12-31T16:59:00Z');
  store.m.set('usage/2026-12/live', { data: { count: CAPS.live - 1 }, etag: 'a' });
  expect(await takeQuota(store, 'live', now)).toEqual({ ok: true, used: CAPS.live, cap: CAPS.live });
  expect(await takeQuota(store, 'live', now)).toEqual({ ok: false, used: CAPS.live, cap: CAPS.live });
  expect(monthOf(now + 60000)).toBe('2027-01'); // เที่ยงคืนเวลาไทย
  expect((await takeQuota(store, 'live', now + 60000)).used).toBe(1);

  const full = memory(); full.m.set(`usage/${monthOf(Date.now())}/live`, { data: { count: CAPS.live }, etag: 'a' });
  const r = await handleFlights(signed(URL_OK), env(full), never);
  expect(r.status).toBe(429);
  expect(await r.json()).toMatchObject({ error: 'quota', usage: { used: CAPS.live, cap: CAPS.live } });
});

test('ค้นพร้อมกันนับครบ ตัวนับพังให้หยุดค้น ค่าที่ส่งผิดไม่นับ', async () => {
  const store = memory();
  const got = await Promise.all([1, 2, 3].map(() => takeQuota(store, 'live')));
  expect(got.map(g => g.used).sort()).toEqual([1, 2, 3]);
  const r = await handleFlights(signed(URL_OK), { password: PASSWORD, store: never }, never);
  expect([r.status, (await r.json()).error]).toEqual([503, 'store']);
  expect((await handleFlights(signed(URL_OK.replace('KBV', 'JFK')), { password: PASSWORD, store: never }, never)).status).toBe(400);
});
