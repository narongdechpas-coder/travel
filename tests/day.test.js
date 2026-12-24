import { expect, test } from 'vitest';
import DEST from '../src/data/index.js';
import { openHours } from '../src/lib/hours.js';
import { dayPlan, isClosed, makePlan, moveItem, skipItem, spareDays } from '../src/lib/plan.js';
import { arrangeDay, buildDay, driveBetween, freeSlots } from '../src/lib/route.js';
import { addDays, tripDays, weekday } from '../src/lib/time.js';
import { pickEats } from '../src/lib/eats.js';
import { loadPlan } from '../src/lib/storage.js';

const by = n => DEST.find(d => d.name === n);
const Q = (startDate, n, over) => ({ startDate, endDate: addDays(startDate, n - 1), departSlot: 'เช้า', returnSlot: 'ค่ำ', people: 2, ...over });
const W = { start: 540, end: 1200, returnAt: 9999 };
const counts = (p, d) => [...Array(tripDays(p.query)).keys()].map(i => dayPlan(p, d, i).places.length);

test('อ่านเวลาเปิดจากข้อความ', () => {
  expect(openHours('วิหารแก้ว 9.00–11.30 น. และ 14.00–16.00 น. ปิดพักกลางวัน')).toEqual([[540, 690], [840, 960]]);
  expect(openHours('ราว 8.00–17.00 น. (บางเว็บบอก 6.00–19.00 น.)')).toEqual([[480, 1020]]);
  expect(openHours('9.00–18.00 น. รถราง 9.00–16.00 น.')).toEqual([[540, 1080]]);
  for (const t of [null, undefined, 'ตลอด 24 ชั่วโมง', 'ไม่มีเวลาปิด']) expect(openHours(t)).toBeNull();
  for (const p of DEST.flatMap(d => d.places)) for (const [a, b] of p.open ?? []) expect(a < b && b <= 1440, p.name).toBe(true);
});

test('แจ็คทัก: อุทัยธานี 5 วัน ต้องไม่กระจายวันละแห่ง', () => {
  const d = by('อุทัยธานี'), p = makePlan(d, Q('2026-12-24', 5));
  expect(Math.max(...counts(p, d))).toBeLessThanOrEqual(4);
  expect(counts(p, d).filter(c => c === 1).length).toBeLessThanOrEqual(1);
  expect(p.items.every(t => t.status === 'in')).toBe(true);
  // แถวบ้านไร่ไกล 90 นาที ไปรวดเดียว
  expect(new Set(p.items.filter(t => d.places[t.place].zone === 'บ้านไร่').map(t => t.day)).size).toBe(1);
});

test('ทุกที่: อยู่ในเวลาเปิด ช่วงพักไม่ทับกัน และในไทยมีวันแห่งเดียวน้อยกว่าแบบเดิมเกือบครึ่ง', () => {
  let single = 0;
  for (const d of DEST) for (const n of [3, 5]) {
    const p = makePlan(d, Q('2027-02-12', n));
    for (let i = 0; i < n; i++) {
      const { day, window: w, free, places } = dayPlan(p, d, i);
      if (places.length === 1 && d.scope === 'th') single++;
      const all = [...free.before.slots, ...free.after.slots];
      for (const s of day?.stops ?? []) {
        if (s.place?.open) expect(s.place.open.some(([a, b]) => s.arrive >= a && s.end <= b), s.place.name).toBe(true);
        let t = s.end;
        for (const k of ['lunch', 'cafe', 'dinner']) if (s[k]) { expect(s[k].from).toBeGreaterThanOrEqual(t); t = s[k].to; all.push({ kind: k, ...s[k] }); }
        if (s.place) expect(s.depart).toBeGreaterThanOrEqual(t);
      }
      expect(new Set(all.map(s => s.kind)).size, `${d.name} วันที่ ${i + 1}`).toBe(all.length); // มื้อละครั้ง
      const sorted = all.sort((a, b) => a.from - b.from);
      sorted.slice(1).forEach((s, k) => expect(s.from).toBeGreaterThanOrEqual(sorted[k].to));
      for (const s of all) expect(s.from >= w.start && s.to <= Math.min(w.end, w.returnAt - 30)).toBe(true);
    }
  }
  expect(single).toBeLessThan(60); // แบบเดิม 101
});

test('ปิดพักกลางวัน: รอรอบบ่าย และบอกเมื่อไปไม่ทัน', () => {
  const p = { name: 'วัด', driveMin: 15, stayMin: 90, open: [[540, 690], [840, 960]] };
  expect(buildDay([p], { start: 660 }).stops[1].arrive).toBe(840);
  const late = arrangeDay([p], { ...W, start: 900 });
  expect(late.timing[0]).toMatch('วัด เปิด 09:00 ถึง 11:30 และ 14:00 ถึง 16:00');
});

test('ที่ควรไปเย็นอยู่ท้ายวัน ที่ควรไปเช้าอยู่ต้นวัน และวันว่างมีครบสามช่วง', () => {
  const am = { name: 'ก', best: 'เช้า', driveMin: 20, stayMin: 90 }, pm = { name: 'ข', best: 'เย็น', driveMin: 20, stayMin: 90 };
  expect(arrangeDay([pm, am], W).order).toEqual([1, 0]);
  expect(freeSlots(null, W).after.slots.map(s => s.kind)).toEqual(['lunch', 'cafe', 'dinner']);
});

