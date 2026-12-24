// สร้างและแก้แผน ทุกฟังก์ชันคืนแผนใหม่ ไม่แก้ของเดิม
import { addDays, tripDays, weekday, weekdayName } from './time.js';
import { calcLegs } from './legs.js';
import { buildDay, dayWindow, dayProblems } from './route.js';

export const PLAN_VERSION = 1;
// status: in = อยู่ในแผน, skip = ข้าม, reserve = ที่สำรอง
const itemsOf = (plan, dest, d) => plan.items.filter(t => t.day === d && t.status === 'in')
  .sort((a, b) => (dest.places[a.place].openFrom ?? 0) - (dest.places[b.place].openFrom ?? 0) || a.place - b.place);

// วันปิด: closedDays คือวันที่ปิดทั้งแห่ง (0 = อาทิตย์) ปิดแค่บางร้านหรือไม่พบข้อมูลจะไม่มีค่านี้ จึงไม่กัน
// closedSpans คือช่วงที่ปิดยาว 'MM-DD' = ทุกปี 'YYYY-MM-DD' = ครั้งเดียว
const onDate = (plan, d) => addDays(plan.query.startDate, d);
const inSpan = (place, date) => !!place.closedSpans?.some(([from, to]) => { const x = date.slice(-from.length); return x >= from && x <= to; });
export const isClosed = (plan, place, d) => inSpan(place, onDate(plan, d)) || !!place.closedDays?.includes(weekday(onDate(plan, d)));

export function dayPlan(plan, dest, d) {
  const q = plan.query, n = tripDays(q), items = itemsOf(plan, dest, d), places = items.map(t => dest.places[t.place]);
  const w = dayWindow(d, calcLegs(dest, q, false, plan.tickets).at(-1).arrive,
    (n - 1) * 1440 + calcLegs(dest, q, true, plan.tickets)[0].depart, places.some(p => p.nightMarket));
  const day = buildDay(places, { start: w.start });
  const closed = places.filter(p => isClosed(plan, p, d))
    .map(p => (inSpan(p, onDate(plan, d)) ? `${p.name} ปิดยาวช่วงนี้ ข้ามไปก่อน` : `${p.name} ปิดวัน${weekdayName(weekday(onDate(plan, d)))} ย้ายไปวันอื่นหรือข้าม`));
  const timing = dayProblems(day, items.length, w);
  return { items, places, day, window: w, timing, problems: [...closed, ...timing] };
}

// วางลงวันที่เวลาพอและไม่ตรงวันปิด เริ่มจากวันกลางทริปที่ว่างสุด ใส่ไม่ลงเป็นที่สำรอง
export function makePlan(dest, query) {
  const n = tripDays(query), middle = [...Array(n).keys()].slice(1, -1);
  const plan = { version: PLAN_VERSION, destId: dest.id, query, items: [], tickets: {}, hotel: null, packed: [] };
  // วางที่ที่ใช้เวลานานก่อน ไม่ให้ที่สั้นๆ แย่งวันเต็มไป
  const time = i => dest.places[i].stayMin + dest.places[i].driveMin * 2;
  const longFirst = [...dest.places.keys()].sort((a, b) => time(b) - time(a) || a - b);
  longFirst.forEach(i => {
    const count = d => plan.items.filter(t => t.day === d && t.status === 'in').length;
    const order = [...middle.toSorted((a, b) => count(a) - count(b) || a - b), 0, n - 1];
    const item = { place: i, day: order[0], status: 'in' };
    plan.items.push(item);
    if (!order.some(d => { item.day = d; return !dayPlan(plan, dest, d).problems.length; }))
{
      // เวลาพอบางวันแต่วันนั้นปิด = สำรองเพราะวันปิด
      const closed = order.some(d => { item.day = d; return !dayPlan(plan, dest, d).timing.length; });
      Object.assign(item, { day: order[0], status: 'reserve', reason: closed ? 'closed' : 'time' });
    }
  });
  plan.items.sort((a, b) => a.place - b.place);
  return plan;
}

const editItem = (plan, place, change) => ({ ...plan, items: plan.items.map(t => (t.place === place ? { ...t, ...change(t) } : t)) });
export const moveItem = (plan, place, by) => {
  const last = tripDays(plan.query) - 1;
  return editItem(plan, place, t => ({ day: Math.min(last, Math.max(0, t.day + by)) }));
};
export const skipItem = (plan, place) => editItem(plan, place, () => ({ status: 'skip' }));
export const restoreItem = (plan, place) => editItem(plan, place, () => ({ status: 'in' }));
export function setTicket(plan, key, minutes) {
  const tickets = { ...plan.tickets };
  if (minutes === null) delete tickets[key]; else tickets[key] = minutes;
  return { ...plan, tickets };
}
