// M1 เก็บแผนล่าสุดแผนเดียวใน browser เครื่องนี้ (M4 ย้ายไป Supabase)
import { PLAN_VERSION } from './plan.js';
const load = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

export const savePlan = plan => save('pnd.plan', plan);
export const loadPlan = destinations => {
  const p = load('pnd.plan');
  return p?.version === PLAN_VERSION && destinations.some(d => d.id === p.destId) ? p : null;
};
export const saveForm = form => save('pnd.form', form);
export const loadForm = () => load('pnd.form');
