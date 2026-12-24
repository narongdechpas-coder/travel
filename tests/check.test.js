import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AI } from '../src/config.js';
import DEST from '../src/data/index.js';
import { costOf } from '../src/lib/ai.js';
import { checkPrompt, handleCheck } from '../src/lib/check.js';
import { spotsOf } from '../src/lib/checklist.js';
import { monthOf } from '../src/lib/guard.js';
import { makePlan, moveItem, skipItem } from '../src/lib/plan.js';
import { cookie, env, memory } from './env.js';

const Q = { startDate: '2027-02-12', endDate: '2027-02-15', departSlot: 'เช้า', returnSlot: 'ค่ำ', people: 2 };
const dest = DEST.find(d => d.name === 'อุดรธานี'), plan = makePlan(dest, Q);
const body = (over = {}) => ({ destId: dest.id, kind: 'place', index: 2, dates: ['2027-02-13'], ...over });
const post = (b, c = cookie) => new Request('http://x/api/check', { method: 'POST', headers: { cookie: c }, body: JSON.stringify(b) });
const E = (store = memory()) => ({ ...env(store), key: 'k' });
const spent = s => s.m.get(`usage/${monthOf(Date.now())}/ai`)?.data.usd;
const never = () => { throw new Error('ห้ามเรียก'); };
const HIT = { type: 'web_search_result', url: 'https://a.go.th/museum/', title: 'พิพิธภัณฑ์', page_age: 'December 1, 2026', encrypted_content: 'x' };
const answer = (out, { hits = [HIT], ...over } = {}) => ({ model: AI.model, stop_reason: 'end_turn', usage: { input_tokens: 15000, output_tokens: 600, server_tool_use: { web_search_requests: 1 } },
  content: [{ type: 'text', text: 'ขอค้นก่อน' }, { type: 'server_tool_use', id: 's', name: 'web_search', input: {} }, { type: 'web_search_tool_result', tool_use_id: 's', content: hits }, { type: 'text', text: JSON.stringify(out) }], ...over });
const OK = { status: 'ok', summary: 'ยังเปิด', urls: ['https://a.go.th/museum'] };
const run = async (call, store = memory()) => { const r = await handleCheck(post(body()), E(store), call); return { status: r.status, usd: spent(store), ...await r.json(), code: r.status }; };
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test('ไม่มีรหัส ไม่มี key หรือส่งค่าผิด ไม่เรียก Claude และไม่แตะเงิน', async () => {
  const bad = { ...E(), store: never };
  expect((await handleCheck(post(body(), ''), bad, never)).status).toBe(401);
  expect((await handleCheck(post(body()), { ...bad, key: undefined }, never)).status).toBe(503);
  for (const b of [null, body({ destId: 'x' }), body({ kind: 'legs' }), body({ kind: 'constructor' }), body({ index: 99 }), body({ index: 'length' }), body({ index: -1 }), body({ dates: [] }), body({ dates: ['คำสั่ง'] }), body({ dates: Array(31).fill('2027-02-13') }), body({ dates: 'x' })])
    expect((await handleCheck(post(b), bad, never)).status, JSON.stringify(b)).toBe(400);
});

test('คำตอบผ่าน: ลิงก์มาจากผลค้น และนับค่าค้นเว็บด้วย', async () => {
  const r = await run(async () => answer(OK));
  expect(r).toMatchObject({ code: 200, status: 'ok', summary: 'ยังเปิด', sources: [{ title: 'พิพิธภัณฑ์', url: HIT.url, age: 'December 1, 2026' }] });
  expect(r.usd).toBeCloseTo(0.06 + 0.012 + 0.01, 9);
  expect(costOf(answer(OK))).toBeCloseTo(0.082, 9);
});

test('ลิงก์ที่ AI แต่งเอง ไม่มีลิงก์ หรือลิงก์แปลก กลายเป็นไม่พบข้อมูล', async () => {
  for (const urls of [[], ['https://a.go.th/other'], ['javascript:alert(1)']])
    expect(await run(async () => answer({ ...OK, status: 'closed', urls }))).toMatchObject({ status: 'unknown', summary: 'ไม่พบข้อมูลที่มีลิงก์ที่มา', sources: [] });
  expect((await run(async () => answer({ ...OK, urls: ['javascript:alert(1)'] }, { hits: [{ ...HIT, url: 'javascript:alert(1)' }] }))).sources).toEqual([]);
  expect((await run(async () => answer({ ...OK, urls: ['https://b.com/x', HIT.url, HIT.url] }))).sources).toHaveLength(1);
  expect((await run(async () => answer(OK, { hits: [] }))).status).toBe('unknown');
});

