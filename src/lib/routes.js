// วิธีเดินทางของแต่ละที่ และการใส่เที่ยวบินจริงลงในข้อมูลที่เที่ยว
import DATA from '../data/routes.json' with { type: 'json' };
import { AIRPORTS, HOME_AIRPORTS, MODES, STATIONS } from '../config.js';
import { dayDiff, parseClock } from './time.js';

// จำวิธีหลักไว้ เพราะ legs เปลี่ยนไปแล้วหลังเลือกวิธีอื่น
const baseMode = dest => dest.baseMode ?? dest.legs[0].mode;
export const modesOf = dest => [baseMode(dest), ...(DATA.routes[dest.name] ?? []).map(r => r.mode)];

// คืนที่เที่ยวที่เปลี่ยนวิธีเดินทางแล้ว ไม่มีวิธีนั้นให้ใช้วิธีหลักของที่นั้น
export function withMode(dest, mode) {
  const r = mode !== baseMode(dest) && DATA.routes[dest.name]?.find(x => x.mode === mode);
  if (!r) return { ...dest, mode: baseMode(dest), baseMode: baseMode(dest) };
  const leg = { label: r.mode === 'bus' ? 'รถทัวร์' : MODES[r.mode], from: r.from ?? HOME_AIRPORTS.BKK, mode: r.mode, to: r.to, min: r.min, tz: 0 };
  return {
    ...dest, mode, baseMode: baseMode(dest), legs: [leg],
    // ค่ารถไปกลับ = ค่ากลางของช่วงราคาขาเดียว x 2
    cost: { ...dest.cost, ticket: r.fare ? r.fare[0] + r.fare[1] : null },
    routeSource: r.fare && { name: r.source, url: r.url, note: r.note, fare: r.fare, checkedAt: DATA.checkedAt },
  };
}
export const airportOf = dest => (dest.legs[0].mode === 'air' ? AIRPORTS[dest.legs[0].to] : undefined);
export const stationOf = dest => (dest.legs[0].mode === 'train' ? STATIONS[dest.name] : undefined);

// ---- เที่ยวบินและรอบรถไฟจริง ----
const at = (t, day) => dayDiff(day, t.slice(0, 10)) * 1440 + parseClock(t.slice(11, 16));

// ใช้กับทั้งเที่ยวบินและรอบรถไฟ
// flight: undefined = ยังไม่ได้ค้น, null = ค้นแล้วไม่พบ (ห้ามใช้ราคาประมาณการแทน), object = รอบที่เลือก
export function withFlight(dest, flight, q) {
  if ((dest.legs[0].mode !== 'air' && !stationOf(dest)) || flight === undefined) return dest;
  const [air, ...rest] = dest.legs;
  if (flight === null) return { ...dest, routeSource: undefined, cost: { ...dest.cost, ticket: null }, legs: [{ ...air, noFlight: true }, ...rest] };
  const side = (j, day) => {
    const depart = at(j.departAt, day), arrive = at(j.arriveAt, day);
    const name = p => (air.mode === 'train' ? (p.name.includes('อภิวัฒน์') ? 'สถานีกลางกรุงเทพอภิวัฒน์' : j === flight.out ? (p === j.to ? air.to : p.name) : (p === j.from ? air.to : p.name)) : HOME_AIRPORTS[p.code] ?? (AIRPORTS[air.to] === p.code ? air.to : p.name));
    return { ...j, depart, arrive, tz: arrive - depart - j.min, fromName: name(j.from), toName: name(j.to) };
  };
  return {
    ...dest, routeSource: undefined, cost: { ...dest.cost, ticket: flight.price },
    legs: [{ ...air, flight: { out: side(flight.out, q.startDate), back: side(flight.back, q.endDate) } }, ...rest],
  };
}
export const priceAgeHours = (flight, now = Date.now()) => (flight.pricedAt ? (now - Date.parse(flight.pricedAt)) / 3600000 : Infinity);
