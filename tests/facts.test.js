import { expect, test } from 'vitest';
import FACTS from '../src/data/facts.json';
import SAMPLE from '../src/data/destinations.json';
import DEST from '../src/data/index.js';
import { candidates } from '../src/lib/offer.js';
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

test('จังหวัดไทยทุกแห่งมีข้อมูลจริงครบ และวันปิดที่ค้นมาใช้ได้', () => {
  const miss = DEST.filter(d => d.scope === 'th').flatMap(d => d.places).filter(p => !p.sources).map(p => p.name);
  expect(miss).toEqual([]);
  expect(['2027-02-11', '2027-02-12', '2027-02-14', '2027-02-15'].map(s => on(s, 'ตลาดน้ำอัมพวา'))).toEqual([true, false, false, true]);
  expect(['2027-05-31', '2027-06-01', '2027-09-30', '2027-10-01'].map(s => on(s, 'ภูกระดึง'))).toEqual([false, true, true, false]);
  expect(['2027-09-30', '2027-10-01', '2027-12-15', '2027-12-16'].map(s => on(s, 'น้ำตกกรุงชิง'))).toEqual([false, true, true, false]);
  expect(on('2027-02-15', 'พิพิธภัณฑ์ไดโนเสาร์ภูเวียง')).toBe(true); // จันทร์
  expect(on('2027-02-15', 'วัดร่องขุ่น')).toBe(false); // ของเดิมสมมติว่าปิดวันจันทร์
});

test('ที่ที่มีประกาศเตือนไม่ขึ้นตอนสุ่ม แต่มีลิงก์ที่มาและยังอยู่ในรายชื่อ', () => {
  const warned = DEST.filter(d => d.caution);
  expect(warned.map(d => d.name)).toEqual(['ตาก', 'แม่ฮ่องสอน']);
  for (const d of warned) for (const [, url] of d.caution.sources) expect(url).toMatch(/^https:\/\//);
  const names = candidates(DEST, { ...Q, scope: 'th', area: 'ภาคเหนือ' }).map(x => x.dest.name);
  expect(names).toContain('พะเยา');
  for (const d of warned) expect(names).not.toContain(d.name);
});

test('ที่เปิดเฉพาะบางวันลงแผนเฉพาะวันเปิด', () => {
  // 2027-02-12 เป็นวันศุกร์
  expect([0, 1, 2, 3].map(d => on('2027-02-12', 'ช่องเย็น อุทยานแห่งชาติแม่วงก์', d))).toEqual([false, false, false, true]);
  expect([0, 1, 2].map(d => on('2027-02-12', 'ตรอกโรงยา', d))).toEqual([true, false, true]);
});

test('ค่าใช้จ่ายจังหวัดไทยทุกแห่งมีที่มาและตรงกับตัวเลขในคำอธิบาย', () => {
  const th = DEST.filter(d => d.scope === 'th');
  expect(th).toHaveLength(41);
  for (const d of th) {
    expect(d.costNote, d.name).toContain(`ใช้ ${d.cost.room.toLocaleString('en-US')} บาทต่อคืน`);
    expect(d.costNote, d.name).toContain('34 บาทต่อดอลลาร์');
    expect(d.costNote, d.name).toContain(`ใช้วันละ ${d.cost.foodPerDay.toLocaleString('en-US')} บาท`);
    expect(d.cost.local, d.name).toBe(Math.round((1030 * 1.5 + 350) / 50) * 50);
    expect(d.costNote, d.name).toContain(`ค่าเข้ารวม ${d.cost.entry.toLocaleString('en-US')} บาท`);
    for (const [, url] of d.costSources) expect(url).toMatch(/^https:\/\//);
  }
});

test('รถทัวร์กับรถตู้ในไทยทุกแห่งมีที่มา และค่าตั๋วไปกลับตรงกับช่วงราคา', () => {
  const list = SAMPLE.filter(d => d.scope === 'th' && ['bus', 'van'].includes(d.legs[0].mode));
  expect(list).toHaveLength(27);
  for (const d of list) {
    expect(d.routeSource?.url, d.name).toMatch(/^https:/);
    expect(d.routeSource.checkedAt, d.name).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(d.cost.ticket, d.name).toBe(d.routeSource.fare[0] + d.routeSource.fare[1]);
  }
});

test('อีสานชุดแรก: วันปิดที่ค้นมาใช้ได้', () => {
  // 2027-02-12 เป็นวันศุกร์
  const days = n => [0, 1, 2, 3, 4, 5].map(d => on('2027-02-12', n, d));
  expect(days('พิพิธภัณฑสถานแห่งชาติ บ้านเชียง')).toEqual([false, false, false, true, true, false]);
  expect(days('ถนนคนเดินนครพนม')).toEqual([false, false, false, true, true, true]);
  expect(days('ถนนผ้าคราม สกลนคร')).toEqual([true, false, false, true, true, true]);
  expect(['2027-04-09', '2027-04-10', '2027-04-16', '2027-04-17'].map(s => on(s, 'ภูทอก วัดเจติยาคีรีวิหาร'))).toEqual([false, true, true, false]);
  expect(['2027-04-30', '2027-05-01', '2027-05-31', '2027-06-01'].map(s => on(s, 'ถ้ำนาคา'))).toEqual([false, true, true, false]);
});
