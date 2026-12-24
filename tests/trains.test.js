import { describe, expect, test } from 'vitest';
import DEST from '../src/data/destinations.json';
import { nightsOnTrain, pairTrains, readTrains, sortTrains } from '../src/lib/trains.js';
import { handleTrains } from '../src/lib/api.js';
import { env, signed } from './env.js';
import { stationOf, withFlight, withMode } from '../src/lib/routes.js';
import { calcLegs, returnDay } from '../src/lib/legs.js';
import { destinationCost } from '../src/lib/cost.js';
import { dayPlan, makePlan } from '../src/lib/plan.js';
import { clock } from '../src/lib/time.js';

const by = n => withMode(DEST.find(d => d.name === n), 'train');
const Q = { startDate: '2027-02-12', endDate: '2027-02-16', departSlot: 'ค่ำ', returnSlot: 'เช้า', budget: 40000, people: 2, styles: [] };
const BKK = 'สถานีกลางกรุงเทพฯอภิวัฒน์';
// ข้อมูลสมมติ รูปแบบเดียวกับคำตอบของ 12Go
const mins = (a, b) => (Date.parse(`${b}Z`) - Date.parse(`${a}Z`)) / 60000;
const offer = (from, to, dep, arr, cls = 'ชั้น 3', amount = 280, more) => ({ from: { name: from }, to: { name: to }, departure: dep, arrival: arr, duration_minutes: mins(dep, arr),
  class: cls, mode_summary: 'train', is_combination: false, is_bookable: true, transfers: 0, price_per_adult: { amount, currency: 'THB' }, ...more });
const OUT = [offer(BKK, 'ตรัง', '2027-02-12T18:50', '2027-02-13T08:30', 'ตู้นอน', 900.4), offer(BKK, 'ตรัง', '2027-02-12T18:50', '2027-02-13T08:30')];
const EVE = offer('ตรัง', BKK, '2027-02-15T17:00', '2027-02-16T07:05');
const LATE = offer('ตรัง', BKK, '2027-02-16T17:00', '2027-02-17T07:05');
const link = { url: 'https://12go.asia/en/travel/x' };
const say = r => Response.json({ result: { structuredContent: r } });
const place = s => ({ slug: s.toLowerCase().replaceAll(' ', '-') });
const server = async (_, o) => { const a = JSON.parse(o.body).params.arguments;
  return say({ status: 'ok', resolved_from: place(a.from), resolved_to: place(a.to), link, departures: a.from === 'Bangkok' ? OUT : [EVE], ...(a.return_date && { return_trip: { departures: [LATE], link } }) }); };
const ask = (s, f = server) => handleTrains(signed(`http://x/api/trains?${s}`), env(), f);
const ok = 'to=Trang&start=2027-02-12&end=2027-02-16&dep=ค่ำ&ret=เช้า';