test('จัดวันใหม่: ที่ข้ามไว้ยังข้าม ตั๋วและที่พักอยู่ครบ', () => {
  const d = by('อุทัยธานี'), p = { ...skipItem(moveItem(makePlan(d, Q('2026-12-24', 5)), 2, 2), 3), tickets: { g0: 600 }, hotel: { id: 'h' }, packed: ['x'], mode: 'bus' };
  const r = makePlan(d, p.query, p);
  expect(r.items[3].status).toBe('skip');
  expect(r).toMatchObject({ tickets: { g0: 600 }, hotel: { id: 'h' }, packed: ['x'], mode: 'bus' });
  expect(r.items.some(t => t.status === 'in' && isClosed(r, d.places[t.place], t.day))).toBe(false);
});

test('อุดรธานี: ทะเลบัวแดงออกเช้ามืด พืชสวนโลกหมดงานแล้วไม่ลงแผน และวันแรกที่ถึงสายไม่จัดบัวแดง', () => {
  const d = by('อุดรธานี'), at = (p, n) => p.items.find(t => d.places[t.place].name.startsWith(n));
  const p = makePlan(d, Q('2027-02-12', 5)), lotus = at(p, 'ทะเลบัวแดง'), { day } = dayPlan(p, d, lotus.day);
  expect(lotus.status).toBe('in');
  expect(lotus.day).toBeGreaterThan(0);
  expect(day.stops[1]).toMatchObject({ arrive: 420, end: 540 });
  expect(at(makePlan(d, Q('2027-03-10', 5)), 'มหกรรม').status).toBe('in');
  expect(at(makePlan(d, Q('2027-03-15', 5)), 'มหกรรม')).toMatchObject({ status: 'reserve', reason: 'closed' });
});

test('เวลาขับข้ามทิศ: คนละทิศไกลกว่าทิศเดียวกัน', () => {
  const a = { driveMin: 50, dir: 130 }, b = { driveMin: 120, dir: 308 };
  expect(driveBetween(a, b)).toBeGreaterThan(180);
  expect(driveBetween({ driveMin: 75, dir: 308 }, b)).toBeLessThan(80);
  expect(driveBetween({ driveMin: 10 }, b)).toBe(120);
});

test('ร้านที่แนะนำ: มีลิงก์ที่มา เปิดอยู่ในช่วงนั้น ไม่ใช่วันปิด ไม่ซ้ำในวัน และไม่แนะนำตอนอยู่นอกเมือง', () => {
  for (const e of DEST.flatMap(d => d.eats)) { expect(e.source[1]).toMatch(/^https:/); expect(e.open, e.name).toBeTruthy(); }
  let count = 0;
  for (const name of ['อุทัยธานี', 'อุดรธานี']) for (let s = 12; s < 19; s++) {
    const d = by(name), p = makePlan(d, Q(`2027-02-${s}`, 5));
    for (let i = 0; i < 5; i++) {
      const date = addDays(p.query.startDate, i), v = dayPlan(p, d, i), eats = pickEats(d.eats, v, date, i), all = Object.entries(eats);
      expect(new Set(all.map(([, e]) => e)).size).toBe(all.length);
      for (const [kind, e] of all) {
        count++;
        const stop = v.day?.stops.find(x => x[kind]), slot = stop?.[kind] ?? [...v.free.before.slots, ...v.free.after.slots].find(x => x.kind === kind);
        if (stop?.place) expect(stop.place.driveMin).toBeLessThanOrEqual(15);
        expect(e.closedDays ?? []).not.toContain(weekday(date));
        expect(e.open.some(([a, b]) => slot.from >= a && slot.to <= b)).toBe(true);
      }
    }
  }
  expect(count).toBeGreaterThan(20);
});

test('แผนที่บันทึกไว้ก่อนเพิ่มที่เที่ยว: ที่ใหม่เข้ามาเป็นที่สำรอง ของเดิมไม่ขยับ', () => {
  const d = by('อุทัยธานี'), old = makePlan(d, Q('2026-12-24', 5));
  old.items = old.items.slice(0, 4);
  globalThis.localStorage = { getItem: () => JSON.stringify(old) };
  const p = loadPlan(DEST);
  delete globalThis.localStorage;
  expect(p.items.slice(0, 4)).toEqual(old.items);
  expect(p.items.slice(4).map(t => [t.place, t.status, t.reason])).toEqual([4, 5, 6, 7].map(i => [i, 'reserve', 'new']));
});

test('พิพิธภัณฑ์เมืองอุดรธานีไม่ลงวันปีใหม่', () => {
  const d = by('อุดรธานี'), i = d.places.findIndex(p => p.name === 'พิพิธภัณฑ์เมืองอุดรธานี'), p = makePlan(d, Q('2026-12-29', 5));
  expect([0, 1, 2, 3, 4].map(k => isClosed(p, d.places[i], k))).toEqual([false, false, true, true, false]);
  const forced = { ...p, items: [{ place: i, day: 3, status: 'in' }] };
  expect(dayPlan(forced, d, 3).problems[0]).toMatch('ปิดวันหยุดราชการ');
  expect(p.items[i].status !== 'in' || p.items[i].day < 2 || p.items[i].day === 4).toBe(true);
});
