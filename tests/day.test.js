import { expect, test } from 'vitest';
import DEST from '../src/data/index.js';
import { openHours } from '../src/lib/hours.js';
import { dayPlan, isClosed, makePlan, moveItem, skipItem, spareDays } from '../src/lib/plan.js';
import { arrangeDay, buildDay, freeSlots } from '../src/lib/route.js';
import { addDays, tripDays } from '../src/lib/time.js';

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
  expect(counts(p, d).filter(Boolean)).toEqual([2, 2]);
  const s = spareDays(p, d);
  expect(s.free).toHaveLength(3);
  expect(s.enough).toBeLessThan(5);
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
