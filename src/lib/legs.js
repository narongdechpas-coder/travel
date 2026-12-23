// L4 เวลาขาไปขากลับ และ L5 วันเที่ยวที่เหลือ
import { DEPART_AT, RETURN_BY, TRANSFER_MIN, ARRIVE_HALF_DAY, LEAVE_HALF_DAY } from '../config.js';
import { tripDays } from './time.js';

// นาทีของขาไปนับจากเที่ยงคืนวันแรก ขากลับนับจากเที่ยงคืนวันสุดท้าย เป็นเวลาท้องถิ่นของแต่ละจุด
export function calcLegs(dest, q, isReturn = false, tickets = {}) {
  const list = isReturn
    ? [...dest.legs].reverse().map(l => real(l, 'back') ?? { ...l, from: l.to, to: l.from, tz: -l.tz })
    : dest.legs.map(l => real(l, 'out') ?? l);
  const total = list.reduce((a, l) => a + l.min + l.tz, 0) + TRANSFER_MIN * (list.length - 1);
  let next = isReturn ? RETURN_BY[q.returnSlot] - total : DEPART_AT[q.departSlot];
  // มีเที่ยวบินจริง: ขาไปเริ่มจากเวลาบิน ขากลับคิดย้อนจากเวลาบินให้ช่วงก่อนหน้ามาทัน
  const f = list.findIndex(l => l.flight);
  if (f >= 0) next = list[f].flight.depart - list.slice(0, f).reduce((a, l) => a + l.min + l.tz + TRANSFER_MIN, 0);
  let prev = null;
  return list.map((l, i) => {
    const key = (isReturn ? 'r' : 'g') + i, hasTicket = key in tickets;
    const depart = hasTicket ? onDay(tickets[key], prev, next) : next;
    const arrive = depart + l.min + l.tz;
    const conflict = prev !== null && depart < prev;
    const wait = prev === null ? null : depart - prev;
    next = arrive + TRANSFER_MIN;
    prev = arrive;
    return { ...l, key, hasTicket, depart, arrive, conflict, wait };
  });
}

// เวลา สนามบิน และระยะเวลาจากเที่ยวบินจริงของขานั้น
function real(l, side) {
  const x = l.flight?.[side];
  return x && { ...l, from: x.fromName, to: x.toName, min: x.min, tz: x.tz, flight: x };
}

// ตั๋วมีแค่เวลา ไม่มีวันที่: ถ้าเวลาตั๋วเร็วกว่าขาก่อนหน้าเกิน 12 ชม. ถือว่าเป็นวันถัดไป
function onDay(time, prevArrive, estimate) {
  if (prevArrive === null) return Math.floor(estimate / 1440) * 1440 + time;
  const t = Math.floor(prevArrive / 1440) * 1440 + time;
  return prevArrive - t > 720 ? t + 1440 : t;
}

// ขากลับออกวันไหนของทริป (0 = วันที่ 1) รถนอนออกตั้งแต่วันก่อนวันกลับ
export const returnDay = (dest, q, tickets) =>
  Math.max(0, tripDays(q) - 1 + Math.floor(calcLegs(dest, q, true, tickets)[0].depart / 1440));

export const journeyMinutes = legs => legs.reduce((a, l) => a + l.min + (l.wait ?? 0), 0);

export function daysLeft(days, arrive, depart) {
  return Math.max(0, days - (arrive <= ARRIVE_HALF_DAY ? 0.5 : 1) - (depart >= LEAVE_HALF_DAY ? 0.5 : 1));
}
export const destinationDaysLeft = (dest, q) =>
  daysLeft(tripDays(q), calcLegs(dest, q).at(-1).arrive, calcLegs(dest, q, true)[0].depart);