test('ค้นเว็บล่ม หยุดกลางทาง หรือคำตอบใช้ไม่ได้ เป็น error ไม่ใช่ไม่พบข้อมูล และยังนับเงิน', async () => {
  for (const over of [{ hits: { type: 'web_search_tool_result_error', error_code: 'unavailable' } }, { stop_reason: 'pause_turn' }, { stop_reason: 'max_tokens' }]) {
    const s = memory(), r = await run(async () => answer(OK, over), s);
    expect([r.code, r.error]).toEqual([502, 'source']); expect(spent(s)).toBeCloseTo(0.082, 9);
  }
  expect((await run(async () => answer({ ...OK, status: 'เปิด' }))).error).toBe('source');
  const s = memory();
  expect((await run(async () => { throw Object.assign(new Error('timeout'), {}); }, s)).error).toBe('source');
  expect(spent(s)).toBe(AI.check.holdUsd);
});

test('ข้อความที่ส่งไป: มีวันไป ข้อมูลเดิม วันนี้ และชื่อจังหวัด', () => {
  const t = checkPrompt({ dest, spot: dest.places[2], kind: 'place', dates: ['2027-02-13'] }, '2027-02-05');
  expect(t).toMatch(/วันนี้ .*2027/);
  expect(t).toMatch(/บ้านเชียง \(อุดรธานี ประเทศไทย\)/);
  expect(t).toMatch(/จะไป: วันเสาร์/);
  expect(t).toMatch(/วันปิด: ปิดวันจันทร์และอังคาร/);
  const shop = DEST.find(d => d.name === 'อุทัยธานี');
  expect(checkPrompt({ dest: shop, spot: shop.eats[1], kind: 'eat', dates: ['2027-02-13'] })).toMatch(/ร้าน: TONE CAFÉ.*[\s\S]*วันปิด: ปิดวันอังคาร$/);
});

test('รายการที่ต้องเช็ก: ที่ในแผนกับร้านที่แนะนำ ไม่ซ้ำ ย้ายวันแล้วต้องเช็กใหม่ วันที่ผ่านไปแล้วไม่เช็ก', () => {
  const L = spotsOf(plan, dest), inPlan = plan.items.filter(t => t.status === 'in');
  expect(L.filter(s => s.kind === 'place')).toHaveLength(inPlan.length);
  expect(L.some(s => s.kind === 'eat')).toBe(true);
  expect(new Set(L.map(s => `${s.kind}${s.index}`)).size).toBe(L.length);
  expect(L.length * AI.check.holdUsd).toBeLessThan(AI.capUsd); // กดครั้งเดียวไม่ชนเพดานเดือน
  const t = inPlan.find(x => x.day === 1), old = L.find(s => s.kind === 'place' && s.index === t.place);
  expect(spotsOf(moveItem(plan, t.place, 1), dest).map(s => s.key)).not.toContain(old.key);
  expect(spotsOf(skipItem(plan, t.place), dest).filter(s => s.kind === 'place').map(s => s.index)).not.toContain(t.place);
  expect(spotsOf(plan, dest, '2027-02-20')).toEqual([]);
});

test('คำขอจริงผ่าน SDK: มีเครื่องมือค้นเว็บแบบเรียกตรง และแยก error ค้นเว็บถูกปิด', async () => {
  const seen = [];
  const http = (status, json) => vi.stubGlobal('fetch', async (url, init) => { seen.push({ url: String(url), body: JSON.parse(init.body) }); return Response.json(json, { status }); });
  http(200, { id: 'm', type: 'message', role: 'assistant', ...answer(OK) });
  expect((await handleCheck(post(body()), E())).status).toBe(200);
  http(400, { type: 'error', error: { type: 'invalid_request_error', message: 'Web search is not enabled for this organization' } });
  expect((await (await handleCheck(post(body()), E())).json()).error).toBe('nosearch');
  expect(seen).toHaveLength(2);
  expect(new URL(seen[0].url).origin).toBe('https://api.anthropic.com');
  expect(seen[0].body).toMatchObject({ model: AI.model, fallbacks: 'default', tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: AI.check.searches, allowed_callers: ['direct'] }] });
});
