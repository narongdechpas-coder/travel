// เอาการแก้ที่ AI เสนอมาใส่แผน โค้ดเป็นคนตัดสินว่าทำได้จริงไหม ไม่เชื่อ AI เรื่องเวลาและวันปิด
import { BACK_BEFORE_RETURN } from '../config.js';
import { tripDays } from './time.js';
import { dayPlan } from './plan.js';

// ข้อมูลที่ส่งไปให้ server: สถานะแผน และช่วงเวลาที่ใช้ได้ของแต่ละวัน (นาทีจากเที่ยงคืน)
export const askBody = (plan, dest, text) => ({
  destId: dest.id, text, startDate: plan.query.startDate, endDate: plan.query.endDate,
  items: plan.items.map(({ place, day, status }) => ({ place, day, status })),
  days: [...Array(tripDays(plan.query)).keys()].map(d => {
    const { window: w } = dayPlan(plan, dest, d);
    return { from: Math.round(w.start), to: Math.round(Math.min(w.end, w.returnAt - BACK_BEFORE_RETURN)) };
  }),
});

// moves: [{ place, action: 'move' | 'skip', day }] คืน { plan, done, undone } เป็นข้อความที่โค้ดเขียนเอง
export function applyMoves(plan, dest, moves) {
  const n = tripDays(plan.query), byPlace = new Map(moves.map(m => [m.place, m]));
  const before = plan.items, name = t => dest.places[t.place].name;
  let items = before.map(t => {
    const m = byPlace.get(t.place);
    if (!m) return t;
    if (m.action === 'skip') return t.status === 'skip' ? t : { ...t, status: 'skip' };
    const ok = Number.isInteger(m.day) && m.day >= 0 && m.day < n;
    return !ok || (t.status === 'in' && t.day === m.day) ? t : { ...t, day: m.day, status: 'in' };
  });
  const problems = (list, d) => dayPlan({ ...plan, items: list }, dest, d).problems.length;
  const undone = [];
  // วันไหนมีปัญหาเพิ่มจากเดิม ถอนที่เพิ่งใส่เข้าวันนั้นทีละที่จนหมดปัญหา
  for (;;) {
    const at = items.findLastIndex((t, i) => t !== before[i] && t.status === 'in' && problems(items, t.day) > problems(before, t.day));
    if (at < 0) break;
    undone.push(`${name(items[at])} ใส่วันที่ ${items[at].day + 1} ไม่ได้ เวลาไม่พอหรือตรงวันปิด`);
    items = items.with(at, before[at]);
  }
  const done = items.flatMap((t, i) => (t === before[i] ? []
    : [t.status === 'skip' ? `ข้าม${name(t)}` : before[i].status === 'in' ? `ย้าย${name(t)} ไปวันที่ ${t.day + 1}` : `เอา${name(t)} มาใส่วันที่ ${t.day + 1}`]));
  return { plan: done.length ? { ...plan, items } : plan, done, undone };
}
