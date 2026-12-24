import { describe, expect, test } from 'vitest';
import DEST from '../src/data/destinations.json';
import ROUTES from '../src/data/routes.json';
import { AIRPORTS, MODES } from '../src/config.js';
import { airportOf, modesOf, priceAgeHours, withFlight, withMode } from '../src/lib/routes.js';
import { readDeals } from '../src/lib/flightSearch.js';
import { handleFlights } from '../src/lib/api.js';
import { env, signed } from './env.js';
import { calcLegs, destinationDaysLeft } from '../src/lib/legs.js';
import { destinationCost } from '../src/lib/cost.js';
import { dayPlan, makePlan, setTicket } from '../src/lib/plan.js';
import { clock, tripDays } from '../src/lib/time.js';

const by = n => DEST.find(d => d.name === n);
const Q = { startDate: '2027-02-12', endDate: '2027-02-16', departSlot: 'เช้า', returnSlot: 'ค่ำ', budget: 40000, people: 2, styles: [], scope: '', area: '', city: '' };
// ข้อมูลสมมติ รูปแบบเดียวกับคำตอบของ Kiwi.com
const j = (no, a, b, dep, arr, min) => ({ from: a, to: b, departureTime: `${dep.replace(' ', 'T')}:00`, arrivalTime: `${arr.replace(' ', 'T')}:00`, durationSeconds: min * 60, stops: 0,
  segments: [{ flightNumber: no, carrierName: 'X', fromName: a, toName: b }] });
const deal = (o, b, price = 3000, more) => ({ outbound: o, inbound: b, price, bookingUrl: 'https://kiwi.com/u/abc', baggage: { checkedBag: 0 }, ...more });
const read = list => readDeals({ currency: 'THB', itineraries: list }, Q.startDate, Q.endDate);
const KBV = deal(j('A1', 'DMK', 'KBV', '2027-02-12 07:00', '2027-02-12 08:25', 85), j('A2', 'KBV', 'DMK', '2027-02-16 19:45', '2027-02-16 21:10', 85));
const HND = deal(j('B1', 'BKK', 'HND', '2027-02-12 22:45', '2027-02-13 06:55', 370), j('B2', 'HND', 'BKK', '2027-02-16 17:20', '2027-02-16 22:25', 425), 20000);

describe('วิธีเดินทาง', () => {
  test('ทุกเส้นทางเสริมมีชื่อที่ถูก ไม่ซ้ำวิธีเดิม และราคาค่ารถมีลิงก์ที่มา', () => {
    for (const [name, list] of Object.entries(ROUTES.routes)) {
      expect(by(name)).toBeDefined();
      expect(new Set(modesOf(by(name))).size).toBe(list.length + 1);
      for (const r of list) {
        expect(MODES[r.mode]).toBeDefined();
        if (r.mode === 'air') expect(AIRPORTS[r.to]).toBeDefined();
        else { expect(r.url).toMatch(/^https:/); expect(r.fare[0]).toBeLessThanOrEqual(r.fare[1]); }
      }
    }
    for (const d of DEST) if (d.legs[0].mode === 'air') expect(airportOf(d)).toBeDefined();
  });
  test('เปลี่ยนวิธีแล้วงบและเวลาเปลี่ยนตาม ไม่มีวิธีนั้นใช้วิธีหลัก', () => {
    const bus = withMode(by('เชียงใหม่'), 'bus');
    expect(destinationCost(bus, Q).parts[0].amount).toBe(661 + 1078); // ค่ากลางขาเดียว x 2
    expect(calcLegs(bus, Q)[0].arrive).toBe(480 + 600);
    expect(withMode(by('เชียงใหม่'), 'van').mode).toBe('air');
    expect(modesOf(bus)).toEqual(modesOf(by('เชียงใหม่'))); // เปลี่ยนแล้วต้องเปลี่ยนกลับได้
    expect(withMode(by('เชียงใหม่'), undefined).legs).toEqual(by('เชียงใหม่').legs);
  });
  test('ทุกที่ ทุกวิธี ทำแผนแล้วไม่มีวันที่ผิด', () => {
    for (const d of DEST) for (const m of modesOf(d)) {
      const x = withMode(d, m), p = makePlan(x, Q);
      for (let i = 0; i < tripDays(Q); i++) expect(dayPlan(p, x, i).problems).toEqual([]);
    }
  });
});

