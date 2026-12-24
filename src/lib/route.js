// L6 ตารางของวัน, L7 มื้อเที่ยง, L8 เวลาขับรถ และช่วงคาเฟ่กับมื้อเย็น
import { DAY_START, DAY_END, DAY_END_NIGHT_MARKET, READY_AFTER_ARRIVE, BACK_BEFORE_RETURN, PLACES_PER_DAY, LUNCH, CAFE, DINNER, EVENING_FROM, ROAD_FACTOR, ZONE_DRIVE } from '../config.js';
import { clock } from './time.js';

// เวลาขับรถระหว่างสถานที่ ประมาณจากระยะห่างที่พัก (ข้อมูลสมมติ)
// dir = ทิศจากตัวเมืองเป็นองศา (เหนือ 0 ตะวันออก 90) เมืองที่มี dir คิดตามทิศ ไม่ใช่เอาระยะมาเฉลี่ย
export function driveBetween(a, b) {
  const round = m => Math.max(10, Math.round(m / 5) * 5);
  if (a.zone && a.zone === b.zone) return ZONE_DRIVE;
  if (a.dir === undefined && b.dir === undefined) return round((a.driveMin + b.driveMin) * 0.6);
  if (a.dir === undefined || b.dir === undefined) return round(Math.max(a.driveMin, b.driveMin));
  const angle = ((a.dir - b.dir) * Math.PI) / 180;
  return round(ROAD_FACTOR * Math.sqrt(a.driveMin ** 2 + b.driveMin ** 2 - 2 * a.driveMin * b.driveMin * Math.cos(angle)));
}

const inEvening = p => /^เย็น/.test(p.best ?? '');
const inMorning = p => /^(เช้า(?!หรือ)|สาย|ก่อนเที่ยง)/.test(p.best ?? '');

// places เรียงตามลำดับที่จะไป คืนรายการจุดแวะ จุดแรกและจุดสุดท้ายคือที่พัก
// early = ออกได้เร็วสุดกี่โมง ใช้เมื่อที่แรกมี arriveBy (ต้องไปถึงแต่เช้า)
// cafe, dinner = แทรกช่วงพัก, evening = รอไปที่ที่ควรไปตอนเย็นให้ถึงราว 16:00
export function buildDay(places, { start = DAY_START, early = start, between = driveBetween, cafe = false, dinner = false, evening = false } = {}) {
  if (!places.length) return null;
  const stops = [{ home: true }];
  let t = places[0].arriveBy ? Math.max(early, Math.min(start, places[0].arriveBy - places[0].driveMin)) : start, ate = false, lunchEnd = -Infinity, rested = !cafe, at = null;
  const rest = (kind, from, min) => { stops.at(-1)[kind] = { from, to: from + min }; t = from + min; };
  // ออกจากสถานที่ช่วงมื้อเที่ยงให้พักก่อน ถ้าต้องรอที่ถัดไปเปิดก็พักระหว่างรอ คาเฟ่ช่วงบ่ายก็เช่นกัน
  const leave = earliest => {
    if (at && !ate && t <= LUNCH.to && Math.max(t, earliest) >= LUNCH.from) {
      rest('lunch', Math.max(t, LUNCH.from), LUNCH.min);
      ate = true; lunchEnd = t;
    }
    const from = Math.max(t, CAFE.from, lunchEnd + CAFE.afterLunch);
    if (at && !rested && from <= CAFE.to && Math.max(t, earliest) >= from) { rest('cafe', from, CAFE.min); rested = true; }
    return Math.max(t, earliest);
  };
  for (const p of places) {
    const drive = at ? between(at, p) : p.driveMin;
    const fit = arrive => p.open?.find(([from, to]) => Math.max(arrive, from) + p.stayMin <= to);
    const lastEnd = p.open?.at(-1)[1] ?? Infinity;
    let earliest = (p.openFrom ?? 0) - drive;
    if (evening && inEvening(p)) earliest = Math.max(earliest, Math.min(EVENING_FROM, lastEnd - p.stayMin) - drive);
    let depart = leave(earliest);
    // ไปถึงก่อนเปิดให้รอ พักระหว่างรอแล้วเวลาเลื่อน จึงดูซ้ำจนนิ่ง
    for (let w; (w = fit(depart + drive)) && depart + drive < w[0];) depart = leave(w[0] - drive);
    Object.assign(stops.at(-1), { depart, drive });
    const arrive = depart + drive;
    t = arrive + p.stayMin;
    const stop = { place: p, arrive, end: t };
    if (p.open && !fit(arrive)) stop.shut = true;
    if (!ate && arrive < LUNCH.eatHereBefore && t > LUNCH.to) { stop.eatHere = true; ate = true; }
    if (p.nightMarket && t > DINNER.from) stop.dinnerHere = true;
    stops.push(stop);
    at = p;
  }
  let depart = leave(0);
  if (dinner && t >= DINNER.last && !stops.some(s => s.dinnerHere)) { rest('dinner', t, DINNER.min); depart = t; }
  Object.assign(stops.at(-1), { depart, drive: at.driveMin });
  stops.push({ home: true, arrive: depart + at.driveMin });
  return { stops, back: stops.at(-1).arrive };
}

