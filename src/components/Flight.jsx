import { FLIGHT_STALE_HOURS, LIVE_NAME, LIVE_SOURCE } from '../config.js';
import { priceAgeHours } from '../lib/routes.js';
import { fullDate, money } from '../lib/time.js';

const hhmm = t => t.slice(11, 16);
export const flightText = f => `${money(f.price)} · ไป ${hhmm(f.out.departAt)} กลับ ${hhmm(f.back.departAt)} · ${f.out.numbers.join('+')} / ${f.back.numbers.join('+')}`;

// ราคา วันที่ของราคา และลิงก์ไปเช็กราคาล่าสุด
export function FlightPrice({ flight: f }) {
  const src = LIVE_SOURCE[f.kind ?? 'air'], age = priceAgeHours(f), old = age > FLIGHT_STALE_HOURS;
  return (
    <>
      <p className={old ? 'hot' : 'note'}>
        {f.pricedAt ? `ราคา ณ ${fullDate(f.pricedAt.slice(0, 10))}` : 'ไม่ทราบวันที่ของราคา'}{old && (Number.isFinite(age) ? ` เก่า ${Math.floor(age / 24)} วัน` : '')}{old && ' ราคาจริงอาจต่างไป'}</p>
      <p className="note">ราคาต่อผู้ใหญ่ 1 คน ไปกลับ{f.noBag && ' ไม่รวมกระเป๋าโหลด'} ที่มา: {src.name}{f.kind === 'train' && ' ราคาจองออนไลน์ อาจแพงกว่าซื้อที่สถานี'}</p>
      {(f.kind === 'train' ? [['ขาไป', f.out.url], ['ขากลับ', f.back.url]] : [['', f.url]]).map(([side, url]) =>
        <a className="btn" key={side} href={url ?? src.url} target="_blank" rel="noopener">เช็กราคา{side || 'ล่าสุด'}ที่ {src.name}</a>)}
    </>
  );
}

// ระหว่างหา หาไม่เจอ และดึงไม่ได้ ใช้ทั้งเที่ยวบินและรถไฟ
export function LiveStatus({ found, mode, onRetry }) {
  const name = LIVE_NAME[mode], src = LIVE_SOURCE[mode], open = <a className="btn" href={src.url} target="_blank" rel="noopener">เปิด {src.name}</a>;
  if (found.state === 'loading') return <p className="note" role="status">กำลังหา{name}จริงจาก {src.name}</p>;
  if (found.state === 'quota') return <div className="box" role="alert"><b>ค้นครบ {money(found.usage.cap)} ครั้งของเดือนนี้แล้ว</b>
    <p>แอปจึงหยุดค้น{name} งบและเวลาเดินทางยังไม่ครบ เริ่มนับใหม่วันที่ 1 เดือนหน้า ระหว่างนี้ค้นเองที่ {src.name}</p>{open}</div>;
  if (found.state === 'error') return <div className="box" role="alert"><b>{found.why === 'store' ? 'ตัวนับการค้นไม่ทำงาน จึงหยุดค้นไว้ก่อน' : `ดึง${name}จาก ${src.name} ไม่ได้`}</b>
    <p>งบและเวลาเดินทางจึงยังไม่ครบ</p><div className="row"><button onClick={onRetry}>ลองใหม่</button>{open}</div></div>;
  return <div className="box"><b>ไม่พบ{name}ในวันที่เลือก</b>
    <p>{mode === 'train' ? 'อาจเต็มหรือยังไม่เปิดขาย หรือทริปสั้นกว่าเวลานั่งรถไฟ ' : ''}ลองเปลี่ยนวัน หรือค้นเองที่ {src.name}</p>{open}</div>;
}

// ส่วนเลือกเที่ยวบินในหน้าเทียบ
export function FlightPicker({ found, flight, index, onPick }) {
  return (
    <div className="box flight">
      {!found.matched && <p className="hot">ไม่พบเที่ยวบินตรงในช่วงเวลาที่เลือก รอบนี้เป็นรอบอื่นของวันเดียวกัน</p>}
      {[['ขาไป', flight.out], ['ขากลับ', flight.back]].map(([t, j]) =>
        <p key={t}><b>{t} {j.numbers.join(' + ')}</b> {j.airline}{j.stops > 0 && ` ต่อเครื่อง ${j.stops} ครั้ง`}</p>)}
      {found.deals.length > 1 && <label>เปลี่ยนรอบบิน
        <select value={index} onChange={e => onPick(Number(e.target.value))}>
          {found.deals.map((f, i) => <option key={i} value={i}>{flightText(f)}</option>)}</select></label>}
      <FlightPrice flight={flight} />
    </div>
  );
}
