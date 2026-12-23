// L2 งบรวม และ L2.1 งบยังไม่ครบ
import { PEOPLE_PER_ROOM, ROOM_FACTOR, ROOM_DEFAULT } from '../config.js';
import { tripDays } from './time.js';

export const roomFactor = q => (q.people === 1 ? ROOM_FACTOR[q.roomType ?? ROOM_DEFAULT] : 1);

// cost = { ticket, room, foodPerDay, local, entry } หน่วยบาท room คือราคาต่อห้อง (หรือต่อเตียง) ต่อคืน
export function calcCost(cost, { days, people }) {
  const rooms = Math.ceil(people / PEOPLE_PER_ROOM);
  const has = v => typeof v === 'number' && Number.isFinite(v);
  const parts = [
    ['ตั๋วไปกลับ', has(cost.ticket) ? cost.ticket : null],
    ['ที่พัก', has(cost.room) ? Math.round((cost.room * rooms * (days - 1)) / people) : null],
    ['อาหาร', has(cost.foodPerDay) ? cost.foodPerDay * days : null],
    ['รถในพื้นที่', has(cost.local) ? cost.local : null],
    ['ค่าเข้า', has(cost.entry) ? cost.entry : null],
  ].map(([name, amount]) => ({ name, amount }));
  const missing = parts.filter(p => p.amount === null).map(p => p.name);
  // ขาดหมวดใดหมวดหนึ่ง total เป็น null ห้ามนับเป็น 0
  return { parts, missing, total: missing.length ? null : parts.reduce((a, p) => a + p.amount, 0) };
}

// ราคาห้องของที่เที่ยวนี้ ถ้าเลือกที่พักแล้วส่ง roomPrice มาแทน
export function destinationCost(dest, q, roomPrice) {
  const base = dest.cost.room;
  const room = roomPrice ?? (typeof base === 'number' ? base * roomFactor(q) : null);
  return calcCost({ ...dest.cost, room }, { days: tripDays(q), people: q.people });
}
