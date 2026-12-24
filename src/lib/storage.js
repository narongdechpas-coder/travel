// M1 เก็บแผนล่าสุดแผนเดียวใน browser เครื่องนี้ (M4 ย้ายไป Supabase)
import { PLAN_VERSION } from './plan.js';
import { tripDays } from './time.js';
const load = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

export const savePlan = plan => save('pnd.plan', plan);
export const loadPlan = destinations => {
  const p = load('pnd.plan');
  const dest = destinations.find(d => d.id === p?.destId);
  if (p?.version !== PLAN_VERSION || !dest) return null;
  // ที่เที่ยวที่เพิ่มในแอปหลังทำแผน ใส่เป็นที่สำรอง ให้เอาเข้าแผนเองหรือกดจัดวันใหม่
  const has = new Set(p.items.map(t => t.place)), day = Math.min(1, tripDays(p.query) - 1);
  return { ...p, items: [...p.items, ...[...dest.places.keys()].filter(i => !has.has(i)).map(place => ({ place, day, status: 'reserve', reason: 'new' }))] };
};
// ผลเช็กข้อมูลล่าสุดของทริปนี้
export const saveChecks = checks => save('pnd.checks', checks);
export const loadChecks = () => load('pnd.checks') ?? {};
export const saveForm = form => save('pnd.form', form);
export const loadForm = () => load('pnd.form');
