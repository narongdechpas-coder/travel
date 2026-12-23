// L9 ที่พัก 3 แห่ง คนละเหตุผล คิดจากระยะและคะแนนในข้อมูล
import { roomFactor } from './cost.js';

// ข้อมูลสมมติของ M1: สร้างที่พัก 4 แห่งต่อเมืองจากราคาห้องในไฟล์ตัวอย่าง M3 เปลี่ยนเป็น Trip.com
const SAMPLE = [
  { id: 'a', name: 'ที่พักตัวอย่าง ก', price: 0.7, hubMin: 5, far: 1.3, score: 8.1 },
  { id: 'b', name: 'ที่พักตัวอย่าง ข', price: 1, hubMin: 15, far: 0.7, score: 8.6 },
  { id: 'c', name: 'ที่พักตัวอย่าง ค', price: 1.5, hubMin: 25, far: 1.1, score: 9.2 },
  { id: 'd', name: 'ที่พักตัวอย่าง ง', price: 0.9, hubMin: 18, far: 1, score: 7.9 },
];
export const sampleHotels = (dest, q) => SAMPLE.map(h => ({
  id: h.id, name: h.name, score: h.score, hubMin: h.hubMin,
  pricePerNight: Math.round((dest.cost.room * roomFactor(q) * h.price) / 10) * 10,
  minutesTo: Object.fromEntries(dest.places.map(p => [p.name, Math.max(5, Math.round((p.driveMin * h.far) / 5) * 5)])),
}));

export function pickHotels(hotels, places, hub) {
  const avg = h => places.reduce((a, p) => a + h.minutesTo[p.name], 0) / places.length;
  const rest = [...hotels], out = [];
  const take = (better, title, detail) => {
    if (!rest.length) return;
    const h = rest.reduce((a, b) => (better(b, a) ? b : a));
    rest.splice(rest.indexOf(h), 1);
    // ถ้าแห่งที่ดีที่สุดถูกเลือกไปแล้วด้วยเหตุผลอื่น ต้องบอกตามจริงว่ารองลงมา
    const best = !hotels.some(o => better(o, h));
    out.push({ ...h, reason: best ? title : `${title} (รองลงมา)`, detail: detail(h) });
  };
  take((a, b) => a.hubMin < b.hubMin, 'เดินทางง่าย', h => `${hub.mode === 'air' ? 'นั่งรถ' : 'เดิน'}ถึง ${hub.to} ${h.hubMin} นาที`);
  if (places.length)
    take((a, b) => avg(a) < avg(b), 'ใกล้ที่เที่ยวในแผน', h => `ขับรถถึงที่เที่ยวในแผนเฉลี่ย ${Math.round(avg(h))} นาที`);
  take((a, b) => a.score > b.score, 'คะแนนสูงสุด', h => `คะแนน ${h.score.toFixed(1)}`);
  return out;
}
