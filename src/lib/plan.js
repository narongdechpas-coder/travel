// สร้างและแก้แผน ทุกฟังก์ชันคืนแผนใหม่ ไม่แก้ของเดิม
import { addDays, tripDays, weekday, weekdayName } from './time.js';
import { calcLegs } from './legs.js';
import { arrangeDay, dayWindow, freeSlots, lastMinute, waiting } from './route.js';
import { FREE_DAY, PLACES_PER_DAY } from '../config.js';

export const PLAN_VERSION = 1;
// status: in = อยู่ในแผน, skip = ข้าม, reserve = ที่สำรอง
const itemsOf = (plan, d) => plan.items.filter(t => t.day === d && t.status === 'in');

// วันปิด: closedDays คือวันที่ปิดทั้งแห่ง (0 = อาทิตย์) ปิดแค่บางร้านหรือไม่พบข้อมูลจะไม่มีค่านี้ จึงไม่กัน
// closedSpans คือช่วงที่ปิดยาว 'MM-DD' = ทุกปี 'YYYY-MM-DD' = ครั้งเดียว
const onDate = (plan, d) => addDays(plan.query.startDate, d);
const spanOn = (place, date) => place.closedSpans?.find(([from, to]) => { const x = date.slice(-from.length); return x >= from && x <= to; });
const inSpan = (place, date) => !!spanOn(place, date);
export const isClosed = (plan, place, d) => inSpan(place, onDate(plan, d)) || !!place.closedDays?.includes(weekday(onDate(plan, d)));

// ถึงปลายทางและออกจากปลายทางกี่โมง นับจากเที่ยงคืนวันแรก
const tripTimes = (plan, dest) => [calcLegs(dest, plan.query, false, plan.tickets).at(-1).arrive,
  (tripDays(plan.query) - 1) * 1440 + calcLegs(dest, plan.query, true, plan.tickets)[0].depart];
const windowOf = (times, d, places) => dayWindow(d, ...times, places.some(p => p.nightMarket));

export function dayPlan(plan, dest, d) {
  const listed = itemsOf(plan, d), found = listed.map(t => dest.places[t.place]);
  const w = windowOf(tripTimes(plan, dest), d, found);
  const { order, day, timing } = arrangeDay(found, w);
  const items = order.map(i => listed[i]), places = order.map(i => found[i]);
  const closed = places.filter(p => isClosed(plan, p, d))
    .map(p => { const span = spanOn(p, onDate(plan, d)); return span ? (span[0] === span[1] ? `${p.name} ปิดวันหยุดราชการ ย้ายไปวันอื่นหรือข้าม` : `${p.name} ปิดยาวช่วงนี้ ข้ามไปก่อน`) : `${p.name} ปิดวัน${weekdayName(weekday(onDate(plan, d)))} ย้ายไปวันอื่นหรือข้าม`; });
  return { items, places, day, window: w, timing, free: freeSlots(day, w), problems: [...closed, ...timing] };
}

// วันหนึ่งดีแค่ไหน ยิ่งน้อยยิ่งดี: อยากได้วันละ 2-3 แห่ง หรือแห่งเดียวที่ใช้เวลาเกินครึ่งวัน และขับรถน้อย
function dayCost(places, w, r) {
  const room = lastMinute(w) - w.start, used = r.day.back - r.day.stops[0].depart - waiting(r.day), n = places.length;
  const driving = r.day.stops.reduce((sum, s) => sum + (s.drive ?? 0), 0);
  return (n === 1 && used < room / 2 && room - used > 120 ? 3 : 0) + (n > 3 ? 1 : 0) + r.score / 120 + driving / 100;
}

