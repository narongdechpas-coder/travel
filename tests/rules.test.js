import { describe, expect, test } from 'vitest';
import DEST from '../src/data/destinations.json';
import { calcCost, destinationCost } from '../src/lib/cost.js';
import { calcLegs, daysLeft } from '../src/lib/legs.js';
import { advice, candidates, firstOffer, isOffered, nextOffer } from '../src/lib/offer.js';
import { buildDay } from '../src/lib/route.js';
import { dayPlan, isClosed, makePlan, moveItem, restoreItem, setTicket, skipItem } from '../src/lib/plan.js';
import { pickHotels, sampleHotels } from '../src/lib/hotels.js';
import { dayRouteUrl, navigateUrl } from '../src/lib/maps.js';
import { clock, parseClock, todayIndex, tripDays } from '../src/lib/time.js';
import { validateForm } from '../src/lib/validate.js';

const Q = { startDate: '2027-02-12', endDate: '2027-02-16', departSlot: 'เช้า', returnSlot: 'ค่ำ', budget: 40000, people: 2, roomType: 'ห้องเดี่ยวเล็ก', styles: [], scope: '', area: '', city: '' };
const by = n => DEST.find(d => d.name === n);
const names = L => L.map(x => x.dest.name);
const seeded = (s = 1) => () => (s = (s * 16807) % 2147483647) / 2147483647;

describe('ตาราง ก: งบและการเสนอ', () => {
  test.each([
    ['T1', 5, 2, 40000, false, 11000, 5000, 1400, 4000, 1000, '14:55', '15:05', 33000, 7000, 4, true],
    ['T2', 5, 2, 40000, false, 18000, 6000, 1800, 5500, 1500, '20:00', '12:00', 46000, -6000, 3, true],
    ['T3', 5, 1, 40000, false, 14000, 4000, 2000, 6000, 2000, '15:00', '14:00', 48000, -8000, 4, true],
    ['T4', 5, 1, 40000, false, 14000, 4000, 2000, 6000, 2001, '15:01', '13:59', 48001, -8001, 3, false],
    ['T5', 5, 1, 40000, true, 14000, 4000, 2000, 6000, 2001, '15:01', '13:59', 48001, -8001, 3, true],
    ['T6', 3, 3, 15000, true, 600, 1200, 800, 2000, 300, '12:00', '16:00', 6900, 8100, 2, true],
    ['T7', 2, 1, 10000, true, 3000, 1000, 1000, 500, 0, '18:00', '10:00', 6500, 3500, 0, false],
  ])('%s', (_, days, people, budget, areaChosen, ticket, room, foodPerDay, local, entry, arr, dep, total, diff, left, offered) => {
    const c = calcCost({ ticket, room, foodPerDay, local, entry }, { days, people });
    expect(c.total).toBe(total);
    expect(budget - c.total).toBe(diff);
    expect(daysLeft(days, parseClock(arr), parseClock(dep))).toBe(left);
    expect(isOffered({ total, budget, areaChosen, left })).toBe(offered);
  });
});

describe('ตาราง ข: เวลา', () => {
  const at = s => s && clock(s);
  test('R1', () => {
    const a = { driveMin: 45, stayMin: 120 }, b = { driveMin: 15, stayMin: 60 };
    const { stops, back } = buildDay([a, b], { between: () => 35 });
    expect([stops[0].depart, stops[1].arrive, stops[1].lunch.from, stops[1].lunch.to, stops[2].arrive, back].map(at))
      .toEqual(['09:00', '09:45', '11:45', '12:45', '13:20', '14:35']);
  });
  test('R2', () => {
    const { stops, back } = buildDay([{ driveMin: 90, stayMin: 420 }]);
    expect(stops[1].eatHere).toBe(true);
    expect(stops[1].lunch).toBeUndefined();
    expect(at(back)).toBe('19:00');
  });
  test('R3', () => {
    const d = { legs: [{ min: 360, tz: 120 }, { min: 150, tz: 0 }] };
    const L = calcLegs(d, Q);
    expect([L[0].depart, L[0].arrive, L[1].depart, L[1].arrive].map(at)).toEqual(['08:00', '16:00', '17:30', '20:00']);
  });
  test('R4', () => {
    const d = { ...by('น่าน'), legs: [{ min: 420, tz: 0 }] }; // ออก 08:00 ถึง 15:00
    expect(at(dayPlan(makePlan(d, Q), d, 0).window.start)).toBe('15:30');
  });
  test('วันนี้ 14 ก.พ. ของทริป 12-16 ก.พ. คือวันที่ 3', () => {
    expect(todayIndex(Q, '2027-02-14')).toBe(2);
    expect([todayIndex(Q, '2027-02-11'), todayIndex(Q, '2027-02-17')]).toEqual([-1, -1]);
  });
});

