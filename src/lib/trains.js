// รอบรถไฟไทยจาก 12Go: อ่านคำตอบ ค้น และจับคู่ขาไปกับขากลับ
import { FLIGHT_WINDOW, STATIONS } from '../config.js';
import { addDays, parseClock } from './time.js';
import { callTool, handleSearch, linkTo, newDeadline } from './searchApi.js';

const URL_12GO = 'https://mcp.12go.asia/mcp';

// 1 ขบวน x 1 ชั้น = 1 ตัวเลือก เอาเฉพาะขบวนตรงที่ยังจองได้ ข้อมูลไม่ครบให้ทิ้ง
// town = ชื่อสถานีของเมืองนั้น ไม่เอาสถานีอื่นในจังหวัด เช่น ทุ่งสงของนครศรีธรรมราช
export const readTrains = (r, town) => (r?.departures ?? []).filter(o => o?.is_bookable && !o.is_combination && o.mode_summary === 'train' && !o.transfers
  // ขบวนเดียวกันมีให้ขึ้นลงหลายสถานีในกรุงเทพฯ เอาเฉพาะสถานีกลางกรุงเทพอภิวัฒน์
  && [o.from?.name, o.to?.name].some(n => n?.includes('อภิวัฒน์')) && [o.from?.name, o.to?.name].includes(town) && o.departure && o.arrival && o.duration_minutes > 0 && o.price_per_adult?.currency === 'THB' && o.price_per_adult.amount > 0)
  .map(o => ({
    numbers: [], airline: o.class, from: { name: o.from.name }, to: { name: o.to.name }, departAt: o.departure, arriveAt: o.arrival,
    min: o.duration_minutes, stops: 0, price: Math.round(o.price_per_adult.amount), url: linkTo(r.link?.url, '12go.asia'),
  }));

// ตรงช่วงเวลาก่อน แล้วใกล้ช่วงเวลาที่สุด แล้วถูกสุด: ขาไปดูเวลาออก ขากลับดูเวลาถึงกรุงเทพฯ
export function sortTrains(list, slot, key) {
  const [from, to] = FLIGHT_WINDOW[slot].map(parseClock);
  const gap = t => { const m = parseClock(t[key].slice(11, 16)); return Math.max(0, from - m, m - to); };
  return list.map(t => ({ ...t, gap: gap(t) })).sort((a, b) => a.gap - b.gap || a.price - b.price)
    .map(({ gap: g, ...t }) => ({ ...t, fit: g === 0 }));
}

const slug = s => s.toLowerCase().replaceAll(' ', '-');
export async function searchTrains({ to, start, end, dep, ret }, doFetch = fetch) {
  const deadline = newDeadline(), town = Object.keys(STATIONS).find(k => STATIONS[k] === to);
  const ask = async (from, dest, date, more) => {
    const r = await callTool(URL_12GO, 'search_trips', { from, to: dest, date, vehicle: 'train', single_mode_only: true, currency: 'THB', lang: 'th', limit: 100, ...more }, { deadline, timeout: 7000, doFetch });
    // ชื่อเมืองกำกวมหรือได้คนละเมือง ห้ามเดา
    if (!['ok', 'empty'].includes(r.status) || r.resolved_from?.slug !== slug(from) || r.resolved_to?.slug !== slug(dest)) throw new Error(`12Go ${r.reason_code ?? 'คนละเมือง'}`);
    return r;
  };
  // ขากลับต้องถึงกรุงเทพฯ ในวันกลับ รถนอนจึงออกตั้งแต่คืนก่อน
  const [go, eve] = await Promise.all([ask('Bangkok', to, start, { return_date: end }), end > start ? ask(to, 'Bangkok', addDays(end, -1)) : null]);
  const outs = readTrains(go, town).filter(t => t.departAt.startsWith(start));
  const backs = [...readTrains(go.return_trip, town), ...readTrains(eve, town)].filter(t => t.arriveAt.startsWith(end));
  return { outs: sortTrains(outs, dep, 'departAt'), backs: sortTrains(backs, ret, 'arriveAt'), pricedAt: new Date().toISOString() };
}
export const handleTrains = (req, doFetch) => handleSearch(req, STATIONS, p => searchTrains(p, doFetch));

// จับคู่ตามที่เลือก ขากลับต้องออกหลังขาไปถึง ไม่มีคู่ที่ใช้ได้คืน trip เป็น null
export function pairTrains({ outs = [], backs = [], pricedAt }, pick = {}) {
  const usable = outs.filter(o => backs.some(b => b.departAt > o.arriveAt));
  const out = usable[pick.out ?? 0] ?? usable[0];
  const rest = out ? backs.filter(b => b.departAt > out.arriveAt) : [];
  const back = rest.find(b => b.departAt === pick.back?.departAt && b.airline === pick.back?.airline) ?? rest[0];
  return { outs: usable, backs: rest, trip: back ? { kind: 'train', out, back, price: out.price + back.price, pricedAt } : null };
}
// คืนที่นอนบนรถ
export const nightsOnTrain = trip => [trip.out, trip.back].filter(j => j.departAt.slice(0, 10) < j.arriveAt.slice(0, 10)).length;
