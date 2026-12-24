import { expect, test } from 'vitest';
import FACTS from '../src/data/facts.json';
import SAMPLE from '../src/data/destinations.json';
import DEST from '../src/data/index.js';
import { dayPlan, isClosed, makePlan } from '../src/lib/plan.js';

const Q = { origin: 'กรุงเทพฯ', startDate: '2027-02-12', endDate: '2027-02-16', people: 2, roomType: 'ห้องปกติ', budget: 30000, scope: 'any', transport: 'any', styles: [], city: '', exclude: '' };
const place = n => DEST.flatMap(d => d.places).find(p => p.name === n);
const on = (startDate, n, d = 0) => isClosed({ query: { ...Q, startDate } }, place(n), d);

test('ข้อมูลจริงทุกแห่งตรงกับสถานที่ในแอป และมีลิงก์ที่มา', () => {
  expect(FACTS.checkedAt).toMatch(/^\d{4}-\d\d-\d\d$/);
  const names = SAMPLE.flatMap(d => d.places.map(p => p.name));
  for (const [n, f] of Object.entries(FACTS.places)) {
    expect(names).toContain(n);
    expect(f.sources.length, n).toBeGreaterThan(0);
    for (const [name, url] of [...f.sources, ...(f.reviewFrom ? [f.reviewFrom] : [])]) { expect(name).toBeTruthy(); expect(url).toMatch(/^https:\/\//); }
    expect(!!f.review, n).toBe(!!f.reviewFrom);
    for (const [a, b] of f.closedSpans ?? []) { expect(a.length).toBe(b.length); expect(a <= b).toBe(true); }
  }
});

test('ที่มีข้อมูลจริงต้องไม่เหลือค่าสมมติ', () => {
  for (const p of SAMPLE.flatMap(d => d.places)) {
    const f = FACTS.places[p.name];
    if (!f) { expect(place(p.name)).toEqual(p); continue; }
    for (const k of ['closed', 'entry', 'review', 'closedDays']) expect(place(p.name)[k] ?? null, `${p.name} ${k}`).toEqual(f[k] ?? null);
  }
});

test('ปิดเป็นช่วง: ทุกปีและครั้งเดียว นับวันแรกกับวันสุดท้าย', () => {
  expect(['2027-02-28', '2027-03-01', '2028-09-30', '2028-10-01'].map(s => on(s, 'ดอยเสมอดาว'))).toEqual([false, true, true, false]);
  expect(on('2027-02-28', 'ดอยเสมอดาว', 1)).toBe(true);
  const m = '21st Century Museum Kanazawa';
  expect(['2027-05-05', '2027-05-06', '2028-03-31', '2028-04-04'].map(s => on(s, m))).toEqual([false, true, true, false]);
  expect(on('2027-02-15', m)).toBe(true); // จันทร์
});

test('แผนช่วงปิดยาวไม่วางที่นั้นลงวันไหนเลย และบอกว่าตรงวันปิด', () => {
  const d = DEST.find(x => x.name === 'น่าน'), q = { ...Q, startDate: '2027-06-10', endDate: '2027-06-14' };
  const p = makePlan(d, q), i = d.places.findIndex(x => x.name === 'ดอยเสมอดาว'), t = p.items.find(x => x.place === i);
  expect(t).toMatchObject({ status: 'reserve', reason: 'closed' });
  const forced = { ...p, items: [{ place: i, day: 1, status: 'in' }] };
  expect(dayPlan(forced, d, 1).problems[0]).toMatch('ปิดยาวช่วงนี้');
});