describe('S1 S2 การเสนอที่เที่ยว', () => {
  const areas = [...new Set(DEST.map(d => d.area))];
  test.each(areas)('%s: ได้ 3 ที่และอยู่ในพื้นที่ แม้งบน้อย', area => {
    const list = candidates(DEST, { ...Q, area, scope: by(names(candidates(DEST, { ...Q, area }))[0]).scope, budget: 100 });
    expect(firstOffer(list, Q).show).toHaveLength(3);
    expect(list.every(x => x.dest.area === area)).toBe(true);
    const t = list.map(x => x.total);
    expect(t).toEqual([...t].sort((a, b) => a - b)); // เกินมาก ถูกกว่ามาก่อน
  });
  test('ไม่ระบุภาค ไม่มีที่เกิน 120%', () => {
    const L = candidates(DEST, { ...Q, budget: 15000 });
    expect(L.length).toBeGreaterThan(0);
    expect(L.every(x => x.total <= 18000)).toBe(true);
  });
  test('ที่ตรงแนวมาก่อน ไม่ครบค่อยเติม', () => {
    const L = candidates(DEST, { ...Q, scope: 'abroad', area: 'ลาว', styles: ['ศิลปะ'] }).slice(0, 3);
    expect(L.map(x => x.styleMatch)).toEqual([true, false, false]);
  });
  test('สุ่มใหม่ไม่ซ้ำจนกว่าจะหมด', () => {
    for (let s = 1; s < 50; s++) for (const q of [Q, { ...Q, area: 'ญี่ปุ่น' }]) {
      const rnd = seeded(s), list = candidates(DEST, q);
      let o = firstOffer(list, q, rnd), seen = new Set(o.show);
      while (seen.size < list.length) {
        o = nextOffer(list, o, q, rnd);
        const fresh = o.show.filter(i => !seen.has(i));
        expect(fresh.length).toBe(Math.min(3, list.length - seen.size));
        expect(new Set(o.show).size).toBe(3);
        o.show.forEach(i => seen.add(i));
      }
      expect(nextOffer(list, { ...o, seen: list.map(x => x.dest.id) }, q, rnd).show).toHaveLength(3);
    }
  });
  test('ค้นซ้ำด้วยเงื่อนไขเดิม ชุดแรกไม่เหมือนเดิมทุกครั้ง แต่ยังพอดีงบก่อน', () => {
    const list = candidates(DEST, Q), sets = new Set();
    for (let s = 1; s < 20; s++) {
      const o = firstOffer(list, Q, seeded(s * 7919));
      expect(o.show.every(id => list.find(x => x.dest.id === id).total <= Q.budget)).toBe(true);
      sets.add([...o.show].sort().join());
    }
    expect(sets.size).toBeGreaterThan(5);
  });
  test('คำแนะนำบอกเฉพาะสิ่งที่ช่วยได้', () => {
    expect(advice(DEST, { ...Q, budget: 1000 })).toEqual(['เพิ่มงบ']);
    expect(advice(DEST, { ...Q, endDate: Q.startDate })).toEqual(['เพิ่มวัน']);
    expect(advice(DEST, { ...Q, endDate: '2027-02-13', area: 'ญี่ปุ่น', scope: 'abroad' })).toEqual(['เพิ่มวัน หรือเปลี่ยนเวลาออกและกลับ', 'เปลี่ยนภาคหรือประเทศ']);
  });
  test('กรอกผิดบอกจุดที่ผิด', () => {
    const f = { ...Q, budget: '40,000' };
    expect(validateForm(f, DEST)).toEqual({});
    expect(validateForm({ ...f, budget: 'สี่หมื่น' }, DEST)).toHaveProperty('budget');
    expect(validateForm({ ...f, budget: '0' }, DEST)).toHaveProperty('budget');
    expect(validateForm({ ...f, endDate: '2027-02-10' }, DEST).dates).toMatch('วันกลับอยู่ก่อนวันไป');
    expect(validateForm({ ...f, endDate: f.startDate, departSlot: 'เช้า', returnSlot: 'ค่ำ' }, DEST)).toEqual({}); // วันเดียวกันได้
    expect(validateForm({ ...f, endDate: f.startDate, departSlot: 'ค่ำ', returnSlot: 'เช้า' }, DEST)).toHaveProperty('dates');
    expect(validateForm({ ...f, endDate: '2027-03-13' }, DEST)).toEqual({}); // 30 วัน
    expect(validateForm({ ...f, endDate: '2027-03-14' }, DEST)).toHaveProperty('dates');
    expect(validateForm({ ...f, area: 'ญี่ปุ่น', city: 'ลอนดอน' }, DEST)).toHaveProperty('city');
  });
});