// เวลาที่ใช้ได้ของวันที่ d: arriveAt นับจากเที่ยงคืนวันแรก leaveAt นับจากเที่ยงคืนวันแรกเช่นกัน
export function dayWindow(d, arriveAt, leaveAt, hasNightMarket = false) {
  const ready = arriveAt + READY_AFTER_ARRIVE - d * 1440;
  return {
    start: Math.max(DAY_START, ready), early: Math.max(0, ready),
    end: hasNightMarket ? DAY_END_NIGHT_MARKET : DAY_END,
    returnAt: leaveAt - d * 1440,
  };
}
export const lastMinute = w => Math.min(w.end, w.returnAt - BACK_BEFORE_RETURN);

const hoursText = open => open.map(([a, b]) => `${clock(a)} ถึง ${b === 1440 ? '24:00' : clock(b)}`).join(' และ ');
// ปัญหาของวันนั้น ว่าง = ใช้ได้ตาม L6
export function dayProblems(day, count, w) {
  if (!day) return [];
  const out = day.stops.filter(s => s.shut).map(s => s.place.arriveBy ? `${s.place.name} ต้องไปถึงไม่เกิน ${clock(s.place.open.at(-1)[1] - s.place.stayMin)} ย้ายหรือข้าม` : `${s.place.name} เปิด ${hoursText(s.place.open)} เวลาไม่ลงตัว ย้ายหรือข้าม`);
  if (day.back > w.returnAt - BACK_BEFORE_RETURN)
    out.push(`กลับถึงที่พัก ${clock(day.back)} แต่ขากลับออก ${clock(w.returnAt)} ย้ายหรือข้ามบางที่`);
  if (day.back > w.end) out.push(`กลับถึงที่พัก ${clock(day.back)} เกิน ${clock(w.end)} ย้ายหรือข้ามบางที่`);
  if (count > PLACES_PER_DAY) out.push(`วันนี้มี ${count} แห่ง เกิน ${PLACES_PER_DAY} แห่ง`);
  return out;
}

const orders = list => (list.length < 2 ? [list] : list.flatMap((x, i) => orders(list.toSpliced(i, 1)).map(r => [x, ...r])));
// นาทีที่รอเฉยๆ ระหว่างจุดแวะ ไม่นับช่วงกินและพัก
export const idleAt = s => (s.place ? ['lunch', 'cafe', 'dinner'].reduce((left, k) => left - (s[k] ? s[k].to - s[k].from : 0), s.depart - s.end) : 0);
export const waiting = day => day.stops.reduce((sum, s) => sum + idleAt(s), 0);
const misfits = day => day.stops.filter(s => s.place && ((inMorning(s.place) && s.arrive > 720) || (inEvening(s.place) && s.arrive < 900))).length;

// ลองทุกลำดับ แล้วเลือกวันที่ไม่มีปัญหา ไปถูกช่วงเวลา และรอน้อย คืน { order, day, timing, score }
export function arrangeDay(places, w) {
  const all = [...places.keys()];
  if (!all.length) return { order: [], day: null, timing: [], score: 0 };
  let best = null;
  // ลองแบบมีช่วงพักครบก่อน ช่วงไหนไม่ได้ใช้ก็ไม่ต้องลองแบบไม่มี
  const attempt = (order, use) => {
    const day = buildDay(order.map(i => places[i]), { start: w.start, early: w.early, ...use }), timing = dayProblems(day, all.length, w);
    const has = k => (day.stops.some(s => s[k]) ? 1 : 0);
    const idle = waiting(day) + (all.length > 1 ? Math.max(0, day.stops[0].depart - w.start) : 0);
    const score = timing.length * 1000 + misfits(day) * 60 + idle * 0.5 + day.back * 0.01 - has('cafe') * 30 - has('dinner') * 20;
    if (!best || score < best.score) best = { order, day, timing, score };
    return has;
  };
  // เกิน 6 แห่งลองทุกลำดับไม่ไหว และเกินเพดานต่อวันอยู่แล้ว
  for (const order of all.length > 6 ? [all] : orders(all)) for (const evening of places.some(inEvening) ? [true, false] : [false]) {
    const has = attempt(order, { evening, cafe: true, dinner: true });
    if (has('cafe')) attempt(order, { evening, cafe: false, dinner: true });
    if (has('dinner')) attempt(order, { evening, cafe: true, dinner: false });
    if (has('cafe') && has('dinner')) attempt(order, { evening, cafe: false, dinner: false });
  }
  return best;
}

// ช่วงกินและพักก่อนออกจากที่พัก และหลังกลับถึงที่พักหรือของวันที่ไม่มีที่เที่ยว
export function freeSlots(day, w) {
  const used = new Set(['lunch', 'cafe', 'dinner'].filter(k => day?.stops.some(s => s[k] || (k === 'lunch' && s.eatHere) || (k === 'dinner' && s.dinnerHere))));
  const fill = (from, to) => {
    let t = from;
    const out = [], add = (kind, at, last, min) => {
      const x = Math.max(t, at);
      if (used.has(kind) || x > last || x + min > to) return;
      out.push({ kind, from: x, to: x + min }); used.add(kind); t = x + min;
    };
    add('lunch', LUNCH.from, LUNCH.to, LUNCH.min);
    add('cafe', Math.max(CAFE.from, out.length ? t + CAFE.afterLunch : 0), CAFE.to, CAFE.min);
    add('dinner', DINNER.from, DAY_END, DINNER.min);
    return { from, to, slots: out };
  };
  const before = fill(w.start, day ? day.stops[0].depart : w.start);
  return { before, after: fill(day?.back ?? w.start, lastMinute(w)) };
}