test('ทิ้งขบวนที่จองไม่ได้ ต่อรถ ขึ้นสถานีอื่น และสกุลเงินอื่น', () => {
  const [a] = OUT, r = readTrains({ link: { url: 'https://evil.io' }, departures: [a, { ...a, is_bookable: false }, { ...a, transfers: 1 }, { ...a, is_combination: true }, { ...a, from: { name: 'ดอนเมือง' } }, { ...a, to: { name: 'กันตัง' } },
    { ...a, price_per_adult: { amount: 5, currency: 'USD' } }, null] }, 'ตรัง');
  expect(r).toMatchObject([{ airline: 'ตู้นอน', price: 900, min: 820, url: null }]);
});
test('เรียงตรงช่วงเวลาก่อน แล้วใกล้ที่สุด แล้วถูกสุด', () => {
  const t = (h, price) => ({ departAt: `2027-02-12 ${h}:00`, price });
  expect(sortTrains([t('20:00', 1), t('14:15', 9), t('08:00', 50), t('07:00', 40)], 'เช้า', 'departAt').map(x => [x.price, x.fit])).toEqual([[40, true], [50, true], [9, false], [1, false]]);
});
test('ขากลับรถนอนออกคืนก่อน ถึงกรุงเทพฯ ในวันกลับ ไม่เอาขบวนที่ถึงหลังวันกลับ', async () => {
  const r = await (await ask(ok)).json();
  expect(r.backs.map(b => b.departAt)).toEqual(['2027-02-15T17:00']);
  const { trip } = pairTrains(r), d = withFlight(by('ตรัง'), trip, Q);
  expect([trip.price, nightsOnTrain(trip)]).toEqual([560, 2]);
  expect(destinationCost(d, Q).parts[0].amount).toBe(560);
  expect(d.routeSource).toBeUndefined();
  const [g] = calcLegs(d, Q), [b] = calcLegs(d, Q, true);
  expect([g.depart, g.arrive, b.depart, b.arrive].map(clock)).toEqual(['18:50', '08:30 (+1 วัน)', '17:00 (-1 วัน)', '07:05']);
  expect([g.from, g.to, b.from, b.to]).toEqual(['สถานีกลางกรุงเทพอภิวัฒน์', 'สถานีรถไฟตรัง', 'สถานีรถไฟตรัง', 'สถานีกลางกรุงเทพอภิวัฒน์']);
  expect(returnDay(d, Q, {})).toBe(3);
  const p = makePlan(d, Q);
  for (let i = 0; i < 5; i++) expect(dayPlan(p, d, i).problems).toEqual([]);
  expect(dayPlan(p, d, 4).items).toEqual([]);
});
test('เลือกรอบเองได้ และทริปสั้นกว่าเวลานั่งรถถือว่าไม่มีรอบ', async () => {
  const r = await (await ask(ok)).json();
  expect(pairTrains(r, { out: 1, back: r.backs[0] }).trip.price).toBe(280 + 900);
  expect(pairTrains({ outs: r.outs, backs: r.backs.map(b => ({ ...b, departAt: '2027-02-13T06:00' })) }).trip).toBeNull();
  expect(pairTrains({}).trip).toBeNull();
});
describe('ขอบเขต', () => {
  test('รับเฉพาะสถานีในแอป ล่มให้ตอบ 502', async () => {
    expect((await ask(ok.replace('Trang', 'Hat Yai'), () => { throw new Error('ห้ามเรียก'); })).status).toBe(400);
    expect((await ask(ok, async () => { throw new TypeError('x'); })).status).toBe(502);
    expect((await ask(ok, async () => say({ status: 'ok', resolved_from: place('Bangkok'), resolved_to: place('Hat Yai'), departures: OUT }))).status).toBe(502); // ได้คนละเมือง
    expect(await (await ask(ok, async (_, o) => { const a = JSON.parse(o.body).params.arguments; return say({ status: 'empty', resolved_from: place(a.from), resolved_to: place(a.to) }); })).json()).toMatchObject({ outs: [], backs: [] });
  });
  test('ค้นไม่พบ งบยังไม่ครบ รถไฟต่างประเทศยังเป็นประมาณการ', () => {
    expect(destinationCost(withFlight(by('ขอนแก่น'), null, Q), Q).total).toBeNull();
    expect(stationOf(by('อยุธยา'))).toBe('Ayutthaya');
    expect(stationOf(DEST.find(d => d.name === 'คานาซาวะ'))).toBeUndefined();
  });
});

test('12Go สะดุดครั้งเดียวให้ลองใหม่เอง สะดุดตลอดจึงบอกว่าดึงไม่ได้', async () => {
  const slips = [() => { throw new TypeError('fetch failed'); }, () => new Response('', { status: 503 }), () => say({ status: 'error', reason_code: 'upstream' })];
  for (const bad of slips) {
    let n = 0;
    expect((await ask(ok, async (u, o) => (n++ ? server(u, o) : bad()))).status).toBe(200);
    expect((await ask(ok, async () => bad())).status).toBe(502);
  }
}, 20000);
test('จังหวัดที่ชื่อสถานีไม่ตรงชื่อจังหวัดยังหารอบเจอ', async () => {
  const go = (to, town) => ask(ok.replace('Trang', to), async (_, o) => { const a = JSON.parse(o.body).params.arguments;
    const swap = l => l.map(x => ({ ...x, from: { name: x.from.name === 'ตรัง' ? town : x.from.name }, to: { name: x.to.name === 'ตรัง' ? town : x.to.name } }));
    return say({ status: 'ok', resolved_from: place(a.from), resolved_to: place(a.to), link, departures: swap(a.from === 'Bangkok' ? OUT : [EVE]) }); });
  for (const [to, town] of [['Lampang', 'นครลำปาง'], ['Phrae', 'เด่นชัย']]) {
    const r = await (await go(to, town)).json();
    expect([r.outs.length, r.backs.length], to).toEqual([2, 1]);
  }
  expect((await (await go('Lampang', 'ห้างฉัตร')).json()).outs).toEqual([]);
  const d = withFlight(by('แพร่'), pairTrains(await (await go('Phrae', 'เด่นชัย')).json()).trip, Q);
  expect(calcLegs(d, Q).map(l => [l.from, l.to])).toEqual([['สถานีกลางกรุงเทพอภิวัฒน์', 'สถานีรถไฟเด่นชัย'], ['สถานีรถไฟเด่นชัย', 'ตัวเมืองแพร่']]);
});
