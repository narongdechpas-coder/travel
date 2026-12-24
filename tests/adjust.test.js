import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AI } from '../src/config.js';
import DEST from '../src/data/index.js';
import { applyMoves, askBody } from '../src/lib/adjust.js';
import { costOf, handleAdjust, promptOf } from '../src/lib/ai.js';
import { monthOf } from '../src/lib/guard.js';
import { dayPlan, makePlan, skipItem } from '../src/lib/plan.js';
import { cookie, env, memory } from './env.js';

const Q = { origin: 'กรุงเทพฯ', startDate: '2027-02-12', endDate: '2027-02-15', departSlot: 'เช้า', returnSlot: 'ค่ำ', people: 2, roomType: 'ห้องปกติ', budget: 20000 };
const dest = DEST.find(d => d.name === 'อุดรธานี'), plan = makePlan(dest, Q); // ศุกร์ถึงจันทร์
const BAN_CHIANG = 2;
const post = (body, c = cookie) => new Request('http://x/api/adjust', { method: 'POST', headers: { cookie: c }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const body = (over = {}) => ({ ...askBody(plan, dest, 'ขอเดินน้อยลง'), ...over });
const answer = (out, over = {}) => ({ model: AI.model, stop_reason: 'end_turn', usage: { input_tokens: 1500, output_tokens: 500 }, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(out) }], ...over });
const SKIP = { moves: [{ place: 0, action: 'skip', day: 1 }], reply: 'เหตุผล' };
const E = (store = memory()) => ({ ...env(store), key: 'k' });
const spent = s => s.m.get(`usage/${monthOf(Date.now())}/ai`)?.data;
const never = () => { throw new Error('ห้ามเรียก'); };
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

test('ไม่มีรหัส ไม่มี key หรือส่งค่าผิด ไม่เรียก Claude และไม่แตะเงิน', async () => {
  const bad = { ...E(), store: never };
  expect((await handleAdjust(post(body(), ''), bad, never)).status).toBe(401);
  expect((await handleAdjust(new Request('http://x/', { headers: { cookie } }), bad, never)).status).toBe(405);
  expect((await handleAdjust(post(body()), { ...bad, key: undefined }, never)).status).toBe(503);
  const items = body().items;
  for (const b of ['', 'null', '[]', body({ text: ' ' }), body({ text: 'ก'.repeat(AI.textMax + 1) }), body({ destId: 'x' }), body({ endDate: '2028-02-12' }), body({ days: [] }), body({ days: [null, null, null, null] }),
    body({ items: [] }), body({ items: [null] }), body({ items: [...items, items[0]] }), body({ items: [{ ...items[0], place: 99 }] }), body({ items: [{ ...items[0], place: 'length' }] }), body({ items: [{ ...items[0], day: 9 }] }), body({ items: [{ ...items[0], status: 'ข้อความแทรก' }] })])
    expect((await handleAdjust(post(b), bad, never)).status, JSON.stringify(b)).toBe(400);
});

test('คำตอบผ่าน: ได้การแก้ และตัวนับเป็นค่าใช้จริง', async () => {
  const s = memory(), r = await handleAdjust(post(body()), E(s), async () => answer({ ...SKIP, moves: [...SKIP.moves, { place: 77, action: 'skip', day: 1 }, { place: 1, action: 'move', day: 9 }] }));
  expect(await r.json()).toEqual({ moves: [{ place: 0, action: 'skip', day: 0 }], reply: 'เหตุผล', usd: 0.016 });
  expect(spent(s).usd).toBeCloseTo(0.016, 9);
  expect(spent(s).count).toBe(1);
});

test('เพดานเงิน: กันวงเงินก่อนเรียก ยิงพร้อมกันก็ไม่เกิน', async () => {
  const s = memory();
  await s.setJSON(`usage/${monthOf(Date.now())}/ai`, { usd: AI.capUsd - AI.holdUsd * 2 - 0.01, count: 9 }, { onlyIfNew: true });
  let calls = 0, open; const gate = new Promise(r => { open = r; });
  const all = [1, 2, 3].map(() => handleAdjust(post(body()), E(s), async () => { calls++; await gate; return answer(SKIP); }));
  await vi.waitFor(() => expect(calls).toBe(2));
  await new Promise(r => setTimeout(r, 50));
  open();
  expect((await Promise.all(all)).map(r => r.status).sort()).toEqual([200, 200, 429]);
  expect(spent(s).usd).toBeLessThan(AI.capUsd);
  // ตัวนับเสียหรือ Blobs ล่ม ไม่เรียก
  const broken = memory(); await broken.setJSON(`usage/${monthOf(Date.now())}/ai`, { usd: 'x' }, { onlyIfNew: true });
  expect((await handleAdjust(post(body()), E(broken), never)).status).toBe(503);
  expect((await handleAdjust(post(body()), { ...E(), store: never }, never)).status).toBe(503);
});