describe('L2 งบ', () => {
  test('ขาดหมวดใด งบยังไม่ครบ ไม่นับเป็น 0', () => {
    const c = calcCost({ ticket: null, room: 1000, foodPerDay: 100, local: 0, entry: undefined }, { days: 3, people: 2 });
    expect(c.total).toBeNull();
    expect(c.missing).toEqual(['ตั๋วไปกลับ', 'ค่าเข้า']);
  });
  test('โฮสเทลถูกกว่าห้องเดี่ยว และแบบห้องมีผลเฉพาะไปคนเดียว', () => {
    const t = (people, roomType) => destinationCost(by('น่าน'), { ...Q, people, roomType }).total;
    expect(t(1, 'โฮสเทล')).toBeLessThan(t(1, 'ห้องเดี่ยวเล็ก'));
    expect(t(2, 'โฮสเทล')).toBe(t(2, 'ห้องปกติ'));
  });
});

describe('S3 แผนรายวัน', () => {
  test.each(['2027-02-13', '2027-02-14', '2027-02-15', '2027-02-16', '2027-02-18', '2027-03-13'])('ทุกที่ ทุกช่วงเวลา กลับ %s ไม่มีวันที่ผิด L6 เวลาไม่ย้อน และไม่มีสถานที่หาย', endDate => {
    let plans = 0, reserved = 0;
    for (const d of DEST) for (const departSlot of ['เช้า', 'บ่าย', 'ค่ำ']) for (const returnSlot of ['เช้า', 'บ่าย', 'ค่ำ']) {
        const q = { ...Q, departSlot, returnSlot, endDate }, p = makePlan(d, q);
        expect(p.items).toHaveLength(d.places.length);
        reserved += p.items.filter(t => t.status === 'reserve').length; plans++;
        for (let i = 0; i < tripDays(q); i++) {
          const { day, problems, places, window: w } = dayPlan(p, d, i);
          expect(problems).toEqual([]);
          if (!day) continue;
          expect(day.back).toBeLessThanOrEqual(places.some(x => x.nightMarket) ? 1320 : 1200);
          expect(day.back).toBeLessThanOrEqual(w.returnAt - 30);
          expect(day.stops[0].depart).toBeGreaterThanOrEqual(w.start);
          day.stops.slice(1).forEach((s, k) => {
            const prev = day.stops[k];
            expect(s.arrive).toBe(prev.depart + prev.drive);
            if (prev.end) expect(prev.depart).toBeGreaterThanOrEqual(Math.max(...['lunch', 'cafe', 'dinner'].map(k => prev[k]?.to ?? prev.end)));
          });
          expect(day.stops.filter(s => s.lunch || s.eatHere).length).toBeLessThanOrEqual(1);
        }
      }
    expect(plans).toBe(62 * 9);
    if (endDate === '2027-02-13') expect(reserved).toBeGreaterThan(0);
  });
  test('ที่ที่ใช้ทั้งวันได้วันของตัวเอง ไม่หลุดเป็นที่สำรอง', () => {
    expect(makePlan(by('กระบี่'), Q).items.every(t => t.status === 'in')).toBe(true);
  });
  test('ย้าย ข้าม เอากลับ แล้วเวลาคิดใหม่ ของเดิมไม่เปลี่ยน', () => {
    const d = by('ฟุกุโอกะ'), p = makePlan(d, Q), before = JSON.stringify(p), it = p.items[0];
    const moved = moveItem(p, 0, 1);
    expect(moved.items[0].day).toBe(it.day + 1);
    expect(dayPlan(moved, d, it.day + 1).places).toContain(d.places[0]);
    const skipped = skipItem(p, 0);
    expect(dayPlan(skipped, d, it.day).places).not.toContain(d.places[0]);
    expect(dayPlan(restoreItem(skipped, 0), d, it.day)).toEqual(dayPlan(p, d, it.day));
    expect(JSON.stringify(p)).toBe(before);
  });
  test('เอาที่สำรองกลับมาแล้วเกินเวลา เตือนแต่ไม่ห้าม', () => {
    const d = by('อุบลราชธานี'), p = makePlan(d, Q), r = p.items.find(t => t.status === 'reserve');
    const back = restoreItem(p, r.place), v = dayPlan(back, d, r.day);
    expect(v.places).toContain(d.places[r.place]);
    expect(v.problems.length).toBeGreaterThan(0);
  });
  test('ตั๋วออกก่อนขาก่อนหน้าถึง เตือน ลบแล้วกลับไปเป็นประมาณการ', () => {
    const d = by('คานาซาวะ'), p = makePlan(d, Q), t = setTicket(p, 'g1', parseClock('15:00'));
    expect(calcLegs(d, Q, false, t.tickets)[1].conflict).toBe(true);
    expect(calcLegs(d, Q, false, setTicket(p, 'g1', parseClock('16:30')).tickets)[1].conflict).toBe(false);
    expect(setTicket(t, 'g1', null)).toEqual(p);
  });
  test('ตั๋วหลังเที่ยงคืนนับเป็นวันถัดไป', () => {
    const L = calcLegs(by('คานาซาวะ'), Q, false, { g0: parseClock('18:00'), g1: parseClock('06:00') });
    expect([clock(L[0].arrive), clock(L[1].depart), L[1].conflict]).toEqual(['02:00 (+1 วัน)', '06:00 (+1 วัน)', false]);
  });
});

