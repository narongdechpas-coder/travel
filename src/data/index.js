// รวมข้อมูลตัวอย่างกับข้อมูลจริงที่ค้นมา (facts.json) ที่ไหนมีข้อมูลจริง ให้ทิ้งค่าสมมติของที่นั้นทั้งชุด
import SAMPLE from './destinations.json' with { type: 'json' };
import FACTS from './facts.json' with { type: 'json' };
import EATS from './eats.json' with { type: 'json' };
import { openHours } from '../lib/hours.js';

export const CHECKED_AT = FACTS.checkedAt;
export default SAMPLE.map(d => ({ ...d, eats: (EATS[d.id] ?? []).map(e => ({ ...e, open: openHours(e.hours) })), places: d.places.map(p => {
  const f = FACTS.places[p.name];
  return f ? { ...p, closedDays: undefined, review: null, open: openHours(f.hours), ...f } : p;
}) }));
