// ค้นเที่ยวบินจาก Kiwi.com ฝั่ง server ใช้ทั้งใน Netlify Function และตอนรันในเครื่อง
import { AIRPORTS, FLIGHT_WINDOW } from '../config.js';
import { callTool, handleSearch, linkTo, newDeadline } from './searchApi.js';

const URL_KIWI = 'https://mcp.kiwi.com';
const journey = j => ({
  numbers: j.segments.map(s => s.flightNumber), airline: [...new Set(j.segments.map(s => s.carrierName))].join(', '),
  from: { code: j.from, name: j.segments[0].fromName }, to: { code: j.to, name: j.segments.at(-1).toName },
  departAt: j.departureTime, arriveAt: j.arrivalTime, min: Math.round(j.durationSeconds / 60), stops: j.stops,
});
const whole = j => j?.segments?.length && j.departureTime && j.arrivalTime && j.durationSeconds > 0;

// ดึงเฉพาะที่ใช้ ข้อมูลไม่ครบ คนละวัน หรือกลับถึงหลังวันกลับให้ทิ้ง เรียงถูกก่อน
export const readDeals = (r, start, end) => (r?.currency === 'THB' ? r.itineraries ?? [] : [])
  .filter(d => d?.price > 0 && whole(d.outbound) && whole(d.inbound))
  .map(d => ({
    out: journey(d.outbound), back: journey(d.inbound), price: Math.round(d.price), pricedAt: new Date().toISOString(),
    noBag: !d.baggage?.checkedBag, url: linkTo(d.bookingUrl, 'kiwi.com'),
  }))
  .filter(d => d.out.departAt.startsWith(start) && d.back.arriveAt.startsWith(end) && d.back.departAt > d.out.arriveAt)
  .sort((a, b) => a.price - b.price);

const inSlot = (t, slot) => t.slice(11, 16) >= FLIGHT_WINDOW[slot][0] && t.slice(11, 16) <= FLIGHT_WINDOW[slot][1];

// คืน { deals, matched } matched = false เมื่อไม่มีเที่ยวบินตรงในช่วงเวลาที่เลือก จึงแสดงรอบอื่นของวันนั้น
export async function searchFlights({ to, start, end, dep, ret }, doFetch = fetch) {
  const deadline = newDeadline(), dmy = s => s.split('-').reverse().join('/');
  const call = async more => readDeals(await callTool(URL_KIWI, 'search-flight', {
    flyFrom: 'Bangkok', flyTo: to, departureDate: dmy(start), returnDate: dmy(end), adults: 1, cabinClass: 'M', currency: 'THB',
    allow_self_transfer: false, allow_diff_airport_connection: false, ...more, // ไม่เอาแบบที่ต้องเช็กอินใหม่หรือย้ายสนามบินเอง
  }, { deadline, timeout: 12000, doFetch }), start, end);
  const hour = (s, i) => Number(FLIGHT_WINDOW[s][i].slice(0, 2));
  const exact = (await call({ max_sector_stopovers: 0, dtime_from: hour(dep, 0), dtime_to: hour(dep, 1), ret_atime_from: hour(ret, 0), ret_atime_to: hour(ret, 1) }))
    .filter(d => inSlot(d.out.departAt, dep) && inSlot(d.back.arriveAt, ret));
  if (exact.length) return { deals: exact, matched: true };
  const [nonstop, any] = await Promise.all([call({ max_sector_stopovers: 0 }), call({})]);
  // บินตรงก่อน แล้วค่อยแบบต่อเครื่อง
  return { deals: [...nonstop, ...any.filter(d => d.out.stops + d.back.stops > 0)], matched: false };
}
export const handleFlights = (req, doFetch) => handleSearch(req, AIRPORTS, p => searchFlights(p, doFetch));
