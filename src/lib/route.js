// L6 ตารางของวัน, L7 มื้อเที่ยง, L8 เวลาขับรถ
import { DAY_START, DAY_END, DAY_END_NIGHT_MARKET, READY_AFTER_ARRIVE, BACK_BEFORE_RETURN, PLACES_PER_DAY, LUNCH } from '../config.js';
import { clock } from './time.js';

// เวลาขับรถระหว่างสถานที่ ประมาณจากระยะห่างที่พัก (ข้อมูลสมมติ) M2 เปลี่ยนเป็น Google Routes
export const driveBetween = (a, b) => Math.max(10, Math.round(((a.driveMin + b.driveMin) * 0.6) / 5) * 5);

// places เรียงตามลำดับที่จะไป คืนรายการจุดแวะ จุดแรกและจุดสุดท้ายคือที่พัก
export function buildDay(places, { start = DAY_START, between = driveBetween } = {}) {
  if (!places.length) return null;
  const stops = [{ home: true }];
  let t = start, ate = false, at = null;
  // ออกจากสถานที่ช่วงมื้อเที่ยงให้พักก่อน ถ้าต้องรอที่ถัดไปเปิดก็พักระหว่างรอ
  const leave = earliest => {
    if (at && !ate && t <= LUNCH.to && Math.max(t, earliest) >= LUNCH.from) {
      const from = Math.max(t, LUNCH.from);
      stops.at(-1).lunch = { from, to: from + LUNCH.min };
      t = from + LUNCH.min;
      ate = true;
    }
    return Math.max(t, earliest);
  };
  for (const p of places) {
    const drive = at ? between(at, p) : p.driveMin;
    const depart = leave((p.openFrom ?? 0) - drive);
    Object.assign(stops.at(-1), { depart, drive });
    const arrive = depart + drive;
    t = arrive + p.stayMin;
    const stop = { place: p, arrive, end: t };
    if (!ate && arrive < LUNCH.eatHereBefore && t > LUNCH.to) { stop.eatHere = true; ate = true; }
    stops.push(stop);
    at = p;
  }
  const depart = leave(0);
  Object.assign(stops.at(-1), { depart, drive: at.driveMin });
  stops.push({ home: true, arrive: depart + at.driveMin });
  return { stops, back: stops.at(-1).arrive };
}

// เวลาที่ใช้ได้ของวันที่ d: arriveAt นับจากเที่ยงคืนวันแรก leaveAt นับจากเที่ยงคืนวันแรกเช่นกัน
export function dayWindow(d, arriveAt, leaveAt, hasNightMarket = false) {
  return {
    start: Math.max(DAY_START, arriveAt + READY_AFTER_ARRIVE - d * 1440),
    end: hasNightMarket ? DAY_END_NIGHT_MARKET : DAY_END,
    returnAt: leaveAt - d * 1440,
  };
}

// ปัญหาของวันนั้น ว่าง = ใช้ได้ตาม L6
export function dayProblems(day, count, w) {
  if (!day) return [];
  const out = [];
  if (day.back > w.returnAt - BACK_BEFORE_RETURN)
    out.push(`กลับถึงที่พัก ${clock(day.back)} แต่ขากลับออก ${clock(w.returnAt)} ย้ายหรือข้ามบางที่`);
  if (day.back > w.end) out.push(`กลับถึงที่พัก ${clock(day.back)} เกิน ${clock(w.end)} ย้ายหรือข้ามบางที่`);
  if (count > PLACES_PER_DAY) out.push(`วันนี้มี ${count} แห่ง เกิน ${PLACES_PER_DAY} แห่ง`);
  return out;
}