// รวมที่เที่ยวเป็นวันละ 2-3 แห่ง ไม่ลงวันปิด วันว่างไปอยู่ท้ายทริป ใส่ไม่ลงเป็นที่สำรอง
// old = แผนเดิม ใช้ตอนจัดวันใหม่ ที่ที่ข้ามไว้ยังข้าม
export function makePlan(dest, query, old = null) {
  const n = tripDays(query), places = dest.places;
  const plan = { version: PLAN_VERSION, destId: dest.id, query, items: [], tickets: {}, hotel: null, packed: [], ...old };
  const skipped = i => old?.items.find(t => t.place === i && t.status === 'skip');
  const ids = [...places.keys()].filter(i => !skipped(i)), full = (1 << ids.length) - 1;
  const pick = mask => ids.filter((_, k) => mask & (1 << k));
  const times = tripTimes(plan, dest);
  // ย่านไกล (zone) ไปให้ครบในวันเดียว แยกวันเท่ากับขับซ้ำ
  const zones = ids.map(i => places[i].zone).filter(Boolean);
  const split = list => new Set(list.map(p => p.zone).filter(z => z && list.filter(p => p.zone === z).length < zones.filter(x => x === z).length)).size * 2;
  const memo = new Map(); // วันกลางทริปเวลาเท่ากัน คิดครั้งเดียว
  const arrange = (mask, d) => {
    const [arrive, back] = times, key = `${mask}/${Math.max(0, arrive - d * 1440)}/${Math.min(back - d * 1440, 1500)}`;
    // ตัดที่ออกหนึ่งแห่งแล้วยังไม่ลงตัว ชุดเต็มก็ไม่ลงตัว (เว้นตลาดกลางคืน เพราะทำให้กลับดึกได้)
    if (!memo.has(key) && ids.some((i, k) => mask & (1 << k) && mask !== 1 << k && !places[i].nightMarket && !arrange(mask & ~(1 << k), d).ok)) memo.set(key, { ok: false, cost: Infinity });
    if (!memo.has(key)) { const list = pick(mask).map(i => places[i]), w = windowOf(times, d, list), r = arrangeDay(list, w); memo.set(key, { ok: !r.timing.length, cost: r.timing.length ? Infinity : dayCost(list, w, r) + split(list) }); }
    return memo.get(key);
  };
  const groups = [];
  for (let m = 1; m <= full; m++) if (pick(m).length <= PLACES_PER_DAY) groups.push(m);
  // best[mask] = วิธีที่ถูกที่สุดที่ใส่ที่ใน mask ไปแล้วจนถึงวันนี้
  const roomy = [...Array(n).keys()].filter(d => { const w = windowOf(times, d, []); return lastMinute(w) - w.start >= FREE_DAY; });
  let best = new Map([[0, { cost: 0, days: [] }]]);
  for (let d = 0; d < n; d++) {
    const shut = ids.reduce((mask, i, k) => (isClosed(plan, places[i], d) ? mask | (1 << k) : mask), 0);
    const open = groups.filter(m => !(m & shut) && arrange(m, d).ok);
    const next = new Map(best);
    for (const [mask, s] of best) for (const m of open) {
      if (mask & m) continue;
      // เว้นวันว่างไว้กลางทริปหรือวันแรกไม่ดีเท่าว่างท้ายทริป
      const gap = roomy.filter(x => x < d && x > (s.days.at(-1)?.[0] ?? -1)).length;
      const cost = s.cost + arrange(m, d).cost + gap * 0.7 + d * 0.01, was = next.get(mask | m);
      if (!was || cost < was.cost) next.set(mask | m, { cost, days: [...s.days, [d, m]] });
    }
    best = next;
  }
  const size = mask => pick(mask).length;
  const [, win] = [...best].reduce((a, b) => (size(b[0]) > size(a[0]) || (size(b[0]) === size(a[0]) && b[1].cost < a[1].cost) ? b : a));
  const spare = Math.min(1, n - 1); // ที่สำรองพักไว้วันที่ 2
  plan.items = [...places.keys()].map(i => {
    if (skipped(i)) return skipped(i);
    const bit = 1 << ids.indexOf(i), day = win.days.find(([, m]) => m & bit)?.[0];
    if (day !== undefined) return { place: i, day, status: 'in' };
    // เวลาพอบางวันแต่วันนั้นปิด = สำรองเพราะวันปิด
    const closed = [...Array(n).keys()].some(d => arrange(bit, d).ok && isClosed(plan, places[i], d));
    return { place: i, day: spare, status: 'reserve', reason: closed ? 'closed' : 'time' };
  });
  return plan;
}

export const sameDays = (a, b) => a.items.every((t, i) => t.day === b.items[i].day && t.status === b.items[i].status);
const placed = plan => plan.items.filter(t => t.status === 'in').length;
// วันที่มีเวลาแต่ไม่มีที่เที่ยว และจำนวนวันน้อยที่สุดที่ยังไปได้ครบเท่าเดิม (null = ลดไม่ได้)
export function spareDays(plan, dest) {
  const n = tripDays(plan.query);
  const free = [...Array(n).keys()].filter(d => { const { items, window: w } = dayPlan(plan, dest, d); return !items.length && lastMinute(w) - w.start >= FREE_DAY; });
  if (!free.length || !placed(plan)) return { free, enough: null };
  for (let m = 1; m < n; m++) {
    const p = makePlan(dest, { ...plan.query, endDate: addDays(plan.query.startDate, m - 1) }, { items: plan.items.filter(t => t.status === 'skip') });
    if (placed(p) >= placed(plan)) return { free, enough: m };
  }
  return { free, enough: null };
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