test('Claude พลาด: ถูกปฏิเสธคืนเงิน หมดเวลาหรือคำตอบใช้ไม่ได้ยังนับ', async () => {
  const run = async call => { const s = memory(), r = await handleAdjust(post(body()), E(s), call); return [r.status, (await r.json()).error, spent(s).usd]; };
  const fail = status => async () => { throw Object.assign(new Error('x'), { status }); };
  expect(await run(fail(401))).toEqual([502, 'key', 0]);
  expect(await run(fail(429))).toEqual([502, 'busy', 0]);
  expect(await run(fail(400))).toEqual([502, 'source', 0]);
  expect(await run(fail(undefined))).toEqual([502, 'source', AI.holdUsd]);
  for (const over of [{ stop_reason: 'max_tokens' }, { stop_reason: 'refusal', content: [] }, { stop_reason: 'schema_enforcement_failed', content: [] }, { content: [{ type: 'text', text: '{' }] }]) {
    const [status, error, usd] = await run(async () => answer(SKIP, over));
    expect([status, error]).toEqual([502, 'source']); expect(usd).toBeCloseTo(0.016, 9);
  }
});

test('ค่าใช้จริงนับโมเดลสำรองด้วย', () => {
  const u = { input_tokens: 1000, output_tokens: 100 };
  expect(costOf({ model: 'claude-opus-4-8', usage: { ...u, iterations: [{ model: AI.model, ...u }, { model: 'claude-opus-4-8', ...u }] } })).toBeCloseTo(0.006 + 0.0075, 9);
});

test('ข้อความที่ส่งไปมีวันปิดของทริป และไม่มีงบ', () => {
  const t = promptOf({ dest, n: 4, ...body() });
  expect(t).toMatch(/บ้านเชียง.*ปิดวันที่ 4 ของทริป/);
  expect(t).toContain('คำขอของผู้ใช้: ขอเดินน้อยลง');
  expect(t).not.toContain('20000');
});

test('ใส่แผน: วันปิดและเวลาไม่พอถูกถอน ที่เหลือยังใช้ได้', () => {
  const r = applyMoves(plan, dest, [{ place: 0, action: 'skip', day: 0 }, { place: BAN_CHIANG, action: 'move', day: 3 }]);
  expect(r.done).toEqual(['ข้ามทะเลบัวแดง หนองหานกุมภวาปี']);
  expect(r.undone).toHaveLength(1);
  expect(r.plan.items.find(t => t.place === BAN_CHIANG)).toEqual(plan.items.find(t => t.place === BAN_CHIANG));
  expect(applyMoves(plan, dest, []).plan).toBe(plan);
  const skipped = skipItem(plan, 1), day = plan.items[1].day;
  expect(applyMoves(skipped, dest, [{ place: 1, action: 'move', day }]).done[0]).toMatch(/^เอาคำชะโนด มาใส่วันที่/);
});

test('ทุกที่ ยัดทุกอย่างลงวันเดียว แผนไม่มีปัญหาเพิ่มจากเดิม', () => {
  for (const d of DEST) for (const day of [0, 1, 3]) {
    const p = makePlan(d, Q), r = applyMoves(p, d, d.places.map((_, place) => ({ place, action: 'move', day })));
    for (let i = 0; i < 4; i++) expect(dayPlan(r.plan, d, i).problems.length, d.name).toBeLessThanOrEqual(dayPlan(p, d, i).problems.length);
  }
});

test('คำขอจริงผ่าน SDK: ส่งไป Claude ตรงๆ และอ่านคำตอบกับ error ของ API ได้', async () => {
  const seen = [];
  const http = (status, json) => vi.stubGlobal('fetch', async (url, init) => { seen.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(init.body) }); return Response.json(json, { status }); });
  http(200, { id: 'm', type: 'message', role: 'assistant', ...answer(SKIP) });
  expect((await handleAdjust(post(body()), E())).status).toBe(200);
  http(401, { type: 'error', error: { type: 'authentication_error', message: 'x' } });
  expect((await (await handleAdjust(post(body()), E())).json()).error).toBe('key');
  http(529, { type: 'error', error: { type: 'overloaded_error', message: 'x' } });
  expect((await (await handleAdjust(post(body()), E())).json()).error).toBe('busy');
  vi.unstubAllGlobals();
  expect(seen).toHaveLength(3); // ไม่ยิงซ้ำเอง
  expect(new URL(seen[0].url).origin).toBe('https://api.anthropic.com');
  expect(seen[0].headers.get('authorization')).toBe('Bearer k');
  expect(seen[0].body).toMatchObject({ model: AI.model, max_tokens: AI.maxTokens, fallbacks: 'default', output_config: { effort: 'low' } });
});