describe('เลี่ยงวันปิด', () => {
  const placeOf = (d, t) => d.places[t.place];
  test('ข้อความ "ปิดวันจันทร์" มี closedDays ตรงกัน และปิดบางร้านไม่ถูกกัน', () => {
    for (const p of DEST.flatMap(d => d.places)) expect(p.closedDays).toEqual(p.closed === 'ปิดวันจันทร์' ? [1] : undefined);
  });
  let reserved = 0;
  test.each([8, 9, 10, 11, 12, 13, 14])('ทุกที่ เริ่มทริปวันที่ %i ไม่มีแผนไหนวางตรงวันปิด', s => {
    for (const d of DEST) for (const len of [1, 2, 3, 4]) {
      const iso = n => `2027-02-${String(n).padStart(2, '0')}`;
      const p = makePlan(d, { ...Q, startDate: iso(s), endDate: iso(s + len) });
      for (const t of p.items) {
        if (t.status === 'in') expect(isClosed(p, placeOf(d, t), t.day)).toBe(false);
        else if (t.reason === 'closed') { reserved++; expect(placeOf(d, t).closedDays).toBeDefined(); }
      }
    }
  });
  test('มีบางที่ต้องสำรองเพราะวันปิดจริง', () => expect(reserved).toBeGreaterThan(0));
  test('ย้ายไปตรงวันปิด เตือนแต่ไม่ห้าม', () => {
    const d = by('ไถจง'), p = makePlan(d, Q), i = d.places.findIndex(x => x.closedDays); // จันทร์ 15 ก.พ. = วันที่ 4
    const v = dayPlan(moveItem(p, i, 3 - p.items[i].day), d, 3);
    expect(v.places).toContain(d.places[i]);
    expect(v.problems.join()).toMatch('ปิดวันจันทร์');
  });
});

test('L9 ที่พัก 3 แห่ง คนละแห่ง เหตุผลตรงข้อมูล', () => {
  for (const d of DEST) {
    const all = sampleHotels(d, Q), [near, close, top] = pickHotels(all, d.places, d.legs.at(-1));
    expect(new Set([near.id, close.id, top.id]).size).toBe(3);
    expect(near.hubMin).toBe(Math.min(...all.map(h => h.hubMin)));
    expect(top.score).toBe(Math.max(...all.map(h => h.score)));
  }
  const h = (id, hubMin, score) => ({ id, hubMin, score, minutesTo: { x: 10 } });
  expect(pickHotels([h('a', 1, 9), h('b', 5, 8), h('c', 9, 7)], [{ name: 'x' }], { mode: 'train', to: 'S' })[2].reason).toMatch('รองลงมา');
});

test('ลิงก์ Google Maps ครบทุกที่ตามลำดับ', () => {
  const u = new URL(dayRouteUrl(['ก', 'ข', 'ค', 'ง']));
  expect([u.searchParams.get('origin'), u.searchParams.get('waypoints'), u.searchParams.get('destination')]).toEqual(['ก', 'ข|ค', 'ง']);
  expect(new URL(dayRouteUrl(['ก', 'ข'], true)).searchParams.get('waypoints')).toBe('ก');
  expect(new URL(navigateUrl('วัดภูมินทร์')).searchParams.get('destination')).toBe('วัดภูมินทร์');
});
