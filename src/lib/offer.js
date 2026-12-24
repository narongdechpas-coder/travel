// L1, L1.1, L3 เลือกที่เที่ยวมาเสนอ
import { OFFER_COUNT, OVER_BUDGET_PERCENT } from '../config.js';
import { destinationCost } from './cost.js';
import { destinationDaysLeft } from './legs.js';
import { tripDays } from './time.js';

const withinLimit = (total, budget) => total * 100 <= budget * OVER_BUDGET_PERCENT;

// เสนอไหม เมื่อไม่ได้ระบุเมือง (งบยังไม่ครบส่ง total เป็น null จะไม่ตัดออกด้วยงบ)
export const isOffered = ({ total, budget, areaChosen, left }) =>
  left >= 1 && (areaChosen || total === null || withinLimit(total, budget));

export function evaluate(dest, q) {
  const cost = destinationCost(dest, q);
  const styleHits = q.styles.filter(s => dest.styles.includes(s)).length;
  return {
    dest, cost, total: cost.total,
    diff: cost.total === null ? null : q.budget - cost.total, // บวก = เหลือ ลบ = เกิน
    left: destinationDaysLeft(dest, q),
    styleHits, styleMatch: !q.styles.length || styleHits > 0,
  };
}

// ที่ที่มีประกาศเตือน (caution) ไม่สุ่มให้ ค้นชื่อเองยังเจอ
const inScope = (d, q) => !d.caution && (!q.scope || d.scope === q.scope) && (!q.area || d.area === q.area);
// 0 = พอดีงบ, 1 = เกินไม่เกิน 120%, 2 = เกินกว่านั้น, 3 = งบยังไม่ครบ
const tier = (x, q) => (x.total === null ? 3 : x.total <= q.budget ? 0 : withinLimit(x.total, q.budget) ? 1 : 2);

// ตรงแนวก่อน แล้วพอดีงบก่อน ที่เกิน 120% ถูกกว่ามาก่อน นอกนั้นตรงหลายแนวมาก่อน
const rank = q => (a, b) => b.styleMatch - a.styleMatch || tier(a, q) - tier(b, q)
  || (tier(a, q) === 2 ? a.total - b.total : b.styleHits - a.styleHits);

// ทุกที่ที่เข้าเงื่อนไข เรียงแล้ว
export function candidates(destinations, q) {
  return destinations.filter(d => inScope(d, q)).map(d => evaluate(d, q))
    .filter(x => isOffered({ total: x.total, budget: q.budget, areaChosen: !!q.area, left: x.left }))
    .sort(rank(q));
}

const shuffle = (a, rnd) => a.map(x => [rnd(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);

// ชุดแรก: ที่ที่อันดับเท่ากันสลับให้ จะได้ไม่เจอ 3 ที่เดิมทุกครั้งที่ค้น
export function firstOffer(list, q, rnd = Math.random) {
  const show = shuffle(list, rnd).sort(rank(q)).slice(0, OFFER_COUNT).map(x => x.dest.id);
  return { show, seen: show, repeated: false };
}

// สุ่มใหม่: ไม่ซ้ำกับที่เคยขึ้น จนกว่าจะหมด แล้วจึงเริ่มรอบใหม่
export function nextOffer(list, { show, seen }, q, rnd = Math.random) {
  const order = L => {
    const ok = L.filter(x => tier(x, q) !== 2), over = L.filter(x => tier(x, q) === 2); // เกินมากให้ถูกกว่ามาก่อน
    return [...shuffle(ok, rnd), ...over].sort((a, b) => b.styleMatch - a.styleMatch);
  };
  let pick = order(list.filter(x => !seen.includes(x.dest.id))).slice(0, OFFER_COUNT);
  const repeated = pick.length < OFFER_COUNT;
  if (repeated) {
    const old = list.filter(x => seen.includes(x.dest.id));
    pick = [...pick,
      ...order(old.filter(x => !show.includes(x.dest.id))),
      ...order(old.filter(x => show.includes(x.dest.id)))].slice(0, OFFER_COUNT);
  }
  const ids = pick.map(x => x.dest.id);
  const next = list.filter(x => ids.includes(x.dest.id)).map(x => x.dest.id);
  return { show: next, seen: repeated ? next : [...seen, ...next], repeated };
}

// คำแนะนำเมื่อได้ไม่ครบ 3 บอกเฉพาะสิ่งที่ปรับแล้วช่วยได้จริง
export function advice(destinations, q) {
  const all = destinations.filter(d => inScope(d, q)).map(d => evaluate(d, q));
  const tips = [];
  if (all.some(x => x.left < 1)) tips.push(tripDays(q) > 1 ? 'เพิ่มวัน หรือเปลี่ยนเวลาออกและกลับ' : 'เพิ่มวัน'); // วันเดียวเหลือ 0 วันเสมอตาม L5
  if (!q.area && all.some(x => x.left >= 1 && x.total !== null && !withinLimit(x.total, q.budget))) tips.push('เพิ่มงบ');
  if (q.scope) tips.push('เปลี่ยนภาคหรือประเทศ');
  if (q.mode) tips.push('เปลี่ยนวิธีเดินทาง');
  return tips;
}
