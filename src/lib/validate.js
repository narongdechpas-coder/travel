import { DAYS_MAX, DEPART_AT, RETURN_BY } from '../config.js';
import { tripDays } from './time.js';

export const parseBudget = s => {
  const t = String(s ?? '').replace(/[,\s]/g, '');
  return /^\d+$/.test(t) ? Number(t) : NaN;
};

// คืน { ช่อง: ข้อความ } ว่างเปล่าแปลว่าผ่าน
export function validateForm(f, destinations) {
  const e = {}, n = tripDays(f);
  if (!f.startDate || !f.endDate) e.dates = 'เลือกวันไปและวันกลับ';
  else if (n < 1) e.dates = 'วันกลับอยู่ก่อนวันไป แก้วันกลับ';
  else if (n === 1 && RETURN_BY[f.returnSlot] <= DEPART_AT[f.departSlot]) e.dates = 'ไปกลับวันเดียวกัน เวลากลับต้องหลังเวลาออก';
  else if (n > DAYS_MAX) e.dates = `เลือกไม่เกิน ${DAYS_MAX} วัน`;
  if (!(parseBudget(f.budget) > 0)) e.budget = 'ใส่งบเป็นตัวเลขมากกว่า 0';
  const city = f.city.trim();
  if (f.area && city && !destinations.some(d => d.area === f.area && d.name === city))
    e.city = `ไม่พบ "${city}" ใน${f.area} เลือกจากรายการหรือลบให้ว่าง`;
  return e;
}
