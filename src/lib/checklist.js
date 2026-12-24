// รายการที่ต้องเช็กก่อนไป: ที่เที่ยวในแผน และร้านที่แอปแนะนำในแผนนี้
import { pickEats } from './eats.js';
import { dayPlan } from './plan.js';
import { addDays, tripDays } from './time.js';

// key มีวันที่ด้วย ย้ายวันแล้วต้องเช็กใหม่
// วันที่ผ่านไปแล้วไม่ต้องเช็ก
export function spotsOf(plan, dest, today = '') {
  const eats = new Map(), places = [];
  for (let d = 0; d < tripDays(plan.query); d++) {
    const date = addDays(plan.query.startDate, d), v = dayPlan(plan, dest, d);
    if (date < today) continue;
    for (const t of v.items) places.push({ kind: 'place', index: t.place, dates: [date] });
    for (const e of Object.values(pickEats(dest.eats, v, date, d))) { const i = dest.eats.indexOf(e); eats.set(i, [...(eats.get(i) ?? []), date]); }
  }
  return [...places, ...[...eats].map(([index, dates]) => ({ kind: 'eat', index, dates }))]
    .map(s => ({ ...s, key: `${dest.id}/${s.kind}/${s.index}/${s.dates.join()}`, name: (s.kind === 'eat' ? dest.eats : dest.places)[s.index].name }));
}
