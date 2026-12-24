// จุดรับคำขอ /api ทั้งหมด ใช้ฝั่ง server เท่านั้น ห้าม import จากหน้าจอ
import { AIRPORTS, FLIGHT_WINDOW, STATIONS } from '../config.js';
import { denied, reply, takeQuota } from './guard.js';
import { searchFlights } from './flightSearch.js';
import { searchTrains } from './trains.js';

const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(s));

// allowed = ปลายทางในแอปเท่านั้น จึงใช้เป็นตัวค้นทั่วไปไม่ได้
// ลำดับ: รหัสผ่าน > ตรวจค่าที่ส่งมา > จองโควตา > ค้นจริง
async function handleSearch(req, allowed, search, { password, store }) {
  const no = denied(req, password);
  if (no) return no;
  const p = Object.fromEntries(new URL(req.url).searchParams);
  if (req.method !== 'GET') return reply({ error: 'method' }, 405);
  const ok = Object.values(allowed).includes(p.to) && isDate(p.start) && isDate(p.end) && p.end >= p.start
    && Object.hasOwn(FLIGHT_WINDOW, p.dep) && Object.hasOwn(FLIGHT_WINDOW, p.ret);
  if (!ok) return reply({ error: 'input' }, 400);
  let usage;
  try { usage = await takeQuota(store(), 'live'); } catch (e) {
    console.error('quota', e.message);
    return reply({ error: 'store' }, 503);
  }
  if (!usage.ok) return reply({ error: 'quota', usage }, 429);
  try { return reply({ ...await search(p), usage }); } catch (e) {
    console.error('search', p.to, e.message);
    return reply({ error: 'source' }, 502);
  }
}

export const handleFlights = (req, env, doFetch) => handleSearch(req, AIRPORTS, p => searchFlights(p, doFetch), env);
export const handleTrains = (req, env, doFetch) => handleSearch(req, STATIONS, p => searchTrains(p, doFetch), env);