describe('เที่ยวบินจริง', () => {
  const [kbv] = read([KBV]), [hnd] = read([HND]);
  test('ใช้เวลา สนามบิน และราคาจากเที่ยวบิน ไม่ใช่ค่าสมมติ', () => {
    const d = withFlight(by('กระบี่'), kbv, Q), [o] = calcLegs(d, Q), [b] = calcLegs(d, Q, true);
    expect([o.depart, o.arrive, b.depart, b.arrive].map(clock)).toEqual(['07:00', '08:25', '19:45', '21:10']);
    expect([o.from, o.to, b.from, b.to]).toEqual(['สนามบินดอนเมือง', 'สนามบินกระบี่', 'สนามบินกระบี่', 'สนามบินดอนเมือง']);
    expect(destinationCost(d, Q).parts[0].amount).toBe(3000);
    expect(kbv.noBag).toBe(true);
    const p = makePlan(d, Q);
    for (let i = 0; i < 5; i++) expect(dayPlan(p, d, i).problems).toEqual([]);
  });
  test('ข้ามคืน ต่างเวลา และต่อรถไฟ: ช่วงต่อเผื่อ 90 นาทีทั้งไปและกลับ', () => {
    const d = withFlight(by('คานาซาวะ'), hnd, Q), go = calcLegs(d, Q), back = calcLegs(d, Q, true);
    expect(go.map(l => clock(l.depart))).toEqual(['22:45', '08:25 (+1 วัน)']);
    expect(go[0].tz).toBe(120);
    expect(back[1].depart - back[0].arrive).toBe(90);
    expect(clock(back[1].arrive)).toBe('22:25');
    expect(destinationDaysLeft(d, Q)).toBe(3); // 5 - 1 (ถึงวันถัดไป) - 1 (ออกก่อน 14:00)
    expect(calcLegs(d, Q, false, setTicket(makePlan(d, Q), 'g0', 23 * 60).tickets)[0].depart).toBe(23 * 60);
  });
  test('ไม่พบเที่ยวบิน งบยังไม่ครบ ไม่เอาราคาสมมติมาแทน', () => {
    expect(destinationCost(withFlight(by('กระบี่'), null, Q), Q)).toMatchObject({ total: null, missing: ['ตั๋วไปกลับ'] });
    expect(withFlight(withMode(by('เชียงใหม่'), 'bus'), null, Q).cost.ticket).toBe(1739);
  });
  test('ทิ้งข้อมูลไม่ครบ สกุลเงินอื่น กลับถึงหลังวันกลับ และลิงก์นอก Kiwi.com', () => {
    const late = deal(KBV.outbound, j('A2', 'KBV', 'DMK', '2027-02-16 23:45', '2027-02-17 01:10', 85));
    expect(read([{ ...KBV, inbound: null }, { ...KBV, price: 0 }, late, null])).toEqual([]);
    expect(readDeals({ currency: 'EUR', itineraries: [KBV] }, Q.startDate, Q.endDate)).toEqual([]);
    expect(readDeals(undefined)).toEqual([]);
    for (const bookingUrl of ['https://kiwi.com.evil.io/', 'https://evil.io/@kiwi.com', 'javascript:1']) expect(read([{ ...KBV, bookingUrl }])[0].url).toBeNull();
    expect(read([KBV])[0].url).toBe('https://kiwi.com/u/abc');
    expect(read([HND, KBV]).map(x => x.price)).toEqual([3000, 20000]);
    expect(priceAgeHours({ pricedAt: '2026-12-20T00:00:00Z' }, Date.parse('2026-12-23T00:00:00Z'))).toBe(72);
  });
});

describe('ตัวค้นฝั่ง server', () => {
  const ask = (s, f) => handleFlights(signed(`http://x/api/flights?${s}`), env(), f);
  const ok = 'to=KBV&start=2027-02-12&end=2027-02-16&dep=เช้า&ret=ค่ำ';
  const say = itineraries => new Response(`event: message\ndata: ${JSON.stringify({ result: { structuredContent: { currency: 'THB', itineraries } } })}\n\n`);
  test('รับเฉพาะสนามบินและค่าที่ถูก', async () => {
    for (const s of ['', ok.replace('KBV', 'JFK'), ok.replace('02-16', '02-01'), ok.replace('เช้า', 'constructor')])
      expect((await ask(s, () => { throw new Error('ห้ามเรียก'); })).status).toBe(400);
  });
  test('ไม่มีในช่วงเวลา ค้นทั้งวัน บินตรงมาก่อนแม้แพงกว่า', async () => {
    const seen = [], stop = { ...KBV, price: 1000, outbound: { ...KBV.outbound, stops: 1 } };
    const r = await ask(ok, async (_, o) => { const a = JSON.parse(o.body).params.arguments; seen.push(a); return say('dtime_from' in a ? [] : 'max_sector_stopovers' in a ? [KBV] : [stop, KBV]); });
    expect((await r.json())).toMatchObject({ matched: false, deals: [{ price: 3000 }, { price: 1000 }] });
    expect(seen[0]).toMatchObject({ departureDate: '12/02/2027', returnDate: '16/02/2027', dtime_from: 5, dtime_to: 11, ret_atime_from: 18, ret_atime_to: 23, max_sector_stopovers: 0 });
  });
  test('ถูกจำกัดความถี่หรือค้างให้ลองใหม่ ล่มให้ตอบ 502', async () => {
    let n = 0;
    const r = await ask(ok, async () => { n++; if (n === 1) return new Response('', { status: 429, headers: { 'retry-after': '1' } }); if (n === 2) throw new DOMException('x', 'TimeoutError'); return say([KBV]); });
    expect([r.status, n]).toEqual([200, 3]);
    expect((await ask(ok, async () => Response.json({ result: { isError: true, content: [{ type: 'text', text: 'Tool is unavailable' }] } }))).status).toBe(502);
    expect((await ask(ok, async () => { throw new TypeError('network'); })).status).toBe(502);
  });
});
