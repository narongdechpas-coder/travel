import { useEffect, useState } from 'react';
import { airportOf, stationOf } from './routes.js';

const cache = new Map(); // อยู่จนปิดหน้า ปลายทางที่ใช้สนามบินเดียวกันค้นครั้งเดียว
const keyOf = (dest, q) => {
  const air = airportOf(dest), to = air ?? stationOf(dest);
  return to && `/api/${air ? 'flights' : 'trains'}?` + new URLSearchParams({ to, start: q.startDate, end: q.endDate, dep: q.departSlot, ret: q.returnSlot });
};

// คืนฟังก์ชัน get(dest): undefined = ไม่มีรอบจริงให้ค้น, { state: 'loading' | 'ok' | 'none' | 'error' | 'quota', ... }
// เที่ยวบินได้ deals, matched ส่วนรถไฟได้ outs, backs, pricedAt
export function useFlights(dests, q) {
  const [, redraw] = useState(0);
  const keys = [...new Set(dests.map(d => keyOf(d, q)).filter(Boolean))];
  const load = async (list, alive) => {
    for (const k of list) { // ทีละที่ เพราะแหล่งข้อมูลจำกัดความถี่
      if (!alive()) return;
      if (cache.has(k)) continue;
      let r;
      try {
        const res = await fetch(k);
        if (res.status === 401) { dispatchEvent(new Event('need-login')); return; } // ไม่จำไว้ ใส่รหัสแล้วค้นใหม่
        const data = await res.json().catch(() => ({}));
        r = data.error === 'quota' ? { state: 'quota', deals: [], usage: data.usage } : !res.ok ? { state: 'error', deals: [], why: data.error } : { deals: [], ...data, state: (data.deals ?? data.backs).length ? 'ok' : 'none' };
      } catch { r = { state: 'error', deals: [] }; }
      cache.set(k, r);
      redraw(n => n + 1);
    }
  };
  useEffect(() => {
    let on = true;
    load(keys, () => on);
    return () => { on = false; };
  }, [keys.join()]);
  return {
    get: dest => { const k = keyOf(dest, q); return k && (cache.get(k) ?? { state: 'loading', deals: [] }); },
    retry: dest => { const k = keyOf(dest, q); cache.delete(k); redraw(n => n + 1); load([k], () => true); },
  };
}
