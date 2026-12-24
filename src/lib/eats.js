// ร้านและคาเฟ่ที่มีที่มา แนะนำเฉพาะช่วงที่ร้านเปิดและเราอยู่ในเมือง
import { EAT_NEAR } from '../config.js';
import { weekday } from './time.js';

const KINDS = ['lunch', 'cafe', 'dinner'];
// คืน { lunch, cafe, dinner } ช่วงไหนไม่มีร้านที่เหมาะจะไม่มีค่า d = วันที่ของทริป ใช้สลับร้านไม่ให้ซ้ำทุกวัน
export function pickEats(eats, { day, free }, date, d) {
  const slots = [...free.before.slots, ...free.after.slots,
    ...(day?.stops ?? []).filter(s => s.place?.driveMin <= EAT_NEAR).flatMap(s => KINDS.filter(k => s[k]).map(kind => ({ kind, ...s[kind] })))];
  const out = {};
  for (const s of slots.sort((a, b) => a.from - b.from)) {
    const fit = eats.filter(e => e.kinds.includes(s.kind) && !e.closedDays?.includes(weekday(date)) && !Object.values(out).includes(e)
      && e.open.some(([a, b]) => s.from >= a && s.to <= b));
    if (fit.length) out[s.kind] = fit[d % fit.length];
  }
  return out;
}
